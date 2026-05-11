const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("path");
const os = require("os");
const { spawn, execFile } = require("child_process");
const pty = require("node-pty");

// ── State ────────────────────────────────────────────────────────────────────

let mainWindow = null;
let diffPopupWindow = null;
const ptyProcesses = new Map(); // id -> ptyProcess

// File cache: { repoPath: { timestamp, files } }
const fileCache = {};
const CACHE_TTL = 60000; // 60s in ms

// ── Auto-updater ────────────────────────────────────────────────────────────

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

function setupAutoUpdater() {
  autoUpdater.on("update-available", (info) => {
    dialog
      .showMessageBox(mainWindow, {
        type: "info",
        title: "Update Available",
        message: `A new version (${info.version}) is available. Download it now?`,
        buttons: ["Download", "Later"],
        defaultId: 0,
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.downloadUpdate();
          mainWindow?.webContents.send("update-status", "downloading");
        }
      });
  });

  autoUpdater.on("update-not-available", () => {
    if (manualUpdateCheck) {
      dialog.showMessageBox(mainWindow, {
        type: "info",
        title: "No Updates",
        message: "You are running the latest version of Via.",
      });
      manualUpdateCheck = false;
    }
  });

  autoUpdater.on("update-downloaded", () => {
    mainWindow?.webContents.send("update-status", "ready");
    dialog
      .showMessageBox(mainWindow, {
        type: "info",
        title: "Update Ready",
        message: "Update downloaded. Via will restart to apply the update.",
        buttons: ["Restart Now", "Later"],
        defaultId: 0,
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.quitAndInstall();
        }
      });
  });

  autoUpdater.on("error", (err) => {
    mainWindow?.webContents.send("update-status", "error");
    if (manualUpdateCheck) {
      dialog.showMessageBox(mainWindow, {
        type: "error",
        title: "Update Error",
        message: `Failed to check for updates: ${err.message}`,
      });
      manualUpdateCheck = false;
    }
  });
}

let manualUpdateCheck = false;

function checkForUpdates(manual = false) {
  manualUpdateCheck = manual;

  if (!app.isPackaged) {
    if (manual) {
      dialog.showMessageBox(mainWindow, {
        type: "info",
        title: "Development Mode",
        message: "Auto-updates are only available in the packaged app. Build Via with 'npm run build' to enable updates.",
      });
    }
    return;
  }

  autoUpdater.checkForUpdates();
}

// ── Window ───────────────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 480,
    minHeight: 400,
    title: "Via",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: "#1a1a2e",
    icon: path.join(__dirname, "build", "icon.icns"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile("renderer/index.html");

  // Show pinwheel while Ctrl is held, hide on release
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "Control" && !input.meta && !input.alt && !input.shift) {
      mainWindow.webContents.send("shortcut", "open-pinwheel");
    } else if (input.type === "keyUp" && input.key === "Control") {
      mainWindow.webContents.send("shortcut", "close-pinwheel");
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    killAllPty();
  });
}

function buildAppMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac ? [{
      label: "Via",
      submenu: [
        { role: "about" },
        {
          label: "Check for Updates...",
          click: () => checkForUpdates(true),
        },
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    }] : []),
    {
      label: "File",
      submenu: [
        {
          label: "Open Repository...",
          accelerator: "CmdOrCtrl+P",
          click: () => mainWindow?.webContents.send("shortcut", "open-repo"),
        },
        {
          label: "New Terminal Tab",
          accelerator: "CmdOrCtrl+N",
          click: () => mainWindow?.webContents.send("shortcut", "new-terminal"),
        },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        {
          label: "Toggle Sidebar",
          accelerator: "CmdOrCtrl+M",
          click: () => mainWindow?.webContents.send("shortcut", "toggle-sidebar"),
        },
        { type: "separator" },
        {
          label: "Terminal",
          accelerator: "CmdOrCtrl+T",
          click: () => mainWindow?.webContents.send("shortcut", "open-terminal"),
        },
        {
          label: "History (Search & Browse)",
          accelerator: "CmdOrCtrl+F",
          click: () => mainWindow?.webContents.send("shortcut", "open-search"),
        },
        {
          label: "Snippet Wheel",
          accelerator: undefined,
          click: () => mainWindow?.webContents.send("shortcut", "open-pinwheel"),
        },
        { type: "separator" },
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        ...(isMac ? [{ type: "separator" }, { role: "front" }] : [{ role: "close" }]),
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  app.setName("Via");

  // Set dock icon explicitly for dev mode
  if (process.platform === "darwin" && app.dock) {
    const iconPath = path.join(__dirname, "build", "icon.png");
    try {
      const { nativeImage } = require("electron");
      const icon = nativeImage.createFromPath(iconPath);
      if (!icon.isEmpty()) {
        app.dock.setIcon(icon);
      }
    } catch (e) {
      console.error("Failed to set dock icon:", e);
    }
  }

  buildAppMenu();
  createWindow();
  setupAutoUpdater();

  // Check for updates silently on launch (after a short delay)
  setTimeout(() => checkForUpdates(false), 5000);
});

