// ── Terminal ─────────────────────────────────────────────────────────────────

// Terminals: { id, term, fitAddon, containerEl, name }
let terminals = [];
let activeTerminalId = null;
let terminalIdCounter = 0;

// Per-repo terminal sessions: Map<repoPath, { terminals, activeTerminalId, terminalIdCounter }>
const repoTerminals = new Map();

let terminalTheme = {
    background: "#0d0d0d",
    foreground: "#e4e4e7",
    cursor: "#0ea5e9",
    selectionBackground: "rgba(14, 165, 233, 0.3)",
    black: "#1a1a2e",
    red: "#f87171",
    green: "#34d399",
    yellow: "#fbbf24",
    blue: "#0ea5e9",
    magenta: "#c084fc",
    cyan: "#22d3ee",
    white: "#e4e4e7",
    brightBlack: "#4b5563",
    brightRed: "#fca5a5",
    brightGreen: "#6ee7b7",
    brightYellow: "#fde68a",
    brightBlue: "#38bdf8",
    brightMagenta: "#d8b4fe",
    brightCyan: "#67e8f9",
    brightWhite: "#f9fafb",
};

function getTerminal(id) {
    const found = terminals.find((t) => t.id === id);
    if (found) return found;
    // Also search saved per-repo terminals
    for (const [, saved] of repoTerminals) {
        const t = saved.terminals.find((t) => t.id === id);
        if (t) return t;
    }
    return null;
}

function isActiveTerminal(id) {
    return terminals.some((t) => t.id === id);
}

function terminalNamesKey(path) {
    return path ? `via_terminal_names_${path}` : "via_terminal_names";
}

function saveTerminalNames() {
    const names = {};
    terminals.forEach((t, i) => {
        if (t.name) names[i] = t.name;
    });
    localStorage.setItem(terminalNamesKey(repoPath), JSON.stringify(names));
}

function loadTerminalNames() {
    try {
        return JSON.parse(localStorage.getItem(terminalNamesKey(repoPath)) || "{}");
    } catch {
        return {};
    }
}

function createTerminal(cwd) {
    const id = ++terminalIdCounter;

    const term = new Terminal({
        cursorBlink: true,
        fontSize: 13,
        fontFamily: "'SF Mono', 'Menlo', 'Monaco', 'Consolas', monospace",
        theme: terminalTheme,
        allowProposedApi: true,
    });

    const fitAddon = new FitAddon.FitAddon();
    term.loadAddon(fitAddon);

    const containerEl = document.createElement("div");
    containerEl.className = "terminal-instance";
    containerEl.id = `terminal-instance-${id}`;
    document.getElementById("terminal-container").appendChild(containerEl);

    // Open into visible container so xterm can measure fonts/canvas
    term.open(containerEl);

    term.onData((data) => {
        window.via.terminalInput(id, data);
    });

    const entry = { id, term, fitAddon, containerEl, name: null };
    terminals.push(entry);

    // Start PTY
    window.via.terminalStart(id, cwd || undefined);

    setTimeout(() => {
        fitAddon.fit();
        const dims = fitAddon.proposeDimensions();
        if (dims) {
            window.via.terminalResize(id, dims.cols, dims.rows);
        }
        term.focus();
        // Hide if not the active terminal (after init is done)
        if (activeTerminalId && activeTerminalId !== id) {
            containerEl.style.display = "none";
        }
    }, 100);

    return entry;
}

function switchToTerminal(id) {
    activeTerminalId = id;
    terminals.forEach((t) => {
        t.containerEl.style.display = t.id === id ? "" : "none";
    });
    renderTerminalTabs();

    // Flush any buffered output for this terminal
    const buffered = terminalBuffers.get(id);
    if (buffered && buffered.length > 0) {
        const entry = getTerminal(id);
        if (entry) entry.term.write(buffered.join(""));
        terminalBuffers.delete(id);
    }

    const entry = getTerminal(id);
    if (entry) {
        setTimeout(() => {
            entry.fitAddon.fit();
            entry.term.focus();
        }, 50);
    }
}

function closeTerminal(id) {
    const idx = terminals.findIndex((t) => t.id === id);
    if (idx === -1) return;

    // Don't close the last terminal
    if (terminals.length === 1) return;

    window.via.terminalKill(id);
    terminals[idx].term.dispose();
    terminals[idx].containerEl.remove();
    terminals.splice(idx, 1);

    if (activeTerminalId === id) {
        const next = terminals[Math.min(idx, terminals.length - 1)];
        switchToTerminal(next.id);
    } else {
        renderTerminalTabs();
    }
}

function addTerminalTab() {
    const entry = createTerminal(repoPath || undefined);
    switchToTerminal(entry.id);
}

