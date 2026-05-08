// ── Branch Diff (Right Panel) ────────────────────────────────────────────────

let branchDiffMode = "line-by-line";
let branchDiffTimer = null;
let lastDiffStatus = "";
let lastDiffText = "";
let lastImageFiles = [];

async function refreshBranchDiff(force) {
    await _refreshBranchDiffCore(force);
    const container = document.getElementById("branch-diff-container");
    setupCollapsibleDiffs(container);
    setupDiffContextMenus(container);
    pushDiffToPopout();
}

async function _refreshBranchDiffCore(force) {
    if (!repoPath) return;

    const data = await window.via.branchDiff(repoPath);

    if (data.branch) {
        document.getElementById("current-branch-label").textContent = data.branch;
        document.getElementById("branch-info").style.display = "";
    }

    refreshBranchTracking();

    // Skip expensive re-render if nothing changed
    const newStatus = data.status || "";
    const newDiff = data.diff || "";
    if (!force && newStatus === lastDiffStatus && newDiff === lastDiffText) return;
    lastDiffStatus = newStatus;
    lastDiffText = newDiff;

    // Fully hide the right diff panel when there are no changes
    document.querySelector(".app-layout").classList.toggle(
        "diff-panel-collapsed",
        !newStatus && !newDiff
    );

    const discardBtn = document.getElementById("discard-all-btn");
    if (discardBtn) {
        discardBtn.style.display = newStatus || newDiff ? "" : "none";
    }

    const statusEl = document.getElementById("diff-status");
    if (newStatus) {
        statusEl.innerHTML = newStatus
            .split("\n")
            .map((line) => {
                const code = line.substring(0, 2);
                const rawFile = line.substring(3);
                const file = escapeHtml(rawFile);
                const escapedFile = escapeHtml(rawFile.replace(/'/g, "\\'"));
                const escapedCode = escapeHtml(code.replace(/'/g, "\\'"));
                const discardBtn = `<span class="status-discard-btn" onclick="event.stopPropagation(); discardFileChange('${escapedFile}', '${escapedCode}')" title="Discard change">&times;</span>`;
                const ctx = `oncontextmenu="showDiffContextMenu(event, '${escapedFile}')"`;
                const send = `data-send-value="${escapedFile}" title="⌘+click to send filename to terminal"`;
                const cls = "send-to-terminal status-file-link";
                if (code.includes("M")) return `<span class="status-modified ${cls}" onclick="scrollToDiffFile('${escapedFile}')" ${ctx} ${send}> M ${file}${discardBtn}</span>`;
                if (code.includes("A")) return `<span class="status-added ${cls}" onclick="scrollToDiffFile('${escapedFile}')" ${ctx} ${send}> A ${file}${discardBtn}</span>`;
                if (code.includes("D")) return `<span class="status-deleted ${cls}" onclick="scrollToDiffFile('${escapedFile}')" ${ctx} ${send}> D ${file}${discardBtn}</span>`;
                if (code.includes("?")) return `<span class="status-untracked ${cls}" onclick="scrollToDiffFile('${escapedFile}')" ${ctx} ${send}>?? ${file}${discardBtn}</span>`;
                return `<span>${escapeHtml(line)}</span>`;
            })
            .join("\n");
    } else {
        statusEl.innerHTML = "";
    }

    const imageExtensions = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico"];
    const imageFiles = [];
    if (newStatus) {
        newStatus.split("\n").forEach(line => {
            const file = line.substring(3);
            if (imageExtensions.some(ext => file.toLowerCase().endsWith(ext))) {
                imageFiles.push(file);
            }
        });
    }
    lastImageFiles = imageFiles;

    const container = document.getElementById("branch-diff-container");
    if (!newDiff && imageFiles.length === 0) {
        container.innerHTML = '<div class="empty-state">No uncommitted changes</div>';
        return;
    }

    container.innerHTML = "";

    if (newDiff) {
        const targetElement = document.createElement("div");
        container.appendChild(targetElement);

        const diff2htmlUi = new Diff2HtmlUI(targetElement, newDiff, {
            drawFileList: false,
            matching: "lines",
            outputFormat: branchDiffMode,
            highlight: true,
        });
        diff2htmlUi.draw();
        diff2htmlUi.highlightCode();
    }

    // Append image previews
    if (imageFiles.length > 0) {
        imageFiles.forEach(file => {
            const imgPath = encodeURI(`${repoPath}/${file}`);
            const imgHtml = `<div style="padding: 16px; text-align: center; background: var(--bg-surface);"><img src="file://${imgPath}?t=${Date.now()}" style="max-width: 100%; max-height: 500px; border: 1px solid var(--border-color); border-radius: 4px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" /></div>`;

            const wrappers = Array.from(container.querySelectorAll(".d2h-file-wrapper"));
            let existingWrapper = wrappers.find(w => {
                const header = w.querySelector(".d2h-file-name");
                return header && header.textContent.trim() === file;
            });

            if (existingWrapper) {
                // Overwrite standard text/binary diff with image preview
                const content = existingWrapper.querySelector(".d2h-file-content") || existingWrapper.querySelector("tbody");
                if (content) {
                    content.outerHTML = imgHtml;
                }
            } else {
                // Inject fake d2h-file-wrapper for untracked images to look consistent
                const wrapper = document.createElement("div");
                wrapper.className = "d2h-file-wrapper";
                wrapper.innerHTML = `
                <div class="d2h-file-header">
                    <span class="d2h-file-name-wrapper">
                        <svg aria-hidden="true" class="d2h-icon" height="16" version="1.1" viewBox="0 0 12 16" width="12">
                            <path d="M6 5L2 5 2 4 6 4 6 5 6 5ZM2 8L9 8 9 7 2 7 2 8 2 8ZM2 10L9 10 9 9 2 9 2 10 2 10ZM2 12L9 12 9 11 2 11 2 12 2 12ZM12 4.5L12 14C12 14.6 11.6 15 11 15L1 15C0.5 15 0 14.6 0 14L0 2C0 1.5 0.5 1 1 1L8.5 1 12 4.5 12 4.5ZM11 5L8 2 1 2 1 14 11 14 11 5 11 5Z"></path>
                        </svg>
                        <span class="d2h-file-name">${escapeHtml(file)}</span>
                    </span>
                </div>
                ${imgHtml}
                `;
                container.appendChild(wrapper);
            }
        });
    }
}

function switchBranchDiffMode(mode) {
    branchDiffMode = mode;
    document.getElementById("diff-mode-unified").classList.toggle("active", mode === "line-by-line");
    document.getElementById("diff-mode-split").classList.toggle("active", mode === "side-by-side");
    lastDiffText = "";
    refreshBranchDiff(true);
}

async function discardFileChange(file, statusCode) {
    if (!repoPath) return;
    if (!confirm(`Discard changes to "${file}" ? This cannot be undone.`)) return;

    const result = await window.via.discardFile(repoPath, file, statusCode);
    if (result.ok) {
        refreshBranchDiff(true);
    } else {
        alert(`Failed to discard: ${result.error}`);
    }
}

async function discardAllChanges() {
    if (!repoPath) return;
    if (!confirm("Discard ALL changes? This cannot be undone.")) return;

    const result = await window.via.discardAll(repoPath);
    if (result.ok) {
        refreshBranchDiff(true);
    } else {
        alert(`Failed to discard: ${result.error}`);
    }
}

function startDiffPolling() {
    stopDiffPolling();
    branchDiffTimer = setInterval(refreshBranchDiff, 10000);
}

function stopDiffPolling() {
    if (branchDiffTimer) {
        clearInterval(branchDiffTimer);
        branchDiffTimer = null;
    }
}

// ── Diff pop-out window ─────────────────────────────────────────────────────

let diffPopoutOpen = false;

function getActiveRepoName() {
    const all = [...getSavedRepos(), ...worktreeRepos];
    const found = all.find((r) => r.path === repoPath);
    return found ? found.name : "";
}

function buildDiffPopoutPayload() {
    return {
        repoName: getActiveRepoName(),
        repoPath,
        branch: document.getElementById("current-branch-label")?.textContent || "",
        diff: lastDiffText,
        statusHtml: document.getElementById("diff-status")?.innerHTML || "",
        imageFiles: lastImageFiles.slice(),
    };
}

function pushDiffToPopout() {
    if (!diffPopoutOpen) return;
    window.via.diffPopupUpdate(buildDiffPopoutPayload());
}

async function toggleDiffPopout() {
    if (diffPopoutOpen) {
        window.via.diffPopupClose();
        return; // diffPopoutOpen flips back to false in onDiffPopupClosed
    }
    if (!repoPath) {
        alert("Open a repository first.");
        return;
    }
    diffPopoutOpen = true;
    document.querySelector(".app-layout").classList.add("diff-panel-popped-out");
    document.getElementById("diff-popout-btn")?.classList.add("active");
    await window.via.openDiffPopup(buildDiffPopoutPayload());
}

if (window.via.onDiffPopupClosed) {
    window.via.onDiffPopupClosed(() => {
        diffPopoutOpen = false;
        document.querySelector(".app-layout").classList.remove("diff-panel-popped-out");
        document.getElementById("diff-popout-btn")?.classList.remove("active");
        // Force a re-render of the in-app diff panel since it was hidden.
        refreshBranchDiff(true);
    });
}

// ── Scroll to Diff File ─────────────────────────────────────────────────────

function scrollToDiffFile(filename) {
    const container = document.getElementById("branch-diff-container");
    const wrappers = container.querySelectorAll(".d2h-file-wrapper");
    for (const wrapper of wrappers) {
        const nameEl = wrapper.querySelector(".d2h-file-name");
        if (nameEl && nameEl.textContent.trim() === filename) {
            // Expand if collapsed
            if (wrapper.classList.contains("collapsed")) {
                wrapper.classList.remove("collapsed");
                collapsedFiles.delete(filename);
            }
            wrapper.scrollIntoView({ behavior: "smooth", block: "start" });
            // Brief highlight
            wrapper.classList.add("diff-file-highlight");
            setTimeout(() => wrapper.classList.remove("diff-file-highlight"), 1500);
            return;
        }
    }
}

// ── Collapse / Expand All Diffs ─────────────────────────────────────────────

let allCollapsed = false;

function toggleCollapseAll() {
    const container = document.getElementById("branch-diff-container");
    const wrappers = container.querySelectorAll(".d2h-file-wrapper");
    allCollapsed = !allCollapsed;

    wrappers.forEach((wrapper) => {
        const name = getFileName(wrapper.querySelector(".d2h-file-header"));
        if (allCollapsed) {
            wrapper.classList.add("collapsed");
            if (name) collapsedFiles.add(name);
        } else {
            wrapper.classList.remove("collapsed");
            if (name) collapsedFiles.delete(name);
        }
    });

    const btn = document.getElementById("collapse-all-btn");
    btn.textContent = allCollapsed ? "Expand All" : "Collapse All";
}

// ── Collapsible Diff Files ───────────────────────────────────────────────────

// Track collapsed files by name so state survives re-renders
const collapsedFiles = new Set();

function getFileName(header) {
    const nameEl = header.querySelector(".d2h-file-name");
    return nameEl ? nameEl.textContent.trim() : null;
}

function setupCollapsibleDiffs(container) {
    const wrappers = container.querySelectorAll(".d2h-file-wrapper");
    wrappers.forEach((wrapper) => {
        const header = wrapper.querySelector(".d2h-file-header");
        if (!header) return;

        const name = getFileName(header);

        // Tag the filename element so ⌘+click sends it to the terminal.
        const nameEl = header.querySelector(".d2h-file-name");
        if (nameEl && name) {
            nameEl.classList.add("send-to-terminal");
            nameEl.dataset.sendValue = name;
            nameEl.title = "⌘+click to send filename to terminal";
        }

        // Restore collapsed state
        if (name && collapsedFiles.has(name)) {
            wrapper.classList.add("collapsed");
        }

        header.addEventListener("click", () => {
            wrapper.classList.toggle("collapsed");
            if (name) {
                if (wrapper.classList.contains("collapsed")) {
                    collapsedFiles.add(name);
                } else {
                    collapsedFiles.delete(name);
                }
            }
        });
    });
}

// ── Diff File Context Menu ──────────────────────────────────────────────────

let diffContextFile = null;

function getStatusCodeForFile(filename) {
    if (!lastDiffStatus) return null;
    for (const line of lastDiffStatus.split("\n")) {
        const rawFile = line.substring(3);
        if (rawFile === filename) return line.substring(0, 2);
    }
    return null;
}

function showDiffContextMenu(e, filename) {
    e.preventDefault();
    e.stopPropagation();
    diffContextFile = filename;

    const menu = document.getElementById("diff-context-menu");
    menu.style.display = "block";
    menu.style.left = e.clientX + "px";
    menu.style.top = e.clientY + "px";

    // Clamp to viewport
    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 4) + "px";
    if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 4) + "px";
}

function hideDiffContextMenu() {
    document.getElementById("diff-context-menu").style.display = "none";
    diffContextFile = null;
}

document.getElementById("diff-context-finder").addEventListener("mousedown", (e) => {
    e.stopPropagation();
    if (!diffContextFile) return;
    const file = diffContextFile;
    hideDiffContextMenu();
    window.via.openInFinder(`${repoPath}/${file}`);
});

document.getElementById("diff-context-blame").addEventListener("mousedown", (e) => {
    e.stopPropagation();
    if (!diffContextFile) return;
    const file = diffContextFile;
    hideDiffContextMenu();
    openTool("blame");
    loadBlame(file);
});

document.getElementById("diff-context-discard").addEventListener("mousedown", (e) => {
    e.stopPropagation();
    if (!diffContextFile) return;
    const file = diffContextFile;
    const code = getStatusCodeForFile(file) || " M";
    hideDiffContextMenu();
    discardFileChange(file, code);
});

document.addEventListener("mousedown", (e) => {
    if (!e.target.closest(".diff-context-menu")) {
        hideDiffContextMenu();
        if (typeof hideRepoContextMenu === "function") hideRepoContextMenu();
    }
});

function setupDiffContextMenus(container) {
    const wrappers = container.querySelectorAll(".d2h-file-wrapper");
    wrappers.forEach((wrapper) => {
        const header = wrapper.querySelector(".d2h-file-header");
        if (!header) return;
        const name = getFileName(header);
        if (!name) return;

        header.addEventListener("contextmenu", (e) => {
            showDiffContextMenu(e, name);
        });
    });
}
