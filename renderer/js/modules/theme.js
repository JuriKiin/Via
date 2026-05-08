// ── Theme / Preferences ─────────────────────────────────────────────────────

const THEME_KEYS = [
    "bg", "surface", "surface-alt", "text", "text-secondary",
    "border", "accent", "accent-hover", "success", "error", "warning",
];

const THEME_LABELS = [
    "BG", "Surface", "Srf Alt", "Text", "Text 2",
    "Border", "Accent", "Acc Hvr", "Success", "Error", "Warning",
];

const DEFAULT_THEME = [
    "#1a1a2e", "#16213e", "#0f3460", "#e4e4e7", "#9ca3af",
    "#2a2a4a", "#0ea5e9", "#38bdf8", "#34d399", "#f87171", "#fbbf24",
];

const PRESET_THEMES = [
    {
        name: "Midnight (Default)",
        colors: ["#1a1a2e", "#16213e", "#0f3460", "#e4e4e7", "#9ca3af", "#2a2a4a", "#0ea5e9", "#38bdf8", "#34d399", "#f87171", "#fbbf24"],
    },
    {
        name: "Monokai",
        colors: ["#272822", "#1e1f1c", "#3e3d32", "#f8f8f2", "#75715e", "#3b3a32", "#a6e22e", "#b8e656", "#66d9ef", "#f92672", "#e6db74"],
    },
    {
        name: "Nord",
        colors: ["#2e3440", "#3b4252", "#434c5e", "#eceff4", "#d8dee9", "#4c566a", "#88c0d0", "#8fbcbb", "#a3be8c", "#bf616a", "#ebcb8b"],
    },
    {
        name: "Solarized Dark",
        colors: ["#002b36", "#073642", "#073642", "#fdf6e3", "#93a1a1", "#586e75", "#268bd2", "#2aa198", "#859900", "#dc322f", "#b58900"],
    },
    {
        name: "Rosewood",
        colors: ["#1a1016", "#241820", "#3a2030", "#f0e0e8", "#b09aa4", "#3d2a34", "#e06090", "#f080a0", "#70c0a0", "#f06070", "#e0b060"],
    },
    {
        name: "Dracula",
        colors: ["#282a36", "#1e1f29", "#44475a", "#f8f8f2", "#6272a4", "#44475a", "#bd93f9", "#ff79c6", "#50fa7b", "#ff5555", "#f1fa8c"],
    },
    {
        name: "Tokyo Night",
        colors: ["#1a1b26", "#16161e", "#24283b", "#c0caf5", "#565f89", "#29314f", "#7aa2f7", "#bb9af7", "#9ece6a", "#f7768e", "#e0af68"],
    },
    {
        name: "Catppuccin Mocha",
        colors: ["#1e1e2e", "#181825", "#313244", "#cdd6f4", "#a6adc8", "#45475a", "#cba6f7", "#f5c2e7", "#a6e3a1", "#f38ba8", "#f9e2af"],
    },
    {
        name: "One Dark",
        colors: ["#282c34", "#21252b", "#3e4451", "#abb2bf", "#5c6370", "#3e4451", "#61afef", "#c678dd", "#98c379", "#e06c75", "#e5c07b"],
    },
    {
        name: "Gruvbox Dark",
        colors: ["#282828", "#1d2021", "#3c3836", "#ebdbb2", "#a89984", "#504945", "#fabd2f", "#fe8019", "#b8bb26", "#fb4934", "#d3869b"],
    },
    {
        name: "GitHub Light",
        colors: ["#ffffff", "#f6f8fa", "#eaeef2", "#1f2328", "#57606a", "#d0d7de", "#0969da", "#0860c0", "#1a7f37", "#d1242f", "#9a6700"],
    },
    {
        name: "Solarized Light",
        colors: ["#fdf6e3", "#eee8d5", "#e0d8b8", "#073642", "#586e75", "#93a1a1", "#268bd2", "#2aa198", "#859900", "#dc322f", "#b58900"],
    },
    {
        name: "Catppuccin Latte",
        colors: ["#eff1f5", "#e6e9ef", "#ccd0da", "#4c4f69", "#6c6f85", "#bcc0cc", "#8839ef", "#ea76cb", "#40a02b", "#d20f39", "#df8e1d"],
    },
];

function getCurrentThemeValues() {
    const style = getComputedStyle(document.documentElement);
    return THEME_KEYS.map((k) => style.getPropertyValue(`--${k}`).trim());
}

function getCurrentThemeString() {
    return getCurrentThemeValues().join(",");
}