function renderTerminalTabs() {
    const tabsEl = document.getElementById("terminal-tabs");
    tabsEl.innerHTML = terminals
        .map((t, i) => {
            const active = t.id === activeTerminalId ? "active" : "";
            const label = t.name || `Terminal ${i + 1}`;
            const closeBtn = terminals.length > 1
                ? `<span class="terminal-tab-close" onclick="event.stopPropagation(); closeTerminal(${t.id})">&times;</span>`
                : "";
            return `<div class="terminal-tab ${active}" data-terminal-id="${t.id}" onclick="switchToTerminal(${t.id})" oncontextmenu="event.preventDefault(); startRenameTab(${t.id})">
                <span class="terminal-tab-label">${escapeHtml(label)}</span>
                ${closeBtn}
            </div>`;
        })
        .join("");
}

function startRenameTab(id) {
    const entry = getTerminal(id);
    if (!entry) return;

    const tabEl = document.querySelector(`.terminal-tab[data-terminal-id="${id}"]`);
    if (!tabEl) return;

    const labelEl = tabEl.querySelector(".terminal-tab-label");
    const currentName = entry.name || labelEl.textContent;

    const input = document.createElement("input");
    input.type = "text";
    input.className = "terminal-tab-rename";
    input.value = currentName;
    labelEl.replaceWith(input);
    input.focus();
    input.select();

    function commitRename() {
        const newName = input.value.trim();
        if (newName) {
            entry.name = newName;
        }
        saveTerminalNames();
        renderTerminalTabs();
    }

    input.addEventListener("blur", commitRename);
    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            input.blur();
        }
        if (e.key === "Escape") {
            e.preventDefault();
            // Cancel — don't change name
            input.removeEventListener("blur", commitRename);
            renderTerminalTabs();
        }
    });
}

function saveCurrentRepoTerminals(path) {
    if (!path || terminals.length === 0) return;
    // Hide all terminal containers
    terminals.forEach((t) => {
        t.containerEl.style.display = "none";
    });
    repoTerminals.set(path, {
        terminals: [...terminals],
        activeTerminalId,
        terminalIdCounter,
    });
}

function restoreRepoTerminals(path) {
    const saved = repoTerminals.get(path);
    if (saved) {
        terminals = saved.terminals;
        activeTerminalId = saved.activeTerminalId;
        terminalIdCounter = saved.terminalIdCounter;
        repoTerminals.delete(path); // Now active, remove from saved
        switchToTerminal(activeTerminalId);
    } else {
        // No saved terminals for this repo — create a fresh one
        terminals = [];
        terminalIdCounter = 0;
        const savedNames = loadTerminalNames();
        const entry = createTerminal(path);
        if (savedNames[0]) entry.name = savedNames[0];
        switchToTerminal(entry.id);
    }
}

function startTerminal(cwd) {
    // Kill all existing terminals (used for initial launch with no repo)
    terminals.forEach((t) => {
        window.via.terminalKill(t.id);
        t.term.dispose();
        t.containerEl.remove();
    });
    terminals = [];
    terminalIdCounter = 0;

    const savedNames = loadTerminalNames();
    const entry = createTerminal(cwd);
    if (savedNames[0]) entry.name = savedNames[0];
    switchToTerminal(entry.id);
}

function restartTerminal() {
    if (!activeTerminalId) return;
    const entry = getTerminal(activeTerminalId);
    if (!entry) return;

    window.via.terminalKill(entry.id);
    entry.term.clear();

    window.via.terminalStart(entry.id, repoPath || undefined);

    setTimeout(() => {
        const dims = entry.fitAddon.proposeDimensions();
        if (dims) {
            window.via.terminalResize(entry.id, dims.cols, dims.rows);
        }
    }, 100);
}

// Receive output from PTY — buffer writes for background terminals
const terminalBuffers = new Map();
let bufferFlushTimer = null;

function flushTerminalBuffers() {
    for (const [id, chunks] of terminalBuffers) {
        // Only flush for terminals in the current repo's set
        if (!isActiveTerminal(id)) continue;
        const entry = getTerminal(id);
        if (entry && chunks.length > 0) {
            entry.term.write(chunks.join(""));
        }
        terminalBuffers.delete(id);
    }
    bufferFlushTimer = null;
}

window.via.onTerminalOutput((id, data) => {
    const entry = getTerminal(id);
    if (!entry) return;

    if (id === activeTerminalId && isActiveTerminal(id)) {
        entry.term.write(data);
    } else {
        // Buffer background terminal output (including other repo terminals)
        if (!terminalBuffers.has(id)) terminalBuffers.set(id, []);
        terminalBuffers.get(id).push(data);
        if (!bufferFlushTimer) {
            bufferFlushTimer = setTimeout(flushTerminalBuffers, 500);
        }
    }
});

window.via.onTerminalExit((id) => {
    const entry = getTerminal(id);
    if (entry) {
        entry.term.write("\r\n\x1b[33m[Session ended. Click restart to begin a new session.]\x1b[0m\r\n");
    }
});

// Handle window resize
window.addEventListener("resize", () => {
    const entry = getTerminal(activeTerminalId);
    if (entry) {
        entry.fitAddon.fit();
        const dims = entry.fitAddon.proposeDimensions();
        if (dims) {
            window.via.terminalResize(entry.id, dims.cols, dims.rows);
        }
    }
});
