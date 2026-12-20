// HeliumFox Colors sidebar panel: pick light/dark/device and a colour. Saves to
// storage; the background script applies it as the theme.

"use strict";

const root = document.documentElement;
const swatchBox = document.querySelector(".swatches");
const customBox = document.querySelector(".custom");
const hueInput = document.getElementById("hue");
const customColorInput = document.getElementById("custom-color");
const pickerBox = document.querySelector(".picker");
const sq = document.getElementById("sq");
const sqDot = sq.querySelector(".sq-dot");
const hueBar = document.getElementById("huebar");
const hueKnob = hueBar.querySelector(".huebar-knob");
const hexInput = document.getElementById("hex");
const hexError = document.getElementById("hex-err");
const hexPreview = document.querySelector(".hex-preview");
const enabledInput = document.getElementById("enabled");
const gradientInput = document.getElementById("gradient");
const gradientBox = document.querySelector(".gradient-controls");
const hue2Input = document.getElementById("hue2");
const gradPreview = document.querySelector(".grad-preview");
const gradientCard = document.getElementById("gradient-card");
const customNote = document.querySelector(".custom-note");
let settings = { ...DEFAULT_SETTINGS };
let style = currentStyle();
const HUE_TRACK_CHROMA = 0.21;

const CHECK = document.getElementById("check-icon").content;
const DROPPER = document.getElementById("dropper-icon").content;

// The panel itself wears the chosen colours
function paintPanel(dark) {
  const p = currentPalette(settings, dark, style);
  root.style.setProperty("--bg", p.sidebar);
  root.style.setProperty("--card", p.toolbar);
  root.style.setProperty("--field", p.field);
  root.style.setProperty("--text", p.text);
  root.style.setProperty("--dim", p.textDim);
  root.style.setProperty("--accent", p.accent);
  root.style.setProperty("--accent-text", p.accentText);
  root.style.setProperty("--border", p.popupBorder);
  root.style.setProperty("--hover", p.hover);
  root.style.colorScheme = dark ? "dark" : "light";
}

function swatchColors(h, k, dark) {
  const p = palette(h, k, dark, style);
  // Top: the tab bar in light mode, the toolbar in dark (the more coloured one)
  const top = p.dark ? p.toolbar : p.frame;
  const right = p.dark ? p.frame : p.toolbar;
  return `--top:${top};--left:${p.accent};--right:${right}`;
}

// The swatch buttons are made once, at load. After that render() only
// recolours them: rebuilding them on every change threw away keyboard focus
function buildSwatches() {
  for (const item of [...PRESETS, { id: "custom", name: "Custom colour" }]) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch" + (item.id === "custom" ? " is-custom" : "");
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", item.name);
    b.title = item.name;
    b.dataset.id = item.id;
    for (const part of ["top", "left", "right"]) {
      const span = document.createElement("span");
      span.className = part;
      b.append(span);
    }
    if (item.id === "custom") b.append(DROPPER.cloneNode(true));
    b.append(CHECK.cloneNode(true));
    b.addEventListener("click", () => update({ preset: item.id, customColor: false }));
    swatchBox.append(b);
  }
}
function renderSwatches(dark) {
  for (const b of swatchBox.children) {
    const p = PRESETS.find(x => x.id === b.dataset.id);
    // The custom swatch shows the custom hue at full strength
    b.setAttribute("style", p ? swatchColors(p.h, p.k, dark) : swatchColors(settings.hue, 1, dark));
    b.setAttribute("aria-checked", String(b.dataset.id === settings.preset));
  }
}