app.on("window-all-closed", () => {
  killAllPty();
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ── Git helpers ──────────────────────────────────────────────────────────────

function runGit(repoPath, args, opts = {}) {
  return new Promise((resolve) => {
    const env = {
      ...process.env,
      PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || "/usr/bin:/bin"}`,
      ...(opts.env || {}),
    };
    const timeout = opts.timeout || 30000;
    execFile("git", ["-C", repoPath, ...args], { timeout, maxBuffer: 5 * 1024 * 1024, env }, (err, stdout, stderr) => {
      if (err) {
        resolve({ returncode: err.code || 1, stdout: stdout || "", stderr: stderr || err.message });
      } else {
        resolve({ returncode: 0, stdout, stderr });
      }
    });
  });
}

function isGitRepo(dirPath) {
  return new Promise((resolve) => {
    const resolved = path.resolve(dirPath);
    const env = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || "/usr/bin:/bin"}` };
    execFile("git", ["-C", resolved, "rev-parse", "--git-dir"], { timeout: 5000, env }, (err, stdout) => {
      if (err) {
        resolve({ valid: false, path: resolved });
        return;
      }
      const gitDir = stdout.trim();
      // A linked worktree returns an absolute path ending in .git/worktrees/<name>
      // A regular repo returns the relative ".git"
      const isWorktree = path.isAbsolute(gitDir) && gitDir.includes(`${path.sep}worktrees${path.sep}`);
      resolve({ valid: true, path: resolved, isWorktree });
    });
  });
}

function parseGithubUrl(remoteUrl) {
  const trimmed = remoteUrl.trim();
  let match = trimmed.match(/^git@github\.com:(.+?)(?:\.git)?$/);
  if (match) return `https://github.com/${match[1]}`;
  match = trimmed.match(/^https?:\/\/github\.com\/(.+?)(?:\.git)?$/);
  if (match) return `https://github.com/${match[1]}`;
  return null;
}

// ── IPC: File dialog ─────────────────────────────────────────────────────────

ipcMain.handle("pick-directory", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory"],
    message: "Select a git repository",
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// ── IPC: Git operations ──────────────────────────────────────────────────────

ipcMain.handle("validate-repo", async (_e, dirPath) => {
  const { valid, path: resolved, isWorktree } = await isGitRepo(dirPath);
  if (valid) {
    return { valid: true, name: path.basename(resolved), path: resolved, isWorktree: !!isWorktree };
  }
  return { valid: false, error: "Not a git repository" };
});

ipcMain.handle("list-files", async (_e, repoPath, query) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { files: [], error: "Invalid repository" };

  const now = Date.now();
  const cached = fileCache[resolved];
  let allFiles;

  if (cached && now - cached.timestamp < CACHE_TTL) {
    allFiles = cached.files;
  } else {
    const result = await runGit(resolved, ["ls-files"]);
    if (result.returncode !== 0) return { files: [], error: "Failed to list files" };
    allFiles = result.stdout.trim().split("\n").filter(Boolean);
    fileCache[resolved] = { timestamp: now, files: allFiles };
  }

  if (!query) return { files: allFiles.slice(0, 50) };

  const q = query.toLowerCase();
  const matches = [];
  for (const f of allFiles) {
    if (f.toLowerCase().includes(q)) {
      matches.push(f);
      if (matches.length >= 50) break;
    }
  }
  return { files: matches };
});

ipcMain.handle("search-commits", async (_e, repoPath, files, startDate, endDate) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { commits: [], error: "Invalid repository" };
  if (!files.length) return { commits: [], error: "No files specified" };

  const args = [
    "log",
    `--after=${startDate}`,
    `--before=${endDate}`,
    "--format=%H|%an|%aI|%s",
    "-n", "200",
    "--",
    ...files,
  ];

  const result = await runGit(resolved, args);
  if (result.returncode !== 0) return { commits: [], error: "Git log failed" };

  const commits = [];
  for (const line of result.stdout.trim().split("\n")) {
    if (!line) continue;
    const parts = line.split("|", 4);
    if (parts.length === 4) {
      commits.push({ hash: parts[0], author: parts[1], date: parts[2], message: parts[3] });
    }
  }

  return { commits, truncated: commits.length >= 200 };
});

