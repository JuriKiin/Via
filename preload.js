const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("via", {
  // File dialog
  pickDirectory: () => ipcRenderer.invoke("pick-directory"),

  // Native
  openInFinder: (path) => ipcRenderer.send("open-in-finder", path),
  openExternal: (url) => ipcRenderer.send("open-external", url),

  // Changelog
  getChangelog: () => ipcRenderer.invoke("get-changelog"),

  // Git operations
  validateRepo: (path) => ipcRenderer.invoke("validate-repo", path),
  listFiles: (repoPath, query) => ipcRenderer.invoke("list-files", repoPath, query),
  searchCommits: (repoPath, files, startDate, endDate) =>
    ipcRenderer.invoke("search-commits", repoPath, files, startDate, endDate),
  getDiff: (repoPath, hash, files) => ipcRenderer.invoke("get-diff", repoPath, hash, files),
  getRemoteUrl: (repoPath) => ipcRenderer.invoke("get-remote-url", repoPath),
  branchDiff: (repoPath) => ipcRenderer.invoke("branch-diff", repoPath),
  branchTracking: (repoPath) => ipcRenderer.invoke("branch-tracking", repoPath),
  fetchRemote: (repoPath) => ipcRenderer.invoke("fetch-remote", repoPath),
  listBranches: (repoPath) => ipcRenderer.invoke("list-branches", repoPath),
  listWorktrees: (repoPath) => ipcRenderer.invoke("list-worktrees", repoPath),
  checkoutBranch: (repoPath, branch, forceBringChanges) => ipcRenderer.invoke("checkout-branch", repoPath, branch, forceBringChanges),
  branchOnRemote: (repoPath, branch) => ipcRenderer.invoke("branch-on-remote", repoPath, branch),
  deleteBranch: (repoPath, branch, force) => ipcRenderer.invoke("delete-branch", repoPath, branch, force),
  deleteRemoteBranch: (repoPath, remote, branch) => ipcRenderer.invoke("delete-remote-branch", repoPath, remote, branch),
  discardFile: (repoPath, file, statusCode) => ipcRenderer.invoke("discard-file", repoPath, file, statusCode),
  discardAll: (repoPath) => ipcRenderer.invoke("discard-all", repoPath),
  gitBlame: (repoPath, file) => ipcRenderer.invoke("git-blame", repoPath, file),
  listHistory: (repoPath, opts) => ipcRenderer.invoke("list-history", repoPath, opts),
  listStashes: (repoPath) => ipcRenderer.invoke("list-stashes", repoPath),
  stashDiff: (repoPath, ref) => ipcRenderer.invoke("stash-diff", repoPath, ref),
  listReflog: (repoPath) => ipcRenderer.invoke("list-reflog", repoPath),

  // Terminal
  terminalStart: (id, cwd) => ipcRenderer.send("terminal-start", id, cwd),
  terminalInput: (id, data) => ipcRenderer.send("terminal-input", id, data),
  terminalResize: (id, cols, rows) => ipcRenderer.send("terminal-resize", id, cols, rows),
  terminalKill: (id) => ipcRenderer.send("terminal-kill", id),
  onTerminalOutput: (cb) => ipcRenderer.on("terminal-output", (_e, id, data) => cb(id, data)),
  onTerminalExit: (cb) => ipcRenderer.on("terminal-exit", (_e, id) => cb(id)),

  // Shortcuts from main process menu
  onShortcut: (cb) => ipcRenderer.on("shortcut", (_e, action) => cb(action)),

  // Auto-update
  onUpdateStatus: (cb) => ipcRenderer.on("update-status", (_e, status) => cb(status)),

  // Diff pop-out window
  openDiffPopup: (data) => ipcRenderer.invoke("open-diff-popup", data),
  diffPopupUpdate: (data) => ipcRenderer.send("diff-popup-update", data),
  diffPopupClose: () => ipcRenderer.send("diff-popup-close"),
  onDiffPopupUpdate: (cb) => ipcRenderer.on("diff-popup-update", (_e, data) => cb(data)),
  onDiffPopupClosed: (cb) => ipcRenderer.on("diff-popup-closed", () => cb()),
});
