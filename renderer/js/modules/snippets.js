// ── Snippets / Aliases ───────────────────────────────────────────────────────

function getSnippets() {
    try {
        return JSON.parse(localStorage.getItem("via_snippets") || "[]");
    } catch {
        return [];
    }
}

function saveSnippets(snippets) {
    localStorage.setItem("via_snippets", JSON.stringify(snippets));
}

function renderSnippets() {
    const list = document.getElementById("snippets-list");
    const snippets = getSnippets();

    if (snippets.length === 0) {
        list.innerHTML = '<div class="empty-state">No snippets saved. Click + to add one.</div>';
        return;
    }

    list.innerHTML = snippets.map(s => {
        const slotColor = s.pinSlot != null ? SLOT_COLORS[s.pinSlot] : null;
        const pinDot = slotColor
            ? `<span title="${SLOT_NAMES[s.pinSlot]} wheel slot" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${slotColor};margin-right:5px;flex-shrink:0;"></span>`
            : '';
        const nameHtml = s.name
            ? `<div class="snippet-header"><div class="snippet-name" style="${slotColor ? `color:${slotColor}` : ''}">${pinDot}${escapeHtml(s.name)}</div></div>`
            : '';
        const cmdColor = !s.name && slotColor ? `style="color:${slotColor}"` : '';
        return `
        <div class="snippet-card">
            ${nameHtml}
            <div class="snippet-command-wrapper">
                <div class="snippet-command-text" ${cmdColor}>${!s.name && slotColor ? pinDot : ''}${escapeHtml(s.command)}</div>
                <div class="snippet-actions">
                    <button class="snippet-icon-btn" onclick="copySnippet('${s.id}')" title="Copy to clipboard">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    </button>
                    <button class="snippet-icon-btn" onclick="openSnippetModal('${s.id}')" title="Edit snippet">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                    </button>
                    <button class="snippet-icon-btn primary"
                            onclick="runSnippetContextClick(event, '${s.id}', false)"
                            oncontextmenu="runSnippetContextClick(event, '${s.id}', true)" title="Run (Right-click for options)">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l15 8-15 8z"/></svg>
                    </button>
                </div>
            </div>
        </div>
    `}).join("");
}

function copySnippet(id) {
    const snippet = getSnippets().find(s => s.id === id);
    if (!snippet) return;
    navigator.clipboard.writeText(snippet.command).catch(err => {
        console.error('Failed to copy: ', err);
    });
}

// Snippet Context & Execution
let currentSnippetRunId = null;

function runSnippetContextClick(event, id, isRightClick = false) {
    event.preventDefault();
    event.stopPropagation();

    if (isRightClick) {
        showSnippetRunMenu(event, id);
    } else {
        // Normal click => Run immediately in current terminal
        runSnippet(id, false);
    }
}

function showSnippetRunMenu(event, id) {
    currentSnippetRunId = id;
    const menu = document.getElementById("snippet-run-context-menu");
    menu.style.display = "block";

    // Position menu
    let x = event.pageX;
    let y = event.pageY;
    if (x + menu.offsetWidth > window.innerWidth) x = window.innerWidth - menu.offsetWidth;
    if (y + menu.offsetHeight > window.innerHeight) y = window.innerHeight - menu.offsetHeight;

    menu.style.left = x + "px";
    menu.style.top = y + "px";

    const closeListener = (e) => {
        if (!menu.contains(e.target)) {
            menu.style.display = "none";
            document.removeEventListener("mousedown", closeListener);
        }
    };
    setTimeout(() => document.addEventListener("mousedown", closeListener), 0);
}

function runSnippetContext(newTerminal) {
    const menu = document.getElementById("snippet-run-context-menu");
    menu.style.display = "none";
    if (currentSnippetRunId) {
        runSnippet(currentSnippetRunId, newTerminal);
    }
}

function getCommandVars(command) {
    const matches = [...command.matchAll(/\{(\w+)\}/g)];
    return [...new Set(matches.map(m => m[1]))];
}

function runSnippet(id, newTerminal = false) {
    const snippet = getSnippets().find(s => s.id === id);
    if (!snippet) return;

    const vars = getCommandVars(snippet.command);
    if (vars.length > 0) {
        openVarModal(snippet, newTerminal);
        return;
    }

    executeSnippet(snippet, snippet.command, newTerminal);
}

function executeSnippet(snippet, command, newTerminal = false) {
    if (newTerminal) {
        addTerminalTab();
    }

    if (!activeTerminalId) {
        alert("No active terminal found.");
        return;
    }

    // Switch to terminal view to see it run
    openTool('terminal');

    // Send command, optionally followed by Enter
    const input = snippet.autoRun !== false ? command + "\r" : command;
    window.via.terminalInput(activeTerminalId, input);
}

// Variable Prompt Modal
let _varModalSnippet = null;
let _varModalNewTerminal = false;