ipcMain.handle("get-diff", async (_e, repoPath, commitHash, files) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { diff: "", error: "Invalid repository" };
  if (!commitHash) return { diff: "", error: "No commit hash" };

  let result = await runGit(resolved, ["diff", `${commitHash}^..${commitHash}`, "--", ...files]);
  if (result.returncode !== 0) {
    result = await runGit(resolved, ["diff-tree", "--root", "-p", commitHash, "--", ...files]);
  }
  if (result.returncode !== 0) return { diff: "", error: "Failed to get diff" };

  let diff = result.stdout;
  const maxSize = 500 * 1024;
  if (diff.length > maxSize) {
    diff = diff.slice(0, maxSize) + "\n\n... diff truncated (exceeded 500KB) ...";
  }
  return { diff };
});

ipcMain.handle("get-remote-url", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { url: null };

  const result = await runGit(resolved, ["remote", "get-url", "origin"]);
  if (result.returncode !== 0) return { url: null };

  return { url: parseGithubUrl(result.stdout) };
});

ipcMain.handle("branch-diff", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { diff: "", branch: "", status: "", untracked: [] };

  const [branchResult, stagedResult, unstagedResult, statusResult] = await Promise.all([
    runGit(resolved, ["branch", "--show-current"]),
    runGit(resolved, ["diff", "--cached"]),
    runGit(resolved, ["diff"]),
    runGit(resolved, ["status", "--short", "-uall"]),
  ]);

  const branch = branchResult.returncode === 0 ? branchResult.stdout.trim() : "";

  let diff = "";
  if (stagedResult.returncode === 0 && stagedResult.stdout.trim()) diff += stagedResult.stdout;
  if (unstagedResult.returncode === 0 && unstagedResult.stdout.trim()) {
    if (diff) diff += "\n";
    diff += unstagedResult.stdout;
  }

  const status = statusResult.returncode === 0 ? statusResult.stdout.trimEnd() : "";

  // Generate diffs for untracked files (git diff doesn't include them)
  if (status) {
    const untrackedFiles = status
      .split("\n")
      .filter((line) => line.startsWith("??"))
      .map((line) => line.substring(3).trim());

    if (untrackedFiles.length > 0) {
      const untrackedDiffs = await Promise.all(
        untrackedFiles.map((file) =>
          runGit(resolved, ["diff", "--no-index", "--", "/dev/null", file])
        )
      );
      for (const result of untrackedDiffs) {
        // git diff --no-index exits with 1 when files differ, which is expected
        if (result.stdout && result.stdout.trim()) {
          if (diff) diff += "\n";
          diff += result.stdout;
        }
      }
    }
  }

  const maxSize = 500 * 1024;
  if (diff.length > maxSize) {
    diff = diff.slice(0, maxSize) + "\n\n... diff truncated (exceeded 500KB) ...";
  }

  return { diff, branch, status };
});

ipcMain.handle("list-branches", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { branches: [], current: "" };

  const [branchResult, currentResult] = await Promise.all([
    runGit(resolved, ["branch", "--format=%(refname:short)"]),
    runGit(resolved, ["branch", "--show-current"]),
  ]);

  const current = currentResult.returncode === 0 ? currentResult.stdout.trim() : "";
  const branches = branchResult.returncode === 0
    ? branchResult.stdout.trim().split("\n").filter(Boolean)
    : [];

  return { branches, current };
});

