// ── Helpers ──────────────────────────────────────────────────────────────────

function debounce(fn, ms) {
    let timer;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), ms);
    };
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

function formatDate(isoDate) {
    const d = new Date(isoDate);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function highlightMatch(text, query) {
    const idx = text.toLowerCase().indexOf(query.toLowerCase());
    if (idx === -1) return escapeHtml(text);
    const before = escapeHtml(text.slice(0, idx));
    const match = escapeHtml(text.slice(idx, idx + query.length));
    const after = escapeHtml(text.slice(idx + query.length));
    return `${before}<strong>${match}</strong>${after}`;
}

// Turn `#123` and `owner/repo#456` references in commit messages into GitHub links.
// `githubBase` is the repo's GitHub URL (e.g. https://github.com/owner/repo) or null.
function linkifyCommitMessage(text, githubBase) {
    let html = escapeHtml(text);

    // Cross-repo: owner/repo#123  → linked even without a same-repo base
    html = html.replace(/\b([\w.-]+\/[\w.-]+)#(\d+)\b/g, (match, repo, num) => {
        const url = `https://github.com/${repo}/issues/${num}`;
        return `<a href="#" class="commit-ref-link" data-external-url="${url}">${match}</a>`;
    });

    // Same-repo: #123 (only when we know the repo)
    if (githubBase) {
        html = html.replace(/(^|[\s(\[{])#(\d+)\b/g, (_match, prefix, num) => {
            const url = `${githubBase}/issues/${num}`;
            return `${prefix}<a href="#" class="commit-ref-link" data-external-url="${url}">#${num}</a>`;
        });
    }

    return html;
}
