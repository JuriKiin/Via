// ── Send to terminal (⌘+click) ──────────────────────────────────────────────

function sendToTerminal(text) {
    const trimmed = (text || "").trim();
    if (!trimmed) return;
    const entry = getTerminal(activeTerminalId);
    if (!entry) return;
    // Ensure the terminal is visible so the user sees what they just inserted
    openTool("terminal");
    // Append a trailing space so the user can keep typing or hit Enter to run.
    window.via.terminalInput(entry.id, trimmed + " ");
}

// Track Cmd state so CSS can show the "send to terminal" affordance only when held.
document.addEventListener("keydown", (e) => {
    if (e.metaKey) document.body.classList.add("cmd-pressed");
});
document.addEventListener("keyup", (e) => {
    if (!e.metaKey) document.body.classList.remove("cmd-pressed");
});
window.addEventListener("blur", () => document.body.classList.remove("cmd-pressed"));

document.addEventListener("click", (e) => {
    if (!e.metaKey) return;
    const target = e.target.closest(".send-to-terminal");
    if (!target) return;
    e.preventDefault();
    e.stopPropagation();
    const text = target.dataset.sendValue || target.textContent;
    sendToTerminal(text);
}, true); // capture phase so we run before inline onclicks

// One-time tag: every <code> command in the cheat sheet is sendable.
function tagCheatSheetCommands() {
    document.querySelectorAll(".git-reference .git-cmd code").forEach((el) => {
        el.classList.add("send-to-terminal");
        el.title = "⌘+click to send to terminal";
    });
}