async function getDefaultRemoteRef(repoPath) {
  // Prefer origin/HEAD if it's set
  const headRef = await runGit(repoPath, ["symbolic-ref", "refs/remotes/origin/HEAD"]);
  if (headRef.returncode === 0 && headRef.stdout.trim()) {
    return headRef.stdout.trim().replace(/^refs\/remotes\//, "");
  }
  // Fallbacks
  for (const candidate of ["origin/main", "origin/master"]) {
    const exists = await runGit(repoPath, ["rev-parse", "--verify", candidate]);
    if (exists.returncode === 0) return candidate;
  }
  return null;
}

ipcMain.handle("branch-tracking", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { tracking: false };

  const branchResult = await runGit(resolved, ["rev-parse", "--abbrev-ref", "HEAD"]);
  if (branchResult.returncode !== 0) return { tracking: false };
  const branch = branchResult.stdout.trim();
  if (!branch || branch === "HEAD") return { tracking: false, branch };

  // Did the user configure an upstream for this branch (even if it's now gone on the remote)?
  const remoteCfg = await runGit(resolved, ["config", `branch.${branch}.remote`]);
  const mergeCfg = await runGit(resolved, ["config", `branch.${branch}.merge`]);
  const hasUpstreamConfig =
    remoteCfg.returncode === 0 && remoteCfg.stdout.trim() &&
    mergeCfg.returncode === 0 && mergeCfg.stdout.trim();

  const upstreamResult = await runGit(resolved, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  if (upstreamResult.returncode !== 0) {
    // No resolvable upstream — compute ahead count vs the default remote branch as a fallback.
    const fallback = await getDefaultRemoteRef(resolved);
    let ahead = 0;
    if (fallback) {
      const cnt = await runGit(resolved, ["rev-list", "--count", `${fallback}..HEAD`]);
      if (cnt.returncode === 0) ahead = parseInt(cnt.stdout.trim(), 10) || 0;
    }
    return {
      tracking: false,
      branch,
      upstreamGone: !!hasUpstreamConfig,
      ahead,
      fallback,
    };
  }
  const upstream = upstreamResult.stdout.trim();

  const counts = await runGit(resolved, ["rev-list", "--left-right", "--count", "HEAD...@{upstream}"]);
  if (counts.returncode !== 0) return { tracking: false, branch, upstream };

  const parts = counts.stdout.trim().split(/\s+/);
  const ahead = parseInt(parts[0], 10) || 0;
  const behind = parseInt(parts[1], 10) || 0;
  return { tracking: true, branch, upstream, ahead, behind };
});

ipcMain.handle("fetch-remote", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { ok: false, error: "Invalid repository" };

  // Disable interactive auth prompts so a missing credential fails fast instead of hanging.
  const result = await runGit(resolved, ["fetch", "--prune"], {
    env: { GIT_TERMINAL_PROMPT: "0" },
    timeout: 20000,
  });
  if (result.returncode !== 0) return { ok: false, error: (result.stderr || "").trim() };
  return { ok: true };
});

ipcMain.handle("list-worktrees", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { worktrees: [] };

  const result = await runGit(resolved, ["worktree", "list", "--porcelain"]);
  if (result.returncode !== 0) return { worktrees: [] };

  // Each worktree block is separated by a blank line
  const worktrees = result.stdout.trim().split(/\n\n/).map((block, i) => {
    const lines = block.trim().split("\n");
    const wt = { isMain: i === 0 };
    for (const line of lines) {
      if (line.startsWith("worktree "))      wt.path = line.slice(9).trim();
      else if (line.startsWith("branch "))   wt.branch = line.slice(7).trim().replace("refs/heads/", "");
      else if (line === "bare")              wt.bare = true;
      else if (line === "detached")          wt.detached = true;
    }
    return wt;
  }).filter(wt => wt.path);

  return { worktrees };
});

ipcMain.handle("checkout-branch", async (_e, repoPath, branch, forceBringChanges) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { ok: false, error: "Invalid repository" };

  if (forceBringChanges) {
    const stashRes = await runGit(resolved, ["stash", "push", "-m", "via_auto_checkout_stash"]);
    const result = await runGit(resolved, ["checkout", branch]);
    if (result.returncode !== 0) {
      if (stashRes.stdout.includes("Saved working directory")) {
        await runGit(resolved, ["stash", "pop"]); // Revert stash if switch failed
      }
      return { ok: false, error: result.stderr };
    }
    if (stashRes.stdout.includes("Saved working directory")) {
      const popRes = await runGit(resolved, ["stash", "pop"]);
      if (popRes.returncode !== 0 && (popRes.stderr.includes("conflict") || popRes.stdout.includes("conflict"))) {
        return { ok: true, conflicts: true };
      }
    }
    return { ok: true };
  } else {
    const result = await runGit(resolved, ["checkout", branch]);
    if (result.returncode !== 0) return { ok: false, error: result.stderr };
    return { ok: true };
  }
});

