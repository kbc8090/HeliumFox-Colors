// HeliumFox Colors sidebar panel: pick light/dark/device and a colour. Saves to
// storage; the background script applies it as the theme.

"use strict";

const root = document.documentElement;
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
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
let style = chromeModeOn() ? "chrome" : "helium";
const HUE_TRACK_CHROMA = 0.21;

const CHECK = document.getElementById("check-icon").content;
const DROPPER = document.getElementById("dropper-icon").content;

function isDark() {
  if (settings.customColor && isHex(settings.customHex)) return luminance(settings.customHex) < 0.18;
  if (settings.mode === "dark") return true;
  if (settings.mode === "light") return false;
  return darkQuery.matches;
}

// The panel itself wears the chosen colours
function paintPanel() {
  const p = currentPalette(settings, isDark(), style);
  root.style.setProperty("--bg", p.sidebar);
  root.style.setProperty("--card", p.toolbar);
  root.style.setProperty("--field", p.field);
  root.style.setProperty("--text", p.text);
  root.style.setProperty("--dim", p.textDim);
  root.style.setProperty("--accent", p.accent);
  root.style.setProperty("--accent-text", p.accentText);
  root.style.setProperty("--border", p.popupBorder);
  root.style.setProperty("--hover", p.hover);
  root.style.colorScheme = isDark() ? "dark" : "light";
}

function swatchColors(h, k) {
  const p = palette(h, k, isDark(), style);
  // Top: the tab bar in light mode, the toolbar in dark (the more coloured one)
  const top = p.dark ? p.toolbar : p.frame;
  const right = p.dark ? p.frame : p.toolbar;
  return `--top:${top};--left:${p.accent};--right:${right}`;
}

// The swatch buttons are made once. After that render() only recolours
// them: rebuilding them on every change threw away keyboard focus
function buildSwatches() {
  const items = PRESETS.map(p => ({ id: p.id, name: p.name }));
  items.push({ id: "custom", name: "Custom colour" });
  for (const item of items) {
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
function renderSwatches() {
  if (!swatchBox.children.length) buildSwatches();
  for (const b of swatchBox.children) {
    const p = PRESETS.find(x => x.id === b.dataset.id);
    // The custom swatch shows the custom hue at full strength
    b.setAttribute("style", p ? swatchColors(p.h, p.k) : swatchColors(settings.hue, 1));
  }
}

function render() {
  paintPanel();
  renderSwatches();
  for (const b of document.querySelectorAll("[data-mode]")) {
    b.setAttribute("aria-checked", String(b.dataset.mode === settings.mode));
  }
  for (const b of swatchBox.querySelectorAll(".swatch")) {
    b.setAttribute("aria-checked", String(b.dataset.id === settings.preset));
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
  // Hue track: every hue at an even lightness, as colourful as each allows
  // up to HUE_TRACK_CHROMA (between the old muted track and a full rainbow)
  const stops = [];
  for (let h = 0; h <= 360; h += 15) stops.push(oklch(0.72, HUE_TRACK_CHROMA, h));
  const track = `linear-gradient(to right, ${stops.join(", ")})`;
  hueInput.style.setProperty("--track", track);
  hue2Input.style.setProperty("--track", track);

  // Gradient controls (switched off and hidden in chrome mode)
  const chrome = style === "chrome";
  // (in chrome mode the whole section is hidden; with a custom colour it's
  // greyed out with a note)
  const locked = chrome || settings.customColor;
  gradientCard.hidden = chrome;
  gradientInput.disabled = locked;
  gradientInput.checked = settings.gradient && !locked;
  customNote.hidden = !settings.customColor;
  gradientBox.hidden = !settings.gradient || locked;
  hue2Input.value = settings.hue2;
  const g = gradientFor({ ...settings, gradient: true, customColor: false }, isDark(), "helium");
  gradPreview.style.background = g.css;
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
  if (throttle && saveTimer) return Promise.resolve();
  const flush = () => {
    saveTimer = null;
    const toSave = pending;
    pending = {};
    return Object.keys(toSave).length ? browser.storage.local.set(toSave) : Promise.resolve();
  };
  if (throttle) {
    saveTimer = setTimeout(flush, 60);
    return Promise.resolve();
  }
  clearTimeout(saveTimer);
  return flush();
}

for (const b of document.querySelectorAll("[data-mode]")) {
  b.addEventListener("click", () => update({ mode: b.dataset.mode, customColor: false }));
}
hueInput.addEventListener("input", () => update({ hue: Number(hueInput.value) }, { throttle: true }));
hueInput.addEventListener("change", () => update({ hue: Number(hueInput.value) }));
// ── Custom colour picker (hue, saturation and brightness, like most apps) ──
function hsvToHex(h, sat, v) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return v - v * sat * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return "#" + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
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
function renderPicker(keepHexText = false) {
  syncHsvFromHex();
  const [h, sat, v] = hsv;
  sq.style.setProperty("--sq-hue", hsvToHex(h, 1, 1));
  sqDot.style.left = `${sat * 100}%`;
  sqDot.style.top = `${(1 - v) * 100}%`;
  hueKnob.style.left = `${(h / 360) * 100}%`;
  hueKnob.style.background = hsvToHex(h, 1, 1);
  hexPreview.style.background = settings.customHex;
  if (!keepHexText && document.activeElement !== hexInput) {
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
function hexFromText(text) {
  const m = /^#?([0-9a-f]{6})$/i.exec(text.trim());
  return m ? "#" + m[1].toLowerCase() : null;
}
hexInput.addEventListener("input", () => {
  const hex = hexFromText(hexInput.value);
  if (hex) {
    hexError.textContent = "";
    update({ customHex: hex });
    renderPicker(true);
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
enabledInput.addEventListener("change", async () => {
  if (enabledInput.checked) {
    update({ enabled: true });
    return;
  }
  // Turning our colours off. Firefox's theme.reset() always goes back to
  // the default theme, even when another one is selected in Add-ons (it
  // stays selected there, just not shown). So note the selected theme
  // first, reset, then switch that theme off and on again to bring it back.
  // Each step waits, so a quick click back on can land in between: check
  // after every wait and stop if the switch is on again.
  const switchedBackOn = () => enabledInput.checked;
  let selected = null;
  try {
    const all = await browser.management.getAll();
    selected = all.find(a => a.type === "theme" && a.enabled && a.id !== browser.runtime.id)?.id;
  } catch (e) {
    // No add-on list: Firefox's default theme it is
  }
  if (switchedBackOn()) return;
  // Saved before the reset, so the background script has stopped applying
  // our colours by the time they're removed
  await update({ enabled: false });
  if (switchedBackOn()) return;
  await browser.theme.reset();
  if (switchedBackOn()) return;
  if (selected && selected !== "default-theme@mozilla.org") {
    try {
      await browser.management.setEnabled(selected, false);
      await browser.management.setEnabled(selected, true);
    } catch (e) {
      console.warn("HeliumFox Colors: couldn't bring back your theme", e);
    }
  }
});
gradientInput.addEventListener("change", () => update({ gradient: gradientInput.checked }));
hue2Input.addEventListener("input", () => update({ hue2: Number(hue2Input.value) }, { throttle: true }));
hue2Input.addEventListener("change", () => update({ hue2: Number(hue2Input.value) }));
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
  const now = chromeModeOn() ? "chrome" : "helium";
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

browser.storage.local.get().then(stored => {
  settings = { ...DEFAULT_SETTINGS, ...stored };
  render();
});
