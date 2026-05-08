// ── Slot Picker ────────────────────────────────────────────────────────────
const SLOT_NAMES = ["Top", "Top Right", "Right", "Bottom Right", "Bottom", "Bottom Left", "Left", "Top Left"];
const SLOT_COLORS = ["#0ea5e9", "#a855f7", "#34d399", "#fbbf24", "#f87171", "#f97316", "#06b6d4", "#ec4899"];
const PINWHEEL_SLOTS = 8;

// Positions for each slot dot within the 120x120 picker (center at 60,60, radius 50)
const SLOT_PICKER_POSITIONS = [
    { top: 10, left: 60 },
    { top: 25, left: 95 },
    { top: 60, left: 110 },
    { top: 95, left: 95 },
    { top: 110, left: 60 },
    { top: 95, left: 25 },
    { top: 60, left: 10 },
    { top: 25, left: 25 },
];

function initSlotPicker() {
    const picker = document.getElementById("snippet-slot-picker");
    SLOT_PICKER_POSITIONS.forEach((pos, slot) => {
        const dot = document.createElement("div");
        dot.className = "slot-picker-dot";
        dot.style.top = pos.top + "px";
        dot.style.left = pos.left + "px";
        dot.dataset.slot = slot;
        dot.title = SLOT_NAMES[slot];
        dot.style.setProperty("--slot-color", SLOT_COLORS[slot]);
        dot.addEventListener("click", () => {
            if (dot.classList.contains("occupied")) {
                const editingId = document.getElementById("snippet-id-input").value;
                const taken = getSnippets().find(s => s.pinSlot === slot && s.id !== editingId);
                const takenName = taken ? (taken.name || taken.command) : "another snippet";
                if (!confirm(`Slot "${SLOT_NAMES[slot]}" is already used by "${takenName}". Reassign it?`)) return;
            }
            selectSnippetSlot(slot);
        });
        picker.appendChild(dot);
    });
}

function selectSnippetSlot(slot) {
    document.getElementById("snippet-slot-input").value = slot;
    document.getElementById("snippet-slot-label").textContent = SLOT_NAMES[slot];
    document.querySelectorAll(".slot-picker-dot").forEach(d => {
        d.classList.toggle("selected", parseInt(d.dataset.slot) === slot);
    });
}

function clearSnippetSlot() {
    document.getElementById("snippet-slot-input").value = "";
    document.getElementById("snippet-slot-label").textContent = "No slot selected";
    document.querySelectorAll(".slot-picker-dot").forEach(d => d.classList.remove("selected"));
}

function updateSlotPickerOccupancy(editingId = null) {
    const snippets = getSnippets();
    document.querySelectorAll(".slot-picker-dot").forEach(dot => {
        const slot = parseInt(dot.dataset.slot);
        const occupied = snippets.some(s => s.pinSlot === slot && s.id !== editingId);
        dot.classList.toggle("occupied", occupied);
    });
}

// ── Pinwheel ───────────────────────────────────────────────────────────────
const PINWHEEL_RADIUS = 200;
const PINWHEEL_CENTER = 230;

function renderPinwheel() {
    const container = document.getElementById("pinwheel-container");
    container.querySelectorAll(".pinwheel-item").forEach(el => el.remove());

    const snippets = getSnippets();

    for (let slot = 0; slot < PINWHEEL_SLOTS; slot++) {
        const snippet = snippets.find(s => s.pinSlot === slot);
        const angle = (slot * 45 - 90) * Math.PI / 180;
        const x = PINWHEEL_CENTER + PINWHEEL_RADIUS * Math.cos(angle);
        const y = PINWHEEL_CENTER + PINWHEEL_RADIUS * Math.sin(angle);

        const item = document.createElement("div");
        item.className = "pinwheel-item" + (snippet ? "" : " empty");
        item.dataset.slot = slot;
        item.style.left = x + "px";
        item.style.top = y + "px";
        item.style.setProperty("--slot-color", SLOT_COLORS[slot]);

        if (snippet) {
            const label = escapeHtml(snippet.name || snippet.command);
            const cmd = snippet.command.length > 22
                ? escapeHtml(snippet.command.slice(0, 22)) + "…"
                : escapeHtml(snippet.command);
            item.innerHTML = `
                <div class="pinwheel-item-name">${label}</div>
                <div class="pinwheel-item-cmd">${cmd}</div>
            `;
            item.addEventListener("mouseup", (e) => {
                e.preventDefault();
                e.stopPropagation();
                closePinwheel();
                runSnippet(snippet.id);
            });
        } else {
            item.innerHTML = `<div class="pinwheel-item-name">${SLOT_NAMES[slot]}</div>`;
        }

        // Staggered entrance animation
        item.style.animation = `pinwheel-item-in 0.2s cubic-bezier(0.34, 1.56, 0.64, 1) ${slot * 25}ms both`;

        container.appendChild(item);
    }
}

let _pinwheelActiveSlot = null;

function onPinwheelMouseMove(e) {
    const container = document.getElementById("pinwheel-container");
    const rect = container.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < 40) {
        if (_pinwheelActiveSlot !== null) {
            const prev = document.querySelector(`.pinwheel-item[data-slot="${_pinwheelActiveSlot}"]`);
            if (prev) prev.classList.remove("active");
            _pinwheelActiveSlot = null;
        }
        return;
    }

    const angleDeg = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;
    const slot = Math.round(angleDeg / 45) % 8;

    if (slot === _pinwheelActiveSlot) return;

    if (_pinwheelActiveSlot !== null) {
        const prev = document.querySelector(`.pinwheel-item[data-slot="${_pinwheelActiveSlot}"]`);
        if (prev) prev.classList.remove("active");
    }

    _pinwheelActiveSlot = slot;
    const item = document.querySelector(`.pinwheel-item[data-slot="${slot}"]`);
    if (item && !item.classList.contains("empty")) {
        item.classList.add("active");
    }
}

function openPinwheel() {
    if (document.getElementById("pinwheel-overlay").style.display !== "none") return;
    _pinwheelActiveSlot = null;
    renderPinwheel();
    const overlay = document.getElementById("pinwheel-overlay");
    overlay.style.display = "flex";
    overlay.addEventListener("mousemove", onPinwheelMouseMove);
    const center = document.getElementById("pinwheel-center");
    center.classList.remove("entering");
    void center.offsetWidth;
    center.classList.add("entering");
    const removeEntering = () => center.classList.remove("entering");
    center.addEventListener("animationend", removeEntering, { once: true });
    setTimeout(removeEntering, 300);
}

function closePinwheel() {
    const overlay = document.getElementById("pinwheel-overlay");
    overlay.style.display = "none";
    overlay.removeEventListener("mousemove", onPinwheelMouseMove);
    _pinwheelActiveSlot = null;
}

function togglePinwheel() {
    const overlay = document.getElementById("pinwheel-overlay");
    if (overlay.style.display === "none") {
        openPinwheel();
    } else {
        closePinwheel();
    }
}

function handlePinwheelOverlayClick(e) {
    if (e.target === document.getElementById("pinwheel-overlay")) {
        closePinwheel();
    }
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const overlay = document.getElementById("pinwheel-overlay");
        if (overlay && overlay.style.display !== "none") {
            closePinwheel();
        }
    }
});