ipcMain.handle("discard-file", async (_e, repoPath, file, statusCode) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { ok: false, error: "Invalid repository" };

  let result;
  if (statusCode.includes("?")) {
    // Untracked file — remove it
    const filePath = path.join(resolved, file);
    try {
      const fs = require("fs");
      fs.rmSync(filePath, { recursive: true, force: true });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  } else {
    // Tracked file — restore it
    result = await runGit(resolved, ["checkout", "--", file]);
    if (result.returncode !== 0) return { ok: false, error: result.stderr };
    // Also unstage if staged
    await runGit(resolved, ["reset", "HEAD", "--", file]);
    return { ok: true };
  }
});

ipcMain.handle("discard-all", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { ok: false, error: "Invalid repository" };

  // Reset staged changes, restore tracked files, remove untracked.
  // Must run sequentially — each command takes .git/index.lock exclusively.
  const resetResult = await runGit(resolved, ["reset", "HEAD"]);
  const checkoutResult = await runGit(resolved, ["checkout", "--", "."]);
  const cleanResult = await runGit(resolved, ["clean", "-fd"]);

  const errors = [resetResult, checkoutResult, cleanResult]
    .filter((r) => r.returncode !== 0)
    .map((r) => r.stderr);

  if (errors.length) return { ok: false, error: errors.join("\n") };
  return { ok: true };
});

ipcMain.handle("branch-on-remote", async (_e, repoPath, branch) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { exists: false, remote: null };

  // Find the remote that hosts this branch (typically "origin")
  const remoteResult = await runGit(resolved, ["config", `branch.${branch}.remote`]);
  const configuredRemote = remoteResult.returncode === 0 ? remoteResult.stdout.trim() : "";

  // Pick remote: configured tracking remote, else "origin", else first remote
  let remote = configuredRemote;
  if (!remote) {
    const remotesResult = await runGit(resolved, ["remote"]);
    if (remotesResult.returncode !== 0) return { exists: false, remote: null };
    const remotes = remotesResult.stdout.trim().split("\n").filter(Boolean);
    if (!remotes.length) return { exists: false, remote: null };
    remote = remotes.includes("origin") ? "origin" : remotes[0];
  }

  const lsRemote = await runGit(resolved, ["ls-remote", "--heads", remote, branch]);
  const exists = lsRemote.returncode === 0 && lsRemote.stdout.trim().length > 0;
  return { exists, remote: exists ? remote : null };
});

ipcMain.handle("delete-branch", async (_e, repoPath, branch, force) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { ok: false, error: "Invalid repository" };

  const result = await runGit(resolved, ["branch", force ? "-D" : "-d", branch]);
  if (result.returncode !== 0) {
    const stderr = result.stderr || "";
    const notMerged = /not fully merged/i.test(stderr);
    return { ok: false, error: stderr.trim(), notMerged };
  }
  return { ok: true };
});

ipcMain.handle("delete-remote-branch", async (_e, repoPath, remote, branch) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { ok: false, error: "Invalid repository" };

  const result = await runGit(resolved, ["push", remote, "--delete", branch]);
  if (result.returncode !== 0) return { ok: false, error: (result.stderr || "").trim() };
  return { ok: true };
});

