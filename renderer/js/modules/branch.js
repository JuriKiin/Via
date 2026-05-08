// ── Branch tracking (ahead/behind) + auto-fetch ─────────────────────────────

const AUTO_FETCH_INTERVAL_MS = 120000; // 2 min
const FETCH_THROTTLE_MS = 30000;

let autoFetchTimer = null;
let lastFetchAt = 0;

async function refreshBranchTracking() {
    if (!repoPath) {
        renderBranchTracking(null);
        return;
    }
    const data = await window.via.branchTracking(repoPath);
    renderBranchTracking(data);
}

function renderBranchTracking(data) {
    const el = document.getElementById("branch-tracking");
    if (!el) return;

    // Has resolvable upstream — standard ahead/behind
    if (data && data.tracking) {
        if (data.ahead === 0 && data.behind === 0) {
            el.style.display = "none";
            el.innerHTML = "";
            el.removeAttribute("title");
            return;
        }
        const parts = [];
        if (data.ahead > 0) parts.push(`<span class="branch-ahead">↑${data.ahead}</span>`);
        if (data.behind > 0) parts.push(`<span class="branch-behind">↓${data.behind}</span>`);
        el.innerHTML = parts.join("");
        el.title = `${data.ahead} ahead, ${data.behind} behind ${data.upstream}`;
        el.style.display = "";
        return;
    }

    // Upstream was configured but is gone — show ahead count vs default branch + warning
    if (data && data.upstreamGone) {
        const aheadHtml = data.ahead > 0
            ? `<span class="branch-ahead">↑${data.ahead}</span> `
            : "";
        el.innerHTML = `${aheadHtml}<span class="branch-upstream-gone">⚠ upstream gone</span>`;
        const aheadLine = data.ahead > 0 && data.fallback
            ? `${data.ahead} commit${data.ahead === 1 ? "" : "s"} ahead of ${data.fallback}.\n`
            : "";
        el.title = `${aheadLine}The configured upstream no longer exists on the remote.\nRun \`git branch --unset-upstream\` to clear it, or push to recreate it.`;
        el.style.display = "";
        return;
    }

    // Branch exists but has no upstream configured — local-only branch
    if (data && data.branch && data.branch !== "HEAD") {
        const aheadHtml = data.ahead > 0
            ? `<span class="branch-ahead">↑${data.ahead}</span> `
            : "";
        el.innerHTML = `${aheadHtml}<span class="branch-local-only">● local</span>`;
        const aheadLine = data.ahead > 0 && data.fallback
            ? `${data.ahead} commit${data.ahead === 1 ? "" : "s"} ahead of ${data.fallback}.\n`
            : "";
        el.title = `${aheadLine}No upstream configured. Push with \`git push -u origin <branch>\` to start tracking.`;
        el.style.display = "";
        return;
    }

    el.style.display = "none";
    el.innerHTML = "";
    el.removeAttribute("title");
}

async function autoFetchAndRefresh(force = false) {
    if (!repoPath) return;
    const now = Date.now();
    if (!force && now - lastFetchAt < FETCH_THROTTLE_MS) {
        // Still refresh tracking even if we skip the network fetch
        refreshBranchTracking();
        return;
    }
    lastFetchAt = now;
    await window.via.fetchRemote(repoPath); // ignore errors silently — offline / no upstream is fine
    refreshBranchTracking();
}

async function manualRefresh() {
    const btns = document.querySelectorAll(".refresh-btn");
    btns.forEach((b) => b.classList.add("refreshing"));
    try {
        await Promise.all([
            refreshBranchDiff(true),
            autoFetchAndRefresh(true),
        ]);
    } finally {
        btns.forEach((b) => b.classList.remove("refreshing"));
    }
}

function startAutoFetch() {
    stopAutoFetch();
    autoFetchAndRefresh();
    autoFetchTimer = setInterval(autoFetchAndRefresh, AUTO_FETCH_INTERVAL_MS);
}

function stopAutoFetch() {
    if (autoFetchTimer) {
        clearInterval(autoFetchTimer);
        autoFetchTimer = null;
    }
}

// ── Branch Dropdown ─────────────────────────────────────────────────────────

let branchDropdownOpen = false;

async function toggleBranchDropdown() {
    const dropdown = document.getElementById("branch-dropdown");

    if (branchDropdownOpen) {
        dropdown.style.display = "none";
        branchDropdownOpen = false;
        return;
    }

    if (!repoPath) return;

    dropdown.innerHTML = '<div class="loading">Loading...</div>';
    dropdown.style.display = "block";
    branchDropdownOpen = true;

    const [data, worktreeData] = await Promise.all([
        window.via.listBranches(repoPath),
        window.via.listWorktrees(repoPath),
    ]);

    if (!branchDropdownOpen) return; // closed while loading

    // Map branch name → worktree path for branches checked out elsewhere
    const worktreeBranchMap = new Map(
        worktreeData.worktrees
            .filter(wt => wt.branch && wt.path !== repoPath)
            .map(wt => [wt.branch, wt])
    );

    if (data.branches.length === 0) {
        dropdown.innerHTML = '<div class="branch-dropdown-item" style="color:var(--text-secondary)">No branches</div>';
        return;
    }

    dropdown.innerHTML = data.branches
        .map((b) => {
            const isCurrent = b === data.current ? "current" : "";
            const wt = worktreeBranchMap.get(b);
            const isWorktree = !!wt;
            const label = isWorktree
                ? `${escapeHtml(b)}<span class="branch-worktree-badge">${wt.isMain ? "repo" : "worktree"}</span>`
                : escapeHtml(b) + (b === data.current ? " (current)" : "");
            const ctx = b === data.current ? "" : `oncontextmenu="showBranchContextMenu(event, '${escapeHtml(b)}')"`;
            return `<div class="branch-dropdown-item ${isCurrent}${isWorktree ? " is-worktree" : ""}" onclick="selectBranch('${escapeHtml(b)}')" ${ctx}>${label}</div>`;
        })
        .join("");
}

