// ── History ─────────────────────────────────────────────────────────────────

const HISTORY_PAGE_SIZE = 50;
let historyAllBranches = false;
let historySkip = 0;
let historyHasMore = false;
let historyFilters = { files: [], after: "", before: "" };

function activeHistoryFilterCount() {
    let n = 0;
    if (historyFilters.files.length) n += 1;
    if (historyFilters.after || historyFilters.before) n += 1;
    return n;
}

function updateHistoryFilterBadge() {
    const count = activeHistoryFilterCount();
    const badge = document.getElementById("history-filters-count");
    const clear = document.getElementById("history-filters-clear");
    if (count > 0) {
        badge.textContent = count;
        badge.style.display = "";
        clear.style.display = "";
    } else {
        badge.style.display = "none";
        clear.style.display = "none";
    }
}

async function loadHistory(reset) {
    if (reset) {
        historySkip = 0;
        document.getElementById("history-list").innerHTML = '<div class="loading">Loading...</div>';
    }

    const branchEl = document.getElementById("current-branch-label");
    document.getElementById("history-current-branch").textContent =
        historyAllBranches ? "(all branches)" : (branchEl ? branchEl.textContent : "");

    const data = await window.via.listHistory(repoPath, {
        skip: historySkip,
        limit: HISTORY_PAGE_SIZE,
        allBranches: historyAllBranches,
        files: historyFilters.files,
        after: historyFilters.after,
        before: historyFilters.before,
    });

    historyHasMore = !!data.hasMore;
    historySkip += (data.commits || []).length;

    const html = (data.commits || []).map(renderHistoryRow).join("");
    const list = document.getElementById("history-list");
    if (reset) {
        list.innerHTML = html || '<p class="empty-state">No commits match the current filters.</p>';
    } else {
        list.insertAdjacentHTML("beforeend", html);
    }

    // Show a small results summary when filters are active
    const summaryEl = document.getElementById("history-results-summary");
    if (activeHistoryFilterCount() > 0 && reset) {
        const shown = (data.commits || []).length;
        const more = data.hasMore ? "+" : "";
        summaryEl.textContent = `Showing ${shown}${more} commit${shown === 1 ? "" : "s"} matching filters.`;
        summaryEl.style.display = "";
    } else if (!activeHistoryFilterCount()) {
        summaryEl.style.display = "none";
    }

    document.getElementById("history-load-more-wrap").style.display = historyHasMore ? "" : "none";
    updateHistoryFilterBadge();
}

function renderHistoryRow(c) {
    const escapedHash = escapeHtml(c.hash);
    const refsHtml = (c.refs || []).map((ref) => {
        const isCurrent = /^HEAD\s*->/i.test(ref);
        const isTag = /^tag:/i.test(ref);
        const cleanRef = ref.replace(/^tag:\s*/i, "").replace(/^HEAD\s*->\s*/i, "");
        const cls = isCurrent ? "history-ref current" : isTag ? "history-ref tag" : "history-ref";
        const label = isCurrent ? `HEAD → ${cleanRef}` : isTag ? `tag: ${cleanRef}` : cleanRef;
        return `<span class="${cls}">${escapeHtml(label)}</span>`;
    }).join("");

    return `
        <div class="history-row" onclick="if(!event.target.closest('a') && !event.metaKey) viewCommitInModal('${escapedHash}', ${JSON.stringify(c.message)})">
            <span class="commit-hash send-to-terminal mono" data-send-value="${escapedHash}" title="⌘+click to send full hash">${escapeHtml(c.shortHash)}</span>
            <span class="history-message">${linkifyCommitMessage(c.message, githubBaseUrl)}</span>
            ${refsHtml ? `<span class="history-refs">${refsHtml}</span>` : ""}
            <span class="history-author">${escapeHtml(c.author)}</span>
            <span class="history-date">${escapeHtml(c.date)}</span>
        </div>
    `;
}

function loadMoreHistory() {
    loadHistory(false);
}

