// ── Tools (overlay manager) ──────────────────────────────────────────────────

function openTool(toolId) {
    // Deactivate all tools (expanded sidebar + collapsed rail)
    document.querySelectorAll(".tool-item").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".collapsed-tool").forEach((t) => {
        t.classList.toggle("active", t.dataset.tool === toolId);
    });

    // Hide all overlays
    document.getElementById("preferences-overlay").style.display = "none";
    document.getElementById("git-reference-overlay").style.display = "none";
    document.getElementById("snippets-overlay").style.display = "none";
    document.getElementById("changelog-overlay").style.display = "none";
    document.getElementById("stashes-overlay").style.display = "none";
    document.getElementById("blame-overlay").style.display = "none";
    document.getElementById("history-overlay").style.display = "none";
    document.getElementById("terminal-header").style.display = "";

    if (toolId === "terminal") {
        document.getElementById("tool-terminal").classList.add("active");
        const entry = getTerminal(activeTerminalId);
        if (entry) {
            setTimeout(() => entry.fitAddon.fit(), 50);
        }
        return;
    }

    if (toolId === "preferences") {
        document.getElementById("terminal-header").style.display = "none";
        document.getElementById("preferences-overlay").style.display = "flex";
        document.getElementById("tool-preferences").classList.add("active");
        renderThemeSwatches();
        document.getElementById("theme-input").value = getCurrentThemeString();
    }

    if (toolId === "git-reference") {
        document.getElementById("terminal-header").style.display = "none";
        document.getElementById("git-reference-overlay").style.display = "flex";
        document.getElementById("tool-git-reference").classList.add("active");
    }

    if (toolId === "changelog") {
        document.getElementById("terminal-header").style.display = "none";
        document.getElementById("changelog-overlay").style.display = "flex";
        document.getElementById("tool-changelog").classList.add("active");
        loadChangelog();
    }

    if (toolId === "snippets") {
        document.getElementById("terminal-header").style.display = "none";
        document.getElementById("snippets-overlay").style.display = "flex";
        document.getElementById("tool-snippets").classList.add("active");
        renderSnippets();
    }

    if (toolId === "stashes") {
        if (!repoPath) {
            alert("Please select a repository first.");
            return;
        }
        document.getElementById("terminal-header").style.display = "none";
        document.getElementById("stashes-overlay").style.display = "flex";
        document.getElementById("tool-stashes").classList.add("active");
        loadStashesView();
    }

    if (toolId === "blame") {
        if (!repoPath) {
            alert("Please select a repository first.");
            return;
        }
        document.getElementById("terminal-header").style.display = "none";
        document.getElementById("blame-overlay").style.display = "flex";
        document.getElementById("tool-blame").classList.add("active");
        document.getElementById("blame-file-input").focus();
    }

    if (toolId === "history") {
        if (!repoPath) {
            alert("Please select a repository first.");
            return;
        }
        document.getElementById("terminal-header").style.display = "none";
        document.getElementById("history-overlay").style.display = "flex";
        document.getElementById("tool-history").classList.add("active");
        loadHistory(true);
    }
}

function closeTool() {
    openTool("terminal");
}

// ── Resizable Diff Panel ─────────────────────────────────────────────────────

(function () {
    const handle = document.getElementById("resize-handle");
    const diffPanel = document.getElementById("diff-panel");
    let isResizing = false;

    handle.addEventListener("mousedown", (e) => {
        isResizing = true;
        handle.classList.add("active");
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        e.preventDefault();
    });

    document.addEventListener("mousemove", (e) => {
        if (!isResizing) return;
        const newWidth = window.innerWidth - e.clientX;
        const clamped = Math.max(200, Math.min(newWidth, window.innerWidth * 0.7));
        diffPanel.style.width = clamped + "px";

        // Refit terminal when resizing
        const active = getTerminal(activeTerminalId);
        if (active) active.fitAddon.fit();
    });

    document.addEventListener("mouseup", () => {
        if (!isResizing) return;
        isResizing = false;
        handle.classList.remove("active");
        document.body.style.cursor = "";
        document.body.style.userSelect = "";

        const activeEntry = getTerminal(activeTerminalId);
        if (activeEntry) {
            activeEntry.fitAddon.fit();
            const dims = activeEntry.fitAddon.proposeDimensions();
            if (dims) window.via.terminalResize(activeEntry.id, dims.cols, dims.rows);
        }
    });
})();