function openVarModal(snippet, newTerminal = false) {
    _varModalSnippet = snippet;
    _varModalNewTerminal = newTerminal;

    const vars = getCommandVars(snippet.command);
    document.getElementById("snippet-var-title").textContent = snippet.name || "Run Snippet";
    document.getElementById("snippet-var-subtitle").textContent = snippet.command;

    const fields = document.getElementById("snippet-var-fields");
    fields.innerHTML = vars.map(v => `
        <div>
            <label style="display:block; font-size:11px; color:var(--text-secondary); margin-bottom:4px;">${escapeHtml(v)}</label>
            <input type="text" id="var-input-${escapeHtml(v)}" data-var="${escapeHtml(v)}"
                placeholder="${escapeHtml(v)}"
                style="width:100%; padding:6px; background:var(--bg); border:1px solid var(--border); color:var(--text); border-radius:4px; font-family:var(--mono);">
        </div>
    `).join("");

    document.getElementById("snippet-var-modal").style.display = "flex";
    // Focus first input
    const first = fields.querySelector("input");
    if (first) setTimeout(() => first.focus(), 50);

    // Submit on Enter in any input
    fields.querySelectorAll("input").forEach(input => {
        input.addEventListener("keydown", e => {
            if (e.key === "Enter") submitVarModal();
            if (e.key === "Escape") closeVarModal();
        });
    });
}

function closeVarModal() {
    document.getElementById("snippet-var-modal").style.display = "none";
    _varModalSnippet = null;
}

function submitVarModal() {
    if (!_varModalSnippet) return;
    const snippet = _varModalSnippet;
    const newTerminal = _varModalNewTerminal;
    const vars = getCommandVars(snippet.command);
    let command = snippet.command;
    for (const v of vars) {
        const val = document.getElementById(`var-input-${v}`)?.value ?? "";
        command = command.replaceAll(`{${v}}`, val);
    }
    closeVarModal();
    executeSnippet(snippet, command, newTerminal);
}

// Edit Modal
function openSnippetModal(id = null) {
    const modal = document.getElementById("snippet-edit-modal");
    const title = document.getElementById("snippet-modal-title");
    const idInput = document.getElementById("snippet-id-input");
    const nameInput = document.getElementById("snippet-name-input");
    const commandInput = document.getElementById("snippet-command-input");
    const autoRunInput = document.getElementById("snippet-autorun-input");
    const deleteBtn = document.getElementById("snippet-delete-btn");

    updateSlotPickerOccupancy(id);

    if (id) {
        const snippet = getSnippets().find(s => s.id === id);
        if (snippet) {
            title.textContent = "Edit Snippet";
            idInput.value = snippet.id;
            nameInput.value = snippet.name || "";
            commandInput.value = snippet.command || "";
            autoRunInput.checked = snippet.autoRun !== false;
            deleteBtn.style.display = "block";
            if (snippet.pinSlot != null) {
                selectSnippetSlot(snippet.pinSlot);
            } else {
                clearSnippetSlot();
            }
        }
    } else {
        title.textContent = "New Snippet";
        idInput.value = "";
        nameInput.value = "";
        commandInput.value = "";
        autoRunInput.checked = true;
        clearSnippetSlot();
        deleteBtn.style.display = "none";
    }

    modal.style.display = "flex";
    if (!id) setTimeout(() => commandInput.focus(), 50);
}

function closeSnippetModal() {
    document.getElementById("snippet-edit-modal").style.display = "none";
}

function saveSnippetModal() {
    const idInput = document.getElementById("snippet-id-input").value;
    const nameInput = document.getElementById("snippet-name-input").value.trim();
    const commandInput = document.getElementById("snippet-command-input").value.trim();

    if (!commandInput) {
        alert("Command is required.");
        return;
    }

    const autoRun = document.getElementById("snippet-autorun-input").checked;
    const slotRaw = document.getElementById("snippet-slot-input").value;
    const pinSlot = slotRaw !== "" ? parseInt(slotRaw) : null;

    const snippets = getSnippets();

    // Clear any other snippet that currently holds this slot
    if (pinSlot != null) {
        snippets.forEach(s => {
            if (s.pinSlot === pinSlot && s.id !== idInput) s.pinSlot = null;
        });
    }

    if (idInput) {
        const idx = snippets.findIndex(s => s.id === idInput);
        if (idx !== -1) {
            snippets[idx].name = nameInput;
            snippets[idx].command = commandInput;
            snippets[idx].autoRun = autoRun;
            snippets[idx].pinSlot = pinSlot;
        }
    } else {
        snippets.push({
            id: 'snippet_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
            name: nameInput,
            command: commandInput,
            autoRun: autoRun,
            pinSlot: pinSlot
        });
    }

    saveSnippets(snippets);
    closeSnippetModal();
    renderSnippets();
}

function deleteSnippetFromModal() {
    const id = document.getElementById("snippet-id-input").value;
    if (!id) return;

    if (confirm("Are you sure you want to delete this snippet?")) {
        const snippets = getSnippets().filter(s => s.id !== id);
        saveSnippets(snippets);
        closeSnippetModal();
        renderSnippets();
    }
}