function switchHistoryScope(allBranches) {
    historyAllBranches = !!allBranches;
    document.getElementById("history-scope-current").classList.toggle("active", !allBranches);
    document.getElementById("history-scope-all").classList.toggle("active", !!allBranches);
    loadHistory(true);
}

// ── History filters ────────────────────────────────────────────────────────

function toggleHistoryFilters() {
    const body = document.getElementById("history-filters-body");
    const chevron = document.querySelector(".history-filters-chevron");
    const expanded = body.style.display !== "none";
    body.style.display = expanded ? "none" : "";
    if (chevron) chevron.textContent = expanded ? "▶" : "▼";
}

const debouncedHistoryReload = debounce(() => loadHistory(true), 350);

const historyFileSearch = debounce(async (query) => {
    const dropdown = document.getElementById("history-file-dropdown");
    if (!repoPath || !query) {
        dropdown.style.display = "none";
        return;
    }
    const data = await window.via.listFiles(repoPath, query);
    const filtered = (data.files || []).filter((f) => !historyFilters.files.includes(f));
    if (!filtered.length) {
        dropdown.style.display = "none";
        return;
    }
    dropdown.innerHTML = filtered.map((f) => {
        const highlighted = highlightMatch(f, query);
        return `<div class="dropdown-item" onmousedown="historyAddFile('${escapeHtml(f.replace(/'/g, "\\'"))}')">${highlighted}</div>`;
    }).join("");
    dropdown.style.display = "block";
}, 250);

(function () {
    const input = document.getElementById("history-file-input");
    if (!input) return;
    input.addEventListener("input", (e) => historyFileSearch(e.target.value));
    input.addEventListener("focus", (e) => { if (e.target.value) historyFileSearch(e.target.value); });
    input.addEventListener("blur", () => {
        setTimeout(() => { document.getElementById("history-file-dropdown").style.display = "none"; }, 150);
    });

    const start = document.getElementById("history-start-date");
    const end = document.getElementById("history-end-date");
    if (start) start.addEventListener("input", () => {
        historyFilters.after = start.value;
        clearHistoryQuickFilterActive();
        debouncedHistoryReload();
    });
    if (end) end.addEventListener("input", () => {
        historyFilters.before = end.value;
        clearHistoryQuickFilterActive();
        debouncedHistoryReload();
    });
})();

function historyAddFile(filename) {
    if (historyFilters.files.includes(filename)) return;
    historyFilters.files.push(filename);
    document.getElementById("history-file-input").value = "";
    document.getElementById("history-file-dropdown").style.display = "none";
    renderHistoryChips();
    loadHistory(true);
}

function historyRemoveFile(filename) {
    historyFilters.files = historyFilters.files.filter((f) => f !== filename);
    renderHistoryChips();
    loadHistory(true);
}

function renderHistoryChips() {
    const container = document.getElementById("history-file-chips");
    container.innerHTML = historyFilters.files
        .map((f) => `<span class="chip">${escapeHtml(f)} <button onclick="historyRemoveFile('${escapeHtml(f.replace(/'/g, "\\'"))}')">&times;</button></span>`)
        .join("");
}

function applyHistoryQuickFilter(days, btn) {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    const startISO = formatISODate(start);
    const endISO = formatISODate(end);

    document.getElementById("history-start-date").value = startISO;
    document.getElementById("history-end-date").value = endISO;
    historyFilters.after = startISO;
    historyFilters.before = endISO;

    clearHistoryQuickFilterActive();
    if (btn) btn.classList.add("active");
    loadHistory(true);
}

function clearHistoryQuickFilterActive() {
    document.querySelectorAll(".history-quick-filter").forEach((b) => b.classList.remove("active"));
}

function clearHistoryFilters() {
    historyFilters = { files: [], after: "", before: "" };
    document.getElementById("history-file-input").value = "";
    document.getElementById("history-start-date").value = "";
    document.getElementById("history-end-date").value = "";
    clearHistoryQuickFilterActive();
    renderHistoryChips();
    loadHistory(true);
}
