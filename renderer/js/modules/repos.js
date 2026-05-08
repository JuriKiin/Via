// ── Saved Repos (localStorage) ───────────────────────────────────────────────

function getSavedRepos() {
    try {
        return JSON.parse(localStorage.getItem("via_repos") || "[]");
    } catch {
        return [];
    }
}

// Worktree repos are ephemeral — not persisted across restarts
let worktreeRepos = [];

function saveRepos(repos) {
    localStorage.setItem("via_repos", JSON.stringify(repos));
}

function renderSavedRepos() {
    const container = document.getElementById("saved-repos");
    const repos = [...getSavedRepos(), ...worktreeRepos];

    if (repos.length === 0) {
        container.innerHTML = '<p class="empty-repos">No repositories yet</p>';
    } else {
        container.innerHTML = repos
            .map(
                (r) => `
                <div class="repo-item ${r.path === repoPath ? "active" : ""}" onclick="selectRepo('${escapeHtml(r.path)}')" oncontextmenu="showRepoContextMenu(event, '${escapeHtml(r.path)}')">
                    <div class="repo-item-info">
                        <span class="repo-item-name">${escapeHtml(r.name)}${r.isWorktree ? '<span class="worktree-badge">worktree</span>' : ''}</span>
                        <span class="repo-item-path">${escapeHtml(r.path)}</span>
                    </div>
                    <button class="repo-remove-btn" onclick="event.stopPropagation(); removeRepo('${escapeHtml(r.path)}')" title="Remove">&times;</button>
                </div>`
            )
            .join("");
    }

    renderCollapsedRepos();
}

function renderCollapsedRepos() {
    const container = document.getElementById("collapsed-repos");
    if (!container) return;
    const repos = [...getSavedRepos(), ...worktreeRepos];
    container.innerHTML = repos
        .map((r) => {
            const letter = (r.name || "?").charAt(0);
            const isActive = r.path === repoPath;
            const isWorktree = !!r.isWorktree;
            const escPath = escapeHtml(r.path);
            const tooltip = `${r.name}${isWorktree ? " (worktree)" : ""}`;
            return `<button class="collapsed-repo-item${isActive ? " active" : ""}${isWorktree ? " worktree" : ""}" onclick="selectRepo('${escPath}')" oncontextmenu="showRepoContextMenu(event, '${escPath}')" data-tooltip="${escapeHtml(tooltip)}" aria-label="${escapeHtml(tooltip)}">${escapeHtml(letter)}</button>`;
        })
        .join("");
}

async function selectRepo(path) {
    const data = await window.via.validateRepo(path);

    if (data.valid) {
        const previousRepo = repoPath;

        // Save current repo's terminals before switching
        if (previousRepo && previousRepo !== data.path) {
            saveCurrentRepoTerminals(previousRepo);
        }

        repoPath = data.path;
        renderSavedRepos();

        document.getElementById("branch-info").style.display = "";

        window.via.getRemoteUrl(repoPath).then((res) => {
            githubBaseUrl = res.url || null;
        });

        // Restore or create terminals for this repo
        if (previousRepo !== data.path) {
            restoreRepoTerminals(data.path);
        }

        refreshBranchDiff();
        startDiffPolling();
        startAutoFetch();
    } else {
        alert("This repository path is no longer valid.");
        removeRepo(path);
    }
}

async function browseForRepo() {
    const dirPath = await window.via.pickDirectory();
    if (!dirPath) return;

    const data = await window.via.validateRepo(dirPath);
    if (data.valid) {
        if (data.isWorktree) {
            // Worktrees are shown temporarily — not saved to localStorage
            if (!worktreeRepos.some((r) => r.path === data.path)) {
                worktreeRepos.push({ name: data.name, path: data.path, isWorktree: true });
            }
            renderSavedRepos();
        } else {
            const repos = getSavedRepos();
            if (!repos.some((r) => r.path === data.path)) {
                repos.push({ name: data.name, path: data.path });
                saveRepos(repos);
            }
        }
        selectRepo(data.path);
    } else {
        alert("The selected folder is not a git repository.");
    }
}

function removeRepo(path) {
    // Remove from worktree list if it's a temporary worktree entry
    const worktreeIdx = worktreeRepos.findIndex((r) => r.path === path);
    if (worktreeIdx !== -1) {
        worktreeRepos.splice(worktreeIdx, 1);
    } else {
        const repos = getSavedRepos().filter((r) => r.path !== path);
        saveRepos(repos);
    }

    // Clean up saved terminals for removed repo
    const saved = repoTerminals.get(path);
    if (saved) {
        saved.terminals.forEach((t) => {
            window.via.terminalKill(t.id);
            t.term.dispose();
            t.containerEl.remove();
        });
        repoTerminals.delete(path);
    }
    localStorage.removeItem(terminalNamesKey(path));

    if (repoPath === path) {
        repoPath = "";
        document.getElementById("branch-info").style.display = "none";
        stopDiffPolling();
        stopAutoFetch();
        renderBranchTracking(null);
        document.querySelector(".app-layout").classList.remove("diff-panel-collapsed");
        document.getElementById("branch-diff-container").innerHTML =
            '<div class="empty-state">Select a repository to see changes</div>';
        document.getElementById("diff-status").innerHTML = "";
        lastDiffStatus = "";
        lastDiffText = "";
    }
    renderSavedRepos();
}

// ── Repo Context Menu ───────────────────────────────────────────────────────

let activeContextRepoPath = null;

function showRepoContextMenu(e, path) {
    e.preventDefault();
    e.stopPropagation();

    activeContextRepoPath = path;
    if (typeof hideDiffContextMenu === "function") hideDiffContextMenu();

    const menu = document.getElementById("repo-context-menu");
    menu.style.display = "block";
    menu.style.left = e.clientX + "px";
    menu.style.top = e.clientY + "px";

    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 4) + "px";
    if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 4) + "px";
}

function hideRepoContextMenu() {
    const menu = document.getElementById("repo-context-menu");
    if (menu) menu.style.display = "none";
    activeContextRepoPath = null;
}

async function openRepoInGithub() {
    if (!activeContextRepoPath) return;
    const path = activeContextRepoPath;
    hideRepoContextMenu();

    const res = await window.via.getRemoteUrl(path);
    if (res.url) {
        window.via.openExternal(res.url);
    } else {
        alert("No GitHub remote found for this repository.");
    }
}

function openRepoInFinder() {
    if (!activeContextRepoPath) return;
    const path = activeContextRepoPath;
    hideRepoContextMenu();
    window.via.openInFinder(path);
}