function applyTheme(colors) {
    const root = document.documentElement;
    colors.forEach((color, i) => {
        if (THEME_KEYS[i]) {
            root.style.setProperty(`--${THEME_KEYS[i]}`, color);
        }
    });

    // Derive secondary colors
    const chipBg = colors[5] || "#2a2a4a"; // same as border
    const hoverBg = colors[2] || "#1e2a4a"; // close to surface-alt
    root.style.setProperty("--chip-bg", chipBg);
    root.style.setProperty("--hover-bg", hoverBg);

    // Update terminal theme for existing and new terminals
    const termBg = darkenColor(colors[0] || "#1a1a2e", 0.4);
    terminalTheme.background = termBg;
    terminalTheme.foreground = colors[3] || "#e4e4e7";
    terminalTheme.cursor = colors[6] || "#0ea5e9";
    terminalTheme.selectionBackground = hexToRgba(colors[6] || "#0ea5e9", 0.3);
    document.getElementById("terminal-container").style.background = termBg;

    // Update all terminals (active + saved per-repo)
    terminals.forEach((t) => {
        t.term.options.theme = { ...terminalTheme };
    });
    for (const [, saved] of repoTerminals) {
        saved.terminals.forEach((t) => {
            t.term.options.theme = { ...terminalTheme };
        });
    }

    // Save to localStorage
    localStorage.setItem("via_theme", colors.join(","));
}

function darkenColor(hex, amount) {
    const r = Math.max(0, Math.round(parseInt(hex.slice(1, 3), 16) * (1 - amount)));
    const g = Math.max(0, Math.round(parseInt(hex.slice(3, 5), 16) * (1 - amount)));
    const b = Math.max(0, Math.round(parseInt(hex.slice(5, 7), 16) * (1 - amount)));
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function parseThemeString(str) {
    const colors = str.split(",").map((c) => c.trim());
    if (colors.length !== THEME_KEYS.length) return null;
    const hexRe = /^#[0-9a-fA-F]{6}$/;
    if (!colors.every((c) => hexRe.test(c))) return null;
    return colors;
}

function applyThemeFromInput() {
    const input = document.getElementById("theme-input");
    const statusEl = document.getElementById("theme-status");
    const colors = parseThemeString(input.value);

    if (!colors) {
        statusEl.textContent = `Expected ${THEME_KEYS.length} hex colors(#rrggbb) separated by commas`;
        statusEl.className = "status error";
        return;
    }

    applyTheme(colors);
    renderThemeSwatches();
    statusEl.textContent = "Theme applied!";
    statusEl.className = "status success";
    setTimeout(() => (statusEl.textContent = ""), 2000);
}

function resetTheme() {
    applyTheme(DEFAULT_THEME);
    localStorage.removeItem("via_theme");
    document.getElementById("theme-input").value = DEFAULT_THEME.join(",");
    renderThemeSwatches();

    // Clear inline styles so CSS defaults take over
    const root = document.documentElement;
    THEME_KEYS.forEach((k) => root.style.removeProperty(`--${k} `));
    root.style.removeProperty("--chip-bg");
    root.style.removeProperty("--hover-bg");

    const statusEl = document.getElementById("theme-status");
    statusEl.textContent = "Reset to default theme";
    statusEl.className = "status success";
    setTimeout(() => (statusEl.textContent = ""), 2000);
}

function copyCurrentTheme() {
    const str = getCurrentThemeString();
    navigator.clipboard.writeText(str).then(() => {
        const statusEl = document.getElementById("theme-status");
        statusEl.textContent = "Copied to clipboard!";
        statusEl.className = "status success";
        setTimeout(() => (statusEl.textContent = ""), 2000);
    });
}

function renderThemeSwatches() {
    const container = document.getElementById("theme-swatches");
    const values = getCurrentThemeValues();
    container.innerHTML = values
        .map((color, i) => `
                <div class="prefs-swatch">
                    <input type="color" class="prefs-swatch-color" value="${color}" title="${THEME_KEYS[i]}: ${color}" onchange="swatchChanged(${i}, this.value)">
                    <span class="prefs-swatch-label">${THEME_LABELS[i]}</span>
                </div>
            `)
        .join("");

    renderPresets();
}

function renderPresets() {
    const container = document.getElementById("theme-presets");
    const currentStr = getCurrentThemeString();
    container.innerHTML = PRESET_THEMES
        .map((preset, i) => {
            const isActive = preset.colors.join(",") === currentStr ? "active" : "";
            const preview = preset.colors.slice(0, 5).map((c) =>
                `<span class="preset-color-dot" style="background:${c}"></span>`
            ).join("");
            return `<div class="preset-item ${isActive}" onclick="applyPreset(${i})">
                <span class="preset-name">${escapeHtml(preset.name)}</span>
                <div class="preset-colors">${preview}</div>
            </div>`;
        })
        .join("");
}

function applyPreset(index) {
    const preset = PRESET_THEMES[index];
    if (!preset) return;
    applyTheme(preset.colors);
    document.getElementById("theme-input").value = preset.colors.join(",");
    renderThemeSwatches();

    const statusEl = document.getElementById("theme-status");
    statusEl.textContent = `Applied "${preset.name}" theme`;
    statusEl.className = "status success";
    setTimeout(() => (statusEl.textContent = ""), 2000);
}

function swatchChanged(index, newColor) {
    const values = getCurrentThemeValues();
    values[index] = newColor;
    applyTheme(values);
    document.getElementById("theme-input").value = values.join(",");
}

// Load saved theme on startup
function loadSavedTheme() {
    const saved = localStorage.getItem("via_theme");
    if (saved) {
        const colors = parseThemeString(saved);
        if (colors) applyTheme(colors);
    }
}
