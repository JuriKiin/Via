// ── Stashes & Reflog ────────────────────────────────────────────────────────

let activeStashTab = "stashes";

function switchStashTab(tab) {
    activeStashTab = tab;
    document.getElementById("stashes-tab-stashes").classList.toggle("active", tab === "stashes");
    document.getElementById("stashes-tab-reflog").classList.toggle("active", tab === "reflog");
    closeStashDiff();
    loadStashesView();
}

async function loadStashesView() {
    const list = document.getElementById("stashes-list");
    list.innerHTML = '<div class="loading">Loading...</div>';

    if (activeStashTab === "stashes") {
        const data = await window.via.listStashes(repoPath);
        renderStashList(data.stashes || []);
    } else {
        const data = await window.via.listReflog(repoPath);
        renderReflogList(data.entries || []);
    }
}

function renderStashList(stashes) {
    const list = document.getElementById("stashes-list");
    if (!stashes.length) {
        list.innerHTML = '<div class="empty-state">No stashes. Use <code>git stash</code> to save your changes for later.</div>';
        return;
    }

    list.innerHTML = stashes.map((s, i) => `
        <div class="stash-row" data-index="${i}">
            <div class="stash-row-main">
                <span class="stash-ref send-to-terminal mono" data-send-value="${escapeHtml(s.ref)}" title="⌘+click to send to terminal">${escapeHtml(s.ref)}</span>
                <span class="stash-hash send-to-terminal mono" data-send-value="${escapeHtml(s.hash)}" title="⌘+click to send hash to terminal">${escapeHtml(s.hash)}</span>
                <span class="stash-message">${escapeHtml(s.message)}</span>
                <span class="stash-date">${escapeHtml(s.date)}</span>
            </div>
            <div class="stash-row-actions">
                <button class="toggle-btn small" onclick="viewStashDiff('${escapeHtml(s.ref)}')">View diff</button>
                <button class="toggle-btn small" onclick="sendToTerminal('git stash apply ${s.ref}')" title="Send command to terminal (won't auto-execute)">Apply ▶</button>
                <button class="toggle-btn small" onclick="sendToTerminal('git stash pop ${s.ref}')" title="Send command to terminal (won't auto-execute)">Pop ▶</button>
                <button class="toggle-btn small danger" onclick="sendToTerminal('git stash drop ${s.ref}')" title="Send command to terminal (won't auto-execute)">Drop ▶</button>
            </div>
        </div>
    `).join("");
}

function renderReflogList(entries) {
    const list = document.getElementById("stashes-list");
    if (!entries.length) {
        list.innerHTML = '<div class="empty-state">Reflog is empty.</div>';
        return;
    }

    list.innerHTML = entries.map((e) => `
        <div class="reflog-row">
            <div class="reflog-row-main">
                <span class="reflog-hash send-to-terminal mono" data-send-value="${escapeHtml(e.hash)}" title="⌘+click to send hash to terminal">${escapeHtml(e.hash)}</span>
                <span class="reflog-ref send-to-terminal mono" data-send-value="${escapeHtml(e.ref)}" title="⌘+click to send ref to terminal">${escapeHtml(e.ref)}</span>
                <span class="reflog-action">${escapeHtml(e.action)}</span>
                <span class="reflog-date">${escapeHtml(e.date)}</span>
            </div>
            <div class="reflog-row-actions">
                <button class="toggle-btn small" onclick="viewReflogDiff('${escapeHtml(e.hash)}')">View diff</button>
                <button class="toggle-btn small danger" onclick="sendToTerminal('git reset --hard ${e.hash}')" title="Send command to terminal (won't auto-execute)">Reset to here ▶</button>
            </div>
        </div>
    `).join("");
}

async function viewStashDiff(ref) {
    const viewer = document.getElementById("stash-diff-viewer");
    const title = document.getElementById("stash-diff-title");
    const content = document.getElementById("stash-diff-content");

    title.textContent = ref;
    content.innerHTML = '<div class="loading">Loading diff...</div>';
    viewer.style.display = "";

    const data = await window.via.stashDiff(repoPath, ref);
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

async function viewReflogDiff(hash) {
    const viewer = document.getElementById("stash-diff-viewer");
    const title = document.getElementById("stash-diff-title");
    const content = document.getElementById("stash-diff-content");

    title.textContent = hash;
    content.innerHTML = '<div class="loading">Loading diff...</div>';
    viewer.style.display = "";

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

function closeStashDiff() {
    document.getElementById("stash-diff-viewer").style.display = "none";
    document.getElementById("stash-diff-content").innerHTML = "";
}