// ── Resizable Sidebar ───────────────────────────────────────────────────────

(function () {
    const handle = document.getElementById("sidebar-resize-handle");
    const sidebar = document.getElementById("sidebar");
    const COLLAPSE_THRESHOLD = 100;
    let isResizing = false;

    handle.addEventListener("mousedown", (e) => {
        isResizing = true;
        handle.classList.add("active");
        sidebar.classList.add("resizing");
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        e.preventDefault();
    });

    document.addEventListener("mousemove", (e) => {
        if (!isResizing) return;
        const layout = document.querySelector(".app-layout");
        const sidebarLeft = sidebar.getBoundingClientRect().left;
        const newWidth = e.clientX - sidebarLeft;

        if (newWidth < COLLAPSE_THRESHOLD) {
            if (!layout.classList.contains("sidebar-collapsed")) {
                layout.classList.add("sidebar-collapsed");
                sidebar.style.width = "";
                sidebar.style.minWidth = "";
                updateDragBarOffset();
            }
        } else {
            layout.classList.remove("sidebar-collapsed");
            const clamped = Math.max(COLLAPSE_THRESHOLD, Math.min(newWidth, window.innerWidth * 0.4));
            sidebar.style.width = clamped + "px";
            sidebar.style.minWidth = clamped + "px";
            updateDragBarOffset();
        }

        const active = getTerminal(activeTerminalId);
        if (active) active.fitAddon.fit();
    });

    document.addEventListener("mouseup", () => {
        if (!isResizing) return;
        isResizing = false;
        handle.classList.remove("active");
        sidebar.classList.remove("resizing");
        document.body.style.cursor = "";
        document.body.style.userSelect = "";

        const activeEntry = getTerminal(activeTerminalId);
        if (activeEntry) {
            activeEntry.fitAddon.fit();
            const dims = activeEntry.fitAddon.proposeDimensions();
            if (dims) window.via.terminalResize(activeEntry.id, dims.cols, dims.rows);
        }
    });
})();

// ── Sidebar Toggle ──────────────────────────────────────────────────────────

function updateDragBarOffset() {
    const layout = document.querySelector(".app-layout");
    const dragBar = document.querySelector(".drag-bar");
    if (!dragBar) return;
    if (layout.classList.contains("sidebar-collapsed")) {
        dragBar.style.left = "48px";
    } else {
        const sidebar = document.getElementById("sidebar");
        dragBar.style.left = (sidebar.offsetWidth || 0) + "px";
    }
}

function toggleSidebar() {
    const layout = document.querySelector(".app-layout");
    const sidebar = document.getElementById("sidebar");
    layout.classList.toggle("sidebar-collapsed");
    // Reset inline resize styles so CSS variable takes over when expanding
    if (!layout.classList.contains("sidebar-collapsed")) {
        sidebar.style.width = "";
        sidebar.style.minWidth = "";
    }
    updateDragBarOffset();
    // Refit active terminal after sidebar animation
    setTimeout(() => {
        const entry = getTerminal(activeTerminalId);
        if (entry) {
            entry.fitAddon.fit();
            const dims = entry.fitAddon.proposeDimensions();
            if (dims) window.via.terminalResize(entry.id, dims.cols, dims.rows);
        }
    }, 50);
}

// ── Keyboard Shortcuts (from main process menu) ─────────────────────────────

window.via.onShortcut((action) => {
    switch (action) {
        case "toggle-sidebar":
            toggleSidebar();
            break;
        case "open-terminal":
            openTool("terminal");
            break;
        case "open-search":
            openTool("history");
            // Auto-expand the filters panel when the user invoked Cmd+F.
            setTimeout(() => {
                const body = document.getElementById("history-filters-body");
                if (body && body.style.display === "none") toggleHistoryFilters();
                const input = document.getElementById("history-file-input");
                if (input) input.focus();
            }, 50);
            break;
        case "new-terminal":
            openTool("terminal");
            addTerminalTab();
            break;
        case "open-repo":
            browseForRepo();
            break;
        case "open-pinwheel":
            openPinwheel();
            break;
        case "close-pinwheel":
            closePinwheel();
            break;
    }
});
