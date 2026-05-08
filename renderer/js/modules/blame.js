// ── Blame ───────────────────────────────────────────────────────────────────

let blameCurrentFile = null;

function relativeTimeFromUnix(seconds) {
    if (!seconds) return "";
    const diff = Date.now() / 1000 - seconds;
    if (diff < 60) return "just now";
    if (diff < 3600) return Math.floor(diff / 60) + "m ago";
    if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + "d ago";
    if (diff < 86400 * 365) return Math.floor(diff / (86400 * 30)) + "mo ago";
    return Math.floor(diff / (86400 * 365)) + "y ago";
}

const blameFileSearch = debounce(async (query) => {
    const dropdown = document.getElementById("blame-file-dropdown");
    if (!repoPath || !query) {
        dropdown.style.display = "none";
        return;
    }
    const data = await window.via.listFiles(repoPath, query);
    if (!data.files || !data.files.length) {
        dropdown.style.display = "none";
        return;
    }
    dropdown.innerHTML = data.files.map((f) => {
        const highlighted = highlightMatch(f, query);
        return `<div class="dropdown-item" onmousedown="loadBlame('${escapeHtml(f.replace(/'/g, "\\'"))}')">${highlighted}</div>`;
    }).join("");
    dropdown.style.display = "block";
}, 300);

(function () {
    const input = document.getElementById("blame-file-input");
    if (!input) return;
    input.addEventListener("input", (e) => blameFileSearch(e.target.value));
    input.addEventListener("focus", (e) => { if (e.target.value) blameFileSearch(e.target.value); });
    input.addEventListener("blur", () => {
        setTimeout(() => { document.getElementById("blame-file-dropdown").style.display = "none"; }, 150);
    });
})();

async function loadBlame(file) {
    blameCurrentFile = file;
    document.getElementById("blame-file-input").value = file;
    document.getElementById("blame-file-dropdown").style.display = "none";
    document.getElementById("blame-current-file").textContent = file;

    const list = document.getElementById("blame-list");
    list.innerHTML = '<div class="loading">Running git blame...</div>';

    const data = await window.via.gitBlame(repoPath, file);
    if (data.error) {
        list.innerHTML = `<p class="empty-state">${escapeHtml(data.error)}</p>`;
        return;
    }
    if (!data.lines || !data.lines.length) {
        list.innerHTML = '<p class="empty-state">File is empty or not tracked.</p>';
        return;
    }

    let prevHash = null;
    list.innerHTML = data.lines.map((ln) => {
        const isContinuation = ln.hash === prevHash;
        prevHash = ln.hash;
        const shortHash = ln.hash.slice(0, 8);
        const isUncommitted = /^0+$/.test(ln.hash);
        const summaryAttr = ln.summary ? ` title="${escapeHtml(ln.summary)}"` : "";
        const hashCell = isContinuation
            ? `<span class="blame-hash"></span>`
            : `<span class="blame-hash mono ${isUncommitted ? "blame-uncommitted" : "send-to-terminal"}" data-send-value="${escapeHtml(ln.hash)}"${summaryAttr}>${isUncommitted ? "(uncommitted)" : escapeHtml(shortHash)}</span>`;
        const authorCell = isContinuation ? "" : escapeHtml(ln.author || "");
        const dateCell = isContinuation ? "" : escapeHtml(relativeTimeFromUnix(ln.time));
        const onclick = isUncommitted ? "" : `onclick="if(!event.metaKey) viewBlameCommit('${escapeHtml(ln.hash)}')"`;
        return `
            <div class="blame-row${isContinuation ? " continuation" : ""}${isUncommitted ? " uncommitted" : ""}" ${onclick}>
                ${hashCell}
                <span class="blame-author">${authorCell}</span>
                <span class="blame-date">${dateCell}</span>
                <span class="blame-line-num">${ln.lineNum}</span>
                <code class="blame-code">${escapeHtml(ln.code)}</code>
            </div>
        `;
    }).join("");
}

async function viewBlameCommit(hash, summaryText) {
    return viewCommitInModal(hash, summaryText);
}

async function viewCommitInModal(hash, summaryText) {
    const modal = document.getElementById("blame-commit-modal");
    const title = document.getElementById("blame-commit-title");
    const summary = document.getElementById("blame-commit-summary");
    const content = document.getElementById("blame-commit-content");

    title.textContent = hash;
    title.dataset.sendValue = hash;
    summary.textContent = summaryText || "";
    content.innerHTML = '<div class="loading">Loading diff...</div>';
    modal.style.display = "flex";

    const data = await window.via.getDiff(repoPath, hash, []);
    if (data.error || !data.diff) {
        content.innerHTML = `<p class="empty-state">${escapeHtml(data.error || "No diff available")}</p>`;
        return;
    }

    content.innerHTML = "";
    const target = document.createElement("div");
    content.appendChild(target);
    const ui = new Diff2HtmlUI(target, data.diff, {
        drawFileList: true,
        matching: "lines",
        outputFormat: "line-by-line",
        highlight: true,
    });
    ui.draw();
    ui.highlightCode();
    setupCollapsibleDiffs(content);
}

function closeBlameCommit() {
    document.getElementById("blame-commit-modal").style.display = "none";
    document.getElementById("blame-commit-content").innerHTML = "";
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const modal = document.getElementById("blame-commit-modal");
        if (modal && modal.style.display !== "none") closeBlameCommit();
    }
});
