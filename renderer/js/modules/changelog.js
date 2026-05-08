// ── Changelog ───────────────────────────────────────────────────────────────

let _changelogLoaded = false;

async function loadChangelog() {
    const container = document.getElementById("changelog-content");
    const versionEl = document.getElementById("changelog-current-version");

    if (!_changelogLoaded) {
        container.innerHTML = '<div class="loading">Loading changelog...</div>';
    }

    const res = await window.via.getChangelog();

    if (versionEl && res.version) versionEl.textContent = `v${res.version}`;

    if (!res.ok) {
        container.innerHTML = `<p class="empty-state">Couldn't load CHANGELOG.md: ${escapeHtml(res.error || "unknown error")}</p>`;
        return;
    }

    container.innerHTML = renderChangelogMarkdown(res.text, res.version);
    _changelogLoaded = true;
}

function renderChangelogMarkdown(text, currentVersion) {
    const lines = text.split("\n");
    const sections = [];
    let intro = [];
    let currentVer = null;
    let currentSub = null;

    for (const raw of lines) {
        const line = raw.trimEnd();

        if (line.startsWith("# ")) continue; // skip top-level title

        const versionMatch = line.match(/^##\s+\[?([^\]\s]+)\]?\s*(?:-\s*(.+))?/);
        if (versionMatch) {
            currentVer = {
                version: versionMatch[1],
                date: (versionMatch[2] || "").trim(),
                subsections: [],
                looseItems: [],
            };
            sections.push(currentVer);
            currentSub = null;
            continue;
        }

        const subMatch = line.match(/^###\s+(.+)/);
        if (subMatch && currentVer) {
            currentSub = { title: subMatch[1], items: [] };
            currentVer.subsections.push(currentSub);
            continue;
        }

        const bulletMatch = line.match(/^[-*]\s+(.+)/);
        if (bulletMatch) {
            if (currentSub) currentSub.items.push(bulletMatch[1]);
            else if (currentVer) currentVer.looseItems.push(bulletMatch[1]);
            continue;
        }

        if (line && !currentVer) intro.push(line);
        else if (line && currentVer && !currentSub) currentVer.looseItems.push(line);
    }

    if (sections.length === 0) {
        return '<p class="empty-state">No changelog entries yet.</p>';
    }

    const introHtml = intro.length
        ? `<p class="changelog-intro">${intro.map(renderInlineMd).join(" ")}</p>`
        : "";

    const sectionsHtml = sections.map((s) => {
        const isCurrent = currentVersion && s.version === currentVersion;
        const versionBadge = `<span class="changelog-version-badge${isCurrent ? " current" : ""}">v${escapeHtml(s.version)}</span>`;
        const dateHtml = s.date ? `<span class="changelog-version-date">${escapeHtml(s.date)}</span>` : "";
        const currentTag = isCurrent ? `<span class="changelog-current-tag">current</span>` : "";

        const subsHtml = s.subsections.map((sub) => `
            <div class="changelog-section">
                <h4 class="changelog-section-title">${escapeHtml(sub.title)}</h4>
                <ul class="changelog-list">
                    ${sub.items.map((item) => `<li>${renderInlineMd(item)}</li>`).join("")}
                </ul>
            </div>
        `).join("");

        const looseHtml = s.looseItems.length
            ? `<ul class="changelog-list">${s.looseItems.map((item) => `<li>${renderInlineMd(item)}</li>`).join("")}</ul>`
            : "";

        return `
            <div class="tool-card changelog-version">
                <div class="changelog-version-header">
                    ${versionBadge}
                    ${dateHtml}
                    ${currentTag}
                </div>
                ${subsHtml}
                ${looseHtml}
            </div>
        `;
    }).join("");

    return introHtml + sectionsHtml;
}

function renderInlineMd(text) {
    let html = escapeHtml(text);
    // links: [label](url)
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
        const safeUrl = url.replace(/"/g, "&quot;");
        return `<a href="#" data-external-url="${safeUrl}">${label}</a>`;
    });
    // inline code
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    // bold
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    return html;
}

document.addEventListener("click", (e) => {
    const link = e.target.closest("a[data-external-url]");
    if (!link) return;
    e.preventDefault();
    const url = link.getAttribute("data-external-url");
    if (url) window.via.openExternal(url);
});

function openChangelogOnGithub() {
    window.via.openExternal("https://github.com/JuriKiin/Via/blob/main/CHANGELOG.md");
}

function openReleasesOnGithub() {
    window.via.openExternal("https://github.com/JuriKiin/Via/releases");
}