function render() {
  const dark = isDarkFor(settings);
  paintPanel(dark);
  renderSwatches(dark);
  for (const b of document.querySelectorAll("[data-mode]")) {
    b.setAttribute("aria-checked", String(b.dataset.mode === settings.mode));
  }
  customBox.hidden = settings.preset !== "custom";
  hueInput.value = settings.hue;
  // Custom colour
  customColorInput.checked = settings.customColor;
  pickerBox.hidden = !settings.customColor;
  root.toggleAttribute("custom-colour", settings.customColor);
  renderPicker();
  enabledInput.checked = settings.enabled;
  root.toggleAttribute("disabled-colors", !settings.enabled);

  // Gradient controls: the whole card is hidden in chrome mode; with a
  // custom colour it's greyed out with a note
  const chrome = style === "chrome";
  const locked = chrome || settings.customColor;
  gradientCard.hidden = chrome;
  gradientInput.disabled = locked;
  gradientInput.checked = settings.gradient && !locked;
  customNote.hidden = !settings.customColor;
  gradientBox.hidden = !settings.gradient || locked;
  hue2Input.value = settings.hue2;
  gradPreview.style.background = gradientColors(settings, dark).css;
  for (const b of document.querySelectorAll("[data-gradtype]")) {
    b.setAttribute("aria-checked", String(b.dataset.gradtype === settings.gradType));
  }
  for (const b of document.querySelectorAll("[data-pos]")) {
    // Linear gradients start from a side or corner, not the centre
    b.disabled = settings.gradType === "linear" && b.dataset.pos === "center";
    b.setAttribute("aria-checked", String(b.dataset.pos === settings.gradPos && !b.disabled));
  }
}

// Save, but at most every 60 ms while a slider is being dragged
let saveTimer = null, pending = {};
function update(changes, { throttle = false } = {}) {
  Object.assign(settings, changes);
  Object.assign(pending, changes);
  render();
  if (throttle && saveTimer) return;
  const flush = () => {
    saveTimer = null;
    const toSave = pending;
    pending = {};
    if (Object.keys(toSave).length) browser.storage.local.set(toSave);
  };
  if (throttle) {
    saveTimer = setTimeout(flush, 60);
  } else {
    clearTimeout(saveTimer);
    flush();
  }
}

// A hue slider: saved while dragging (throttled), and once more on release
function bindSlider(input, key) {
  input.addEventListener("input", () => update({ [key]: Number(input.value) }, { throttle: true }));
  input.addEventListener("change", () => update({ [key]: Number(input.value) }));
}