ipcMain.handle("list-history", async (_e, repoPath, opts = {}) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { commits: [], hasMore: false };

  const limit = Math.min(opts.limit || 50, 200);
  const skip = Math.max(opts.skip || 0, 0);
  // Pull one extra to detect whether more commits exist beyond this page.
  const args = [
    "log",
    "--pretty=format:%H\x1f%h\x1f%an\x1f%cr\x1f%d\x1f%s",
    `-n`, String(limit + 1),
    `--skip=${skip}`,
  ];
  if (opts.allBranches) args.push("--all");
  if (opts.after) args.push(`--after=${opts.after}`);
  if (opts.before) args.push(`--before=${opts.before}`);
  // File filters go after `--` so git treats them as path specifiers.
  if (Array.isArray(opts.files) && opts.files.length) {
    args.push("--", ...opts.files);
  }

  const result = await runGit(resolved, args);
  if (result.returncode !== 0) {
    return { commits: [], hasMore: false, error: (result.stderr || "").trim() };
  }

  const rows = result.stdout.split("\n").filter(Boolean);
  const hasMore = rows.length > limit;
  const commits = rows.slice(0, limit).map((line) => {
    const parts = line.split("\x1f");
    const refs = (parts[4] || "").trim().replace(/^\(/, "").replace(/\)$/, "").trim();
    return {
      hash: parts[0] || "",
      shortHash: parts[1] || "",
      author: parts[2] || "",
      date: parts[3] || "",
      refs: refs ? refs.split(/,\s*/) : [],
      message: parts.slice(5).join("\x1f"),
    };
  });
  return { commits, hasMore };
});

ipcMain.handle("git-blame", async (_e, repoPath, file) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { lines: [], error: "Invalid repository" };
  if (!file) return { lines: [], error: "No file specified" };

  // --line-porcelain emits author / date / summary metadata for every line.
  // --follow lets blame trace through renames.
  const result = await runGit(resolved, ["blame", "--line-porcelain", "--follow", "--", file], { timeout: 60000 });
  if (result.returncode !== 0) {
    const stderr = (result.stderr || "").trim();
    if (/is a binary file|binary patch/i.test(stderr)) {
      return { lines: [], error: "Cannot blame a binary file." };
    }
    return { lines: [], error: stderr || "Failed to run git blame" };
  }

  // Parse porcelain output into per-line entries.
  const raw = result.stdout.split("\n");
  const lines = [];
  const commitCache = {}; // hash → { author, time, summary }
  let i = 0;
  while (i < raw.length) {
    const headerMatch = raw[i].match(/^([0-9a-f]+) \d+ (\d+)(?: \d+)?$/);
    if (!headerMatch) { i++; continue; }
    const hash = headerMatch[1];
    const finalLine = parseInt(headerMatch[2], 10);
    i++;

    const cached = commitCache[hash] || {};
    let author = cached.author || "";
    let time = cached.time || 0;
    let summary = cached.summary || "";

    while (i < raw.length && !raw[i].startsWith("\t")) {
      const line = raw[i];
      if (line.startsWith("author ")) author = line.slice(7);
      else if (line.startsWith("author-time ")) time = parseInt(line.slice(12), 10) || 0;
      else if (line.startsWith("summary ")) summary = line.slice(8);
      i++;
    }
    commitCache[hash] = { author, time, summary };

    if (i < raw.length && raw[i].startsWith("\t")) {
      lines.push({ hash, lineNum: finalLine, code: raw[i].slice(1), author, time, summary });
      i++;
    }
  }

  return { lines, file };
});

ipcMain.handle("list-stashes", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { stashes: [] };

  const result = await runGit(resolved, ["stash", "list", "--pretty=format:%gd|%h|%cr|%gs"]);
  if (result.returncode !== 0) return { stashes: [] };

  const stashes = result.stdout.trim().split("\n").filter(Boolean).map((line) => {
    const parts = line.split("|");
    return {
      ref: parts[0] || "",
      hash: parts[1] || "",
      date: parts[2] || "",
      message: parts.slice(3).join("|"),
    };
  });
  return { stashes };
});

ipcMain.handle("stash-diff", async (_e, repoPath, ref) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { diff: "", error: "Invalid repository" };
  if (!ref) return { diff: "", error: "No stash ref" };

  const result = await runGit(resolved, ["stash", "show", "-p", ref]);
  if (result.returncode !== 0) return { diff: "", error: (result.stderr || "").trim() };

  let diff = result.stdout;
  const maxSize = 500 * 1024;
  if (diff.length > maxSize) {
    diff = diff.slice(0, maxSize) + "\n\n... diff truncated (exceeded 500KB) ...";
  }
  return { diff };
});