// ── Branch Context Menu ─────────────────────────────────────────────────────

let branchContextName = null;

function showBranchContextMenu(e, branch) {
    e.preventDefault();
    e.stopPropagation();
    branchContextName = branch;

    const menu = document.getElementById("branch-context-menu");
    menu.style.display = "block";
    menu.style.left = e.clientX + "px";
    menu.style.top = e.clientY + "px";

    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 4) + "px";
    if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 4) + "px";
}

function hideBranchContextMenu() {
    const menu = document.getElementById("branch-context-menu");
    if (menu) menu.style.display = "none";
    branchContextName = null;
}

document.addEventListener("mousedown", (e) => {
    if (!e.target.closest("#branch-context-menu")) hideBranchContextMenu();
});

let _deleteBranchState = { branch: null, remote: null };

async function deleteBranchFromContext() {
    if (!branchContextName || !repoPath) return;
    const branch = branchContextName;
    hideBranchContextMenu();

    // Close the dropdown so it doesn't overlap the modal
    const dropdown = document.getElementById("branch-dropdown");
    if (dropdown) dropdown.style.display = "none";
    branchDropdownOpen = false;

    const remoteInfo = await window.via.branchOnRemote(repoPath, branch);
    _deleteBranchState = { branch, remote: remoteInfo.exists ? remoteInfo.remote : null };

    const modal = document.getElementById("delete-branch-modal");
    const message = document.getElementById("delete-branch-message");
    const bothBtn = document.getElementById("delete-branch-both-btn");

    if (remoteInfo.exists) {
        message.textContent = `"${branch}" exists on ${remoteInfo.remote}. Delete locally only, or also delete the remote branch?`;
        bothBtn.style.display = "";
    } else {
        message.textContent = `Delete branch "${branch}"? This cannot be undone.`;
        bothBtn.style.display = "none";
    }
    modal.style.display = "flex";
}

function closeDeleteBranchModal() {
    document.getElementById("delete-branch-modal").style.display = "none";
    _deleteBranchState = { branch: null, remote: null };
}

async function confirmDeleteBranch(includeRemote) {
    const { branch, remote } = _deleteBranchState;
    if (!branch || !repoPath) {
        closeDeleteBranchModal();
        return;
    }
    document.getElementById("delete-branch-modal").style.display = "none";

    let result = await window.via.deleteBranch(repoPath, branch, false);
    if (!result.ok && result.notMerged) {
        if (confirm(`Branch "${branch}" is not fully merged. Force delete?`)) {
            result = await window.via.deleteBranch(repoPath, branch, true);
        } else {
            _deleteBranchState = { branch: null, remote: null };
            return;
        }
    }

    if (!result.ok) {
        alert(`Failed to delete branch: ${result.error}`);
        _deleteBranchState = { branch: null, remote: null };
        return;
    }

    if (includeRemote && remote) {
        const remoteResult = await window.via.deleteRemoteBranch(repoPath, remote, branch);
        if (!remoteResult.ok) {
            alert(`Local branch deleted, but failed to delete remote: ${remoteResult.error}`);
        }
    }

    _deleteBranchState = { branch: null, remote: null };
}

async function selectBranch(branch) {
    const dropdown = document.getElementById("branch-dropdown");
    if (dropdown) dropdown.style.display = "none";
    branchDropdownOpen = false;

    // Check if this branch is already checked out in another worktree or the main repo
    const worktreeData = await window.via.listWorktrees(repoPath);
    const occupied = worktreeData.worktrees.find(wt => wt.branch === branch && wt.path !== repoPath);

    if (occupied) {
        // If it's the main (non-worktree) repo, look for it in saved repos
        // If it's a linked worktree, open it as a temporary worktree entry
        const data = await window.via.validateRepo(occupied.path);
        if (data.valid) {
            if (data.isWorktree && !worktreeRepos.some(r => r.path === data.path)) {
                worktreeRepos.push({ name: data.name, path: data.path, isWorktree: true });
                renderSavedRepos();
            }
            selectRepo(data.path);
        }
        return;
    }

    let result = await window.via.checkoutBranch(repoPath, branch);

    if (!result.ok && result.error && result.error.includes("overwritten")) {
        if (confirm(`Your local changes conflict with '${branch}'.\nDo you want to stash, switch, and apply them?`)) {
            result = await window.via.checkoutBranch(repoPath, branch, true);
        } else {
            return;
        }
    }

    if (result.ok) {
        document.getElementById("current-branch-label").textContent = branch;
        refreshBranchDiff();
        if (result.conflicts) {
            alert("Branch switched successfully, but there were merge conflicts applying your changes.\\nPlease resolve them in the diff panel.");
        }
    } else {
        alert(`Failed to checkout branch: ${result.error}`);
    }
}

// Close branch dropdown on outside click
document.addEventListener("click", (e) => {
    if (branchDropdownOpen && !e.target.closest("#branch-selector")) {
        document.getElementById("branch-dropdown").style.display = "none";
        branchDropdownOpen = false;
    }
});