for (const b of document.querySelectorAll("[data-mode]")) {
  b.addEventListener("click", () => update({ mode: b.dataset.mode, customColor: false }));
}
bindSlider(hueInput, "hue");
// ── Custom colour picker (hue, saturation and brightness, like most apps) ──
function hsvToHex(h, sat, v) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return v - v * sat * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return rgbToHex([f(5), f(3), f(1)].map(x => Math.round(x * 255)));
}
function hexToHsv(hex) {
  const [r, g, b] = rgbOf(hex).map(v => v / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max ? d / max : 0, max];
}
// Kept here as well as in the hex, so the hue doesn't jump while dragging
// through greys and black
let hsv = hexToHsv(DEFAULT_SETTINGS.customHex);
function syncHsvFromHex() {
  if (!isHex(settings.customHex)) return;
  if (hsvToHex(...hsv).toLowerCase() === settings.customHex.toLowerCase()) return;
  const [h, sat, v] = hexToHsv(settings.customHex);
  hsv = [sat > 0 && v > 0 ? h : hsv[0], sat, v];
}
function renderPicker() {
  syncHsvFromHex();
  const [h, sat, v] = hsv;
  sq.style.setProperty("--sq-hue", hsvToHex(h, 1, 1));
  sqDot.style.left = `${sat * 100}%`;
  sqDot.style.top = `${(1 - v) * 100}%`;
  hueKnob.style.left = `${(h / 360) * 100}%`;
  hueKnob.style.background = hsvToHex(h, 1, 1);
  hexPreview.style.background = settings.customHex;
  // Not while you're typing in the hex box (that would overwrite your text)
  if (document.activeElement !== hexInput) {
    hexInput.value = settings.customHex.toUpperCase();
  }
}
function setHsv(next) {
  hsv = next;
  hexError.textContent = "";
  update({ customHex: hsvToHex(...hsv) }, { throttle: true });
}
// Left button only (a right-click opens the menu, which swallows the
// release). A drag also ends if Firefox cancels the pointer or the capture
// is lost, so the picker never follows the mouse with no button held.
function dragOn(el, fn) {
  let on = false;
  const end = () => {
    if (!on) return;
    on = false;
    update({ customHex: settings.customHex }); // final save
  };
  el.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    on = true;
    el.setPointerCapture(e.pointerId);
    fn(e);
  });
  el.addEventListener("pointermove", e => { if (on) fn(e); });
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("lostpointercapture", end);
}
const clamp01 = x => Math.min(1, Math.max(0, x));
dragOn(sq, e => {
  const r = sq.getBoundingClientRect();
  setHsv([hsv[0], clamp01((e.clientX - r.left) / r.width), clamp01(1 - (e.clientY - r.top) / r.height)]);
});
dragOn(hueBar, e => {
  const r = hueBar.getBoundingClientRect();
  setHsv([Math.min(359.9, clamp01((e.clientX - r.left) / r.width) * 360), hsv[1], hsv[2]]);
});
sq.addEventListener("keydown", e => {
  const d = { ArrowUp: [0, 0.02], ArrowDown: [0, -0.02], ArrowRight: [0.02, 0], ArrowLeft: [-0.02, 0] }[e.key];
  if (!d) return;
  e.preventDefault();
  setHsv([hsv[0], clamp01(hsv[1] + d[0]), clamp01(hsv[2] + d[1])]);
});
hueBar.addEventListener("keydown", e => {
  const d = { ArrowRight: 2, ArrowLeft: -2 }[e.key];
  if (!d) return;
  e.preventDefault();
  setHsv([(hsv[0] + d + 360) % 360, hsv[1], hsv[2]]);
});
// "#0b1a3a" from "0B1A3A" or "#0b1a3a", or null if it isn't a colour
function hexFromText(text) {
  const t = text.trim().toLowerCase();
  const hex = t.startsWith("#") ? t : "#" + t;
  return isHex(hex) ? hex : null;
}
hexInput.addEventListener("input", () => {
  const hex = hexFromText(hexInput.value);
  if (hex) {
    hexError.textContent = "";
    update({ customHex: hex });
  }
});
hexInput.addEventListener("change", () => {
  const hex = hexFromText(hexInput.value);
  if (!hex) {
    hexError.textContent = "Enter a colour like #0B1A3A";
    return;
  }
  hexError.textContent = "";
  update({ customHex: hex });
});
customColorInput.addEventListener("change", () => update({ customColor: customColorInput.checked }));
// Switching off is saved like any other setting; the background script
// then removes the colours and brings back your own theme
enabledInput.addEventListener("change", () => update({ enabled: enabledInput.checked }));
gradientInput.addEventListener("change", () => update({ gradient: gradientInput.checked }));
bindSlider(hue2Input, "hue2");
for (const b of document.querySelectorAll("[data-gradtype]")) {
  b.addEventListener("click", () => {
    const changes = { gradType: b.dataset.gradtype };
    // Linear has no centre: move a centred start to the top left
    if (changes.gradType === "linear" && settings.gradPos === "center") changes.gradPos = "top-left";
    update(changes);
  });
}
for (const b of document.querySelectorAll("[data-pos]")) {
  b.addEventListener("click", () => update({ gradPos: b.dataset.pos }));
}
darkQuery.addEventListener("change", render);
setInterval(() => {
  const now = currentStyle();
  if (now !== style) {
    style = now;
    render();
  }
}, 2000);

// Keep up with changes made in another window's sidebar
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  for (const [key, { newValue }] of Object.entries(changes)) {
    if (!(key in pending)) settings[key] = newValue;
  }
  render();
});

// Hue tracks: every hue at an even lightness, as colourful as each allows
// up to HUE_TRACK_CHROMA (between the old muted track and a full rainbow).
// The same for every setting, so worked out once.
{
  const stops = [];
  for (let h = 0; h <= 360; h += 15) stops.push(oklch(0.72, HUE_TRACK_CHROMA, h));
  const track = `linear-gradient(to right, ${stops.join(", ")})`;
  hueInput.style.setProperty("--track", track);
  hue2Input.style.setProperty("--track", track);
}
buildSwatches();
readSettings().then(stored => {
  settings = stored;
  render();
});
