// Renderer for the popped-out diff window. Receives diff state from the main
// renderer (forwarded by main.js) and renders it with the same Diff2HtmlUI
// pipeline used in-app.

let popupMode = "line-by-line";
let lastDiff = "";
let lastImageFiles = [];
let lastRepoPath = "";

// Apply theme from localStorage if available (we share storage with the main
// renderer when both load from file://, so the popup picks up the user's theme).
(function applySavedTheme() {
    try {
        const stored = localStorage.getItem("via_theme");
        if (!stored) return;
        const colors = stored.split(",").map((c) => c.trim());
        const KEYS = [
            "bg", "surface", "surface-alt", "text", "text-secondary",
            "border", "accent", "accent-hover", "success", "error", "warning",
        ];
        if (colors.length !== KEYS.length) return;
        const root = document.documentElement;
        colors.forEach((c, i) => root.style.setProperty(`--${KEYS[i]}`, c));
        root.style.setProperty("--chip-bg", colors[5]);
        root.style.setProperty("--hover-bg", colors[2]);
    } catch { /* ignore */ }
})();

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = String(str ?? "");
    return div.innerHTML;
}

window.via.onDiffPopupUpdate((data) => {
    document.getElementById("popup-title").textContent = data.repoName || "Diff";
    const branchEl = document.getElementById("popup-branch");
    if (data.branch) {
        branchEl.textContent = data.branch;
        branchEl.style.display = "";
    } else {
        branchEl.style.display = "none";
    }

    document.getElementById("popup-status").innerHTML = data.statusHtml || "";

    lastDiff = data.diff || "";
    lastImageFiles = Array.isArray(data.imageFiles) ? data.imageFiles : [];
    lastRepoPath = data.repoPath || "";
    renderPopupDiff();
});

function renderPopupDiff() {
    const content = document.getElementById("popup-content");
    if (!lastDiff && lastImageFiles.length === 0) {
        content.innerHTML = '<div class="popup-empty">No uncommitted changes</div>';
        return;
    }

    content.innerHTML = "";
    const target = document.createElement("div");
    content.appendChild(target);

    if (lastDiff) {
        const ui = new Diff2HtmlUI(target, lastDiff, {
            drawFileList: true,
            matching: "lines",
            outputFormat: popupMode,
            highlight: true,
        });
        ui.draw();
        ui.highlightCode();
    }

    // Inject image previews for binary changes (mirrors main renderer behaviour)
    if (lastImageFiles.length > 0 && lastRepoPath) {
        lastImageFiles.forEach((file) => {
            const imgPath = encodeURI(`${lastRepoPath}/${file}`);
            const imgHtml = `<div style="padding:16px;text-align:center;background:var(--bg-surface,var(--surface));"><img src="file://${imgPath}?t=${Date.now()}" style="max-width:100%;max-height:500px;border:1px solid var(--border);border-radius:4px;" /></div>`;
            const wrappers = Array.from(content.querySelectorAll(".d2h-file-wrapper"));
            const existing = wrappers.find((w) => {
                const h = w.querySelector(".d2h-file-name");
                return h && h.textContent.trim() === file;
            });
            if (existing) {
                const inner = existing.querySelector(".d2h-file-content") || existing.querySelector("tbody");
                if (inner) inner.outerHTML = imgHtml;
            } else {
                const wrapper = document.createElement("div");
                wrapper.className = "d2h-file-wrapper";
                wrapper.innerHTML = `
                    <div class="d2h-file-header">
                        <span class="d2h-file-name-wrapper"><span class="d2h-file-name">${escapeHtml(file)}</span></span>
                    </div>
                    ${imgHtml}`;
                content.appendChild(wrapper);
            }
        });
    }
}

function setPopupMode(mode) {
    popupMode = mode;
    document.getElementById("popup-mode-unified").classList.toggle("active", mode === "line-by-line");
    document.getElementById("popup-mode-split").classList.toggle("active", mode === "side-by-side");
    renderPopupDiff();
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") window.close();
});
