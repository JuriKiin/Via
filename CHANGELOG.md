# Changelog

All notable changes to Via will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [1.10.0] - 2026-05-08

### Changed
- Window minimum size dropped from 1024×600 to 480×400 so Via fits comfortably in macOS Split View next to another app. Use **Cmd+M** to collapse the sidebar at narrow widths; the right diff panel auto-hides when there are no changes, giving the terminal as much room as possible.
- The collapsed sidebar is now a proper **icon rail** (Discord/Slack style) instead of just an expand arrow. It includes:
  - Each repository as a rounded square with the repo's first letter (worktrees get a dashed border).
  - Every tool icon — Terminal, History, Snippets, Blame, Stashes & Logs, plus Git Reference, Changelog, Settings — clickable to switch between them without expanding.
  - The currently active tool and active repo are highlighted with the accent color.
  - Right-click on a repo letter still works (Open in Finder / GitHub).
  - Every icon shows an instant, themed tooltip on hover with the full name (the repo's full name disambiguates two repos that start with the same letter).

### Added
- Eight new theme presets in **Settings → Presets**: dark — **Dracula**, **Tokyo Night**, **Catppuccin Mocha**, **One Dark**, **Gruvbox Dark**; light — **GitHub Light**, **Solarized Light**, **Catppuccin Latte**. Each click-to-apply, and the colors flow through the whole UI (terminal, diffs, sidebar, pop-out window).
- Theme presets now render as a **3-column grid** (drops to 2 columns under 720px window width) — same scannability, much less vertical space.
- **Pop-out diff window**: a new ↗ button in the right diff panel header opens the current diff into a separate Electron window — bigger view, independent Unified/Split toggle, and stays in sync with the main window. While the popup is open the in-app diff panel auto-collapses to give the terminal more room; reopens automatically when you close the popup. Esc closes the popup. The popup picks up your custom theme from localStorage on launch.
- **Startup splash**: a "Via" splash with an indeterminate progress bar now shows immediately on launch and fades out the moment the app is genuinely ready — whichever fires first of: `window.load` (all resources loaded), the first terminal output (shell has booted), or a 1.5s safety fallback. Splash also drops `pointer-events` instantly so it never blocks clicks during its fade-out.
- **All releases ↗** button in the Changelog header — opens [github.com/JuriKiin/Via/releases](https://github.com/JuriKiin/Via/releases) in the browser. The smaller external-link icon next to it still opens the raw `CHANGELOG.md`.

### Fixed
- Tool overlay headers (Changelog, Git Reference, Stashes & Logs, Blame, History, Snippets, Settings) no longer get clipped by the macOS traffic-light buttons when the sidebar is collapsed — same `padding-left: 75px` rule that already applied to the terminal panel header now also applies here.
- Drag bar offset for the collapsed sidebar updated from 36px to 48px to match the new icon-rail width.
- Added (new) files in the diff panel can now be collapsed by clicking their header, same as modified files. The previous CSS only hid `.d2h-file-diff` / `.d2h-diff-table` which didn't cover every wrapper variant diff2html produces; now collapses anything inside the file wrapper that isn't its header.
- **Search Commits has been merged into History.** They were doing the same thing — browsing commits — so they're now one tool. The standalone Search Commits sidebar entry and overlay are removed.
- Inside **History**, file/date filters live in a **collapsible "Filters" section** at the top. Collapsed by default; a small badge shows the active filter count, and a "Clear" link wipes them.
- Filter changes auto-apply (no Apply button): adding/removing file chips or clicking a quick-range button fires a refresh immediately; date input changes are debounced 350ms so typing doesn't thrash.
- The `Cmd+F` shortcut now opens History and auto-expands the Filters section, focusing the file input — same muscle memory as before, but you also get the full commit list as a starting point.
- `list-history` IPC handler now accepts `files`, `after`, `before` options so a single backend serves both browsing and filtered search.

## [1.9.0] - 2026-05-08

### Added
- New **History** tool in the sidebar (between Search Commits and Snippets) — a flat, paginated commit log of the current branch (or all branches via the **All branches** toggle) with author and relative date.
- Each row shows ref decorations as small badges: `HEAD → branch` (accent), `tag: v1.0` (green), and any other branch tip pointing at the same commit.
- Click any commit row to view its diff in the shared commit modal (same one Blame uses); ⌘+click the short hash to send the full SHA to the terminal.
- PR/issue references in commit messages are linkified in History too (clicking opens the GitHub issue/PR).
- "Load more" pagination loads 50 commits at a time; `git log --all` mode for browsing across branches.

## [1.8.0] - 2026-05-08

### Added
- New **Blame** tool in the sidebar. Pick any tracked file (autocomplete) and get a line-by-line view of who last touched each line, when, and the short hash.
- Consecutive lines from the same commit are grouped visually with an accent-coloured left border so it's easy to see "this whole block came from the same change".
- Click any line to open that commit's full diff in a modal (Esc or click outside to close).
- ⌘+click any hash in the blame view to send it to the terminal. Hashes carry the full 40-char SHA, not the truncated display.
- Right-click a file in the right diff panel → **Blame this file** to jump straight from a working-tree change into its history.
- Blame uses `git blame --line-porcelain --follow` so it traces through file renames automatically. Uncommitted lines (still in your working tree) are flagged as `(uncommitted)` and not clickable.

## [1.7.0] - 2026-05-08

### Added
- New **Stashes & Logs** tool in the sidebar (under Snippets). Two tabs in one view:
  - **Stashes**: lists every entry from `git stash list` with the ref, hash, message, and relative date. Each row has compact action buttons — **View diff**, **Apply ▶**, **Pop ▶**, **Drop ▶** — that pre-fill the terminal with the matching `git stash` command (won't auto-execute, you review and hit Enter).
  - **Reflog**: shows the last 200 reflog entries (`HEAD@{N}`, hash, action, date). Per-row actions: **View diff**, **Reset to here ▶** (sends `git reset --hard <hash>`).
- Stash refs (`stash@{0}`), reflog refs (`HEAD@{N}`), and all hashes in either view are ⌘+click sendable too.
- Stash and reflog diffs render inline with the same diff2html viewer used everywhere else, including the collapse-per-file behaviour.

## [1.6.0] - 2026-05-08

### Added
- **⌘+click to send to terminal**: hold Cmd and click on any of the following to insert the text into your active terminal (with a trailing space, ready for you to extend or hit Enter):
  - Any command in the **Git Reference** cheat sheet (e.g. `git log --graph --oneline`)
  - Any commit hash in **Search Commits** results (sends the full 40-char hash, not the truncated 8-char display) and the commit detail header
  - Any file name in the right diff panel (both the d2h diff headers and the status list at the top)
- When Cmd is held, eligible elements get a subtle accent-coloured hover highlight and a "copy" cursor so you can see what's clickable.

## [1.5.0] - 2026-05-08

### Added
- Ahead/behind indicator next to the current branch name in the sidebar — shows `↑N` (ahead of upstream) and `↓M` (behind upstream) with colour cues. Hover for the full upstream ref.
- Background `git fetch --prune` runs every 2 minutes for the active repository so the indicator stays fresh without leaving the app.
- The refresh button in the diff panel now also triggers a `git fetch` (bypassing the auto-fetch throttle) and spins while the fetch is in flight — explicit "give me everything fresh" action.
- When a branch's configured upstream has been deleted on the remote (e.g. after a PR merge with branch cleanup), the indicator shows a `⚠ upstream gone` badge instead of silently disappearing. Hover it for the suggested `git` recovery commands.
- Local-only branches (no upstream configured) now show a muted `● local` indicator so the branch state is never visually ambiguous. Hover for the `git push -u` recovery command.
- For local-only and "upstream gone" branches, Via now also computes how many commits the branch is ahead of the default remote branch (`origin/HEAD`, falling back to `origin/main` / `origin/master`) and shows it as `↑N · local` or `↑N ⚠ upstream gone`. So you immediately see "I have 1 commit to push" without waiting for an upstream to be configured.
- Added a refresh button to the sidebar's **Branch** section header so it's still reachable when the right diff panel auto-collapses (working tree clean). Both refresh buttons spin together during fetch.

### Changed
- Internal: `runGit` now accepts optional `env` and `timeout` overrides so fetch can disable interactive auth prompts (`GIT_TERMINAL_PROMPT=0`) and fail fast instead of hanging on remotes that need credentials.

## [1.4.0] - 2026-05-08

### Added
- PR and issue references (`#123`, `owner/repo#456`) in commit messages are now clickable in Search Commits and the commit detail view — they open the corresponding GitHub issue or PR in your browser.

### Fixed
- The "View on GitHub" link from the commit detail view had stray spaces in the URL, which could break the link. Now produces a clean `https://github.com/owner/repo/commit/<hash>` URL.

## [1.3.0] - 2026-05-08

### Added
- Right-click on a changed file (in the right diff panel) to open it in Finder.
- Right-click on a branch in the branch dropdown to delete it. If the branch also exists on a remote, a dialog offers local-only or local + remote deletion.
- **Changelog** viewer in the sidebar, between Git Reference and Settings — reads this file at runtime so it stays in sync with releases.

### Changed
- The right diff panel now auto-collapses when the working tree is clean, giving the terminal more room.

### Fixed
- The snippet wheel no longer flashes around window focus changes. Tap `Ctrl` to summon it as before.

## [1.2.1]

- Fixed `git` path resolution on systems where `/usr/local/bin` is not in `PATH`.

## [1.2.0] and earlier

See the [GitHub releases](https://github.com/JuriKiin/Via/releases) page for older release notes.