ipcMain.handle("list-reflog", async (_e, repoPath) => {
  const { valid, path: resolved } = await isGitRepo(repoPath);
  if (!valid) return { entries: [] };

  const result = await runGit(resolved, ["reflog", "--pretty=format:%h|%gd|%gs|%cr", "-n", "200"]);
  if (result.returncode !== 0) return { entries: [] };

  const entries = result.stdout.trim().split("\n").filter(Boolean).map((line) => {
    const parts = line.split("|");
    return {
      hash: parts[0] || "",
      ref: parts[1] || "",
      action: parts[2] || "",
      date: parts[3] || "",
    };
  });
  return { entries };
});

ipcMain.handle("get-changelog", async () => {
  const fs = require("fs");
  const filePath = path.join(__dirname, "CHANGELOG.md");
  try {
    const text = fs.readFileSync(filePath, "utf8");
    return { ok: true, text, version: app.getVersion() };
  } catch (e) {
    return { ok: false, error: e.message, version: app.getVersion() };
  }
});

// ── IPC: Diff popup window ───────────────────────────────────────────────────

ipcMain.handle("open-diff-popup", (_e, initialData) => {
  if (diffPopupWindow && !diffPopupWindow.isDestroyed()) {
    diffPopupWindow.focus();
    diffPopupWindow.webContents.send("diff-popup-update", initialData);
    return { ok: true, alreadyOpen: true };
  }

  diffPopupWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 480,
    minHeight: 400,
    title: "Diff — Via",
    backgroundColor: "#1a1a2e",
    icon: path.join(__dirname, "build", "icon.icns"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  diffPopupWindow.loadFile("renderer/diff-popup.html");

  diffPopupWindow.webContents.once("did-finish-load", () => {
    if (diffPopupWindow && !diffPopupWindow.isDestroyed()) {
      diffPopupWindow.webContents.send("diff-popup-update", initialData);
    }
  });

  diffPopupWindow.on("closed", () => {
    diffPopupWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("diff-popup-closed");
    }
  });

  return { ok: true };
});

ipcMain.on("diff-popup-update", (_e, data) => {
  if (diffPopupWindow && !diffPopupWindow.isDestroyed()) {
    diffPopupWindow.webContents.send("diff-popup-update", data);
  }
});

ipcMain.on("diff-popup-close", () => {
  if (diffPopupWindow && !diffPopupWindow.isDestroyed()) {
    diffPopupWindow.close();
  }
});

ipcMain.on("open-in-finder", (_e, dirPath) => {
  shell.showItemInFolder(dirPath);
});

ipcMain.on("open-external", (_e, url) => {
  if (url) shell.openExternal(url);
});

// ── IPC: Terminal (PTY) ──────────────────────────────────────────────────────

function killPty(id) {
  const p = ptyProcesses.get(id);
  if (p) {
    try { p.kill(); } catch { }
    ptyProcesses.delete(id);
  }
}

function killAllPty() {
  for (const [id] of ptyProcesses) {
    killPty(id);
  }
}

ipcMain.on("terminal-start", (_e, id, cwd) => {
  killPty(id);

  const shell = process.env.SHELL || "/bin/zsh";
  const startDir = cwd && require("fs").existsSync(cwd) ? cwd : os.homedir();

  try {
    const p = pty.spawn(shell, ["-l"], {
      name: "xterm-256color",
      cols: 80,
      rows: 24,
      cwd: startDir,
      env: {
        ...process.env,
        TERM: "xterm-256color",
        PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || "/usr/bin:/bin"}`,
      },
    });

    ptyProcesses.set(id, p);

    p.onData((data) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("terminal-output", id, data);
      }
    });

    p.onExit(() => {
      ptyProcesses.delete(id);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("terminal-exit", id);
      }
    });
  } catch (err) {
    console.error("Failed to spawn PTY:", err);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("terminal-output", id,
        `\r\n\x1b[31mFailed to start terminal: ${err.message}\x1b[0m\r\n`);
    }
  }
});

ipcMain.on("terminal-input", (_e, id, data) => {
  const p = ptyProcesses.get(id);
  if (p) p.write(data);
});

ipcMain.on("terminal-resize", (_e, id, cols, rows) => {
  const p = ptyProcesses.get(id);
  if (p) {
    try { p.resize(cols, rows); } catch { }
  }
});

ipcMain.on("terminal-kill", (_e, id) => {
  killPty(id);
});
