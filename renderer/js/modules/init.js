// ── Init ─────────────────────────────────────────────────────────────────────

function hideAppSplash() {
    const splash = document.getElementById("app-splash");
    if (!splash || splash.dataset.hiding === "1") return;
    splash.dataset.hiding = "1";
    splash.style.transition = "opacity 0.2s ease";
    splash.style.opacity = "0";
    splash.style.pointerEvents = "none"; // immediately stop blocking clicks
    setTimeout(() => splash.remove(), 220);
}

// Render initial sidebar UI before the splash hides
renderSavedRepos();
tagCheatSheetCommands();
initSlotPicker();
updateDragBarOffset();

(function () {
    // Light, sync-only setup so the splash gets a clean first paint with the
    // animation already running before any heavy work hits the main thread.
    loadSavedTheme();

    // Defer heavy init (xterm Terminal construction, PTY spawn, repo validate)
    // to after the splash has painted. requestAnimationFrame ensures the
    // splash animation has at least one rendered frame before we block the
    // main thread, so the progress bar visibly moves rather than appearing
    // stuck.
    requestAnimationFrame(() => requestAnimationFrame(() => {
        const repos = getSavedRepos();
        if (repos.length > 0) {
            selectRepo(repos[0].path);
        } else {
            startTerminal();
        }
    }));

    // Hide the splash on the most user-meaningful "ready" signal. Whichever
    // of these fires first wins; hideAppSplash is idempotent.
    //
    //  1. First terminal output — PTY shell is alive and the user can type
    //  2. window 'load' — all subresources finished loading
    //  3. Hard 1.5s fallback in case neither fires (e.g. no repo, no terminal)

    if (window.via && window.via.onTerminalOutput) {
        let firedFirstOutput = false;
        window.via.onTerminalOutput(() => {
            if (firedFirstOutput) return;
            firedFirstOutput = true;
            hideAppSplash();
        });
    }

    if (document.readyState === "complete") {
        requestAnimationFrame(hideAppSplash);
    } else {
        window.addEventListener("load", () => {
            requestAnimationFrame(hideAppSplash);
        }, { once: true });
    }

    setTimeout(hideAppSplash, 1500);
})();
