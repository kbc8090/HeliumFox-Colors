// HeliumFox Colors: builds a full Firefox theme from one hue.
// Shared by the background script and the sidebar panel.

"use strict";

// Presets, Helium-style. h = OKLCH hue (degrees), k = colour strength
// (1 = full, 0 = grey).
const PRESETS = [
  { id: "grey",    name: "Grey",    h: 260, k: 0 },
  { id: "blue",    name: "Blue",    h: 255, k: 1 },
  { id: "slate",   name: "Slate",   h: 255, k: 0.4 },
  { id: "sage",    name: "Sage",    h: 165, k: 0.3 },
  { id: "teal",    name: "Teal",    h: 185, k: 1 },
  { id: "green",   name: "Green",   h: 140, k: 0.9 },
  { id: "olive",   name: "Olive",   h: 120, k: 0.45 },
  { id: "mustard", name: "Mustard", h: 95,  k: 1 },
  { id: "orange",  name: "Orange",  h: 50,  k: 1 },
  { id: "brown",   name: "Brown",   h: 50,  k: 0.4 },
  { id: "rose",    name: "Rose",    h: 10,  k: 0.9 },
  { id: "mauve",   name: "Mauve",   h: 355, k: 0.35 },
  { id: "magenta", name: "Magenta", h: 340, k: 1 },
  { id: "violet",  name: "Violet",  h: 290, k: 1 },
];

const DEFAULT_SETTINGS = {
  enabled: true,
  mode: "device",      // "light" | "dark" | "device"
  preset: "blue",      // a preset id, or "custom"
  hue: 230,            // custom hue
  strength: 1,         // custom colour strength (0-1)
  customColor: false,  // use one exact colour (customHex) instead of a preset
  customHex: "#0B1A3A",
  gradient: false,     // two-colour gradient behind the tab bar and toolbars
  hue2: 320,           // the gradient's second hue
  gradType: "radial",  // "radial" | "linear"
  gradPos: "top-left", // where the first colour sits (a 3x3 position)
};

// Gradient positions: CSS position for radial, and the side the first colour
// sits on for linear (the gradient runs away from it)
const GRAD_POSITIONS = {
  "top-left":     { at: "0% 0%",     to: "to bottom right" },
  "top":          { at: "50% 0%",    to: "to bottom" },
  "top-right":    { at: "100% 0%",   to: "to bottom left" },
  "left":         { at: "0% 50%",    to: "to right" },
  "center":       { at: "50% 50%",   to: null },
  "right":        { at: "100% 50%",  to: "to left" },
  "bottom-left":  { at: "0% 100%",   to: "to top right" },
  "bottom":       { at: "50% 100%",  to: "to top" },
  "bottom-right": { at: "100% 100%", to: "to top left" },
};

// ── OKLCH → sRGB hex, reducing chroma until the colour fits sRGB ──
function oklchToRgb(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}
function inGamut(rgb) {
  return rgb.every(v => v >= -0.0001 && v <= 1.0001);
}
function toSrgbByte(v) {
  v = Math.min(1, Math.max(0, v));
  const e = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(e * 255);
}
function oklch(L, C, h, alpha) {
  let rgb = oklchToRgb(L, C, h);
  for (let c = C; !inGamut(rgb) && c > 0; c -= 0.002) {
    rgb = oklchToRgb(L, c, h);
  }
  const [r, g, b] = rgb.map(toSrgbByte);
  if (alpha !== undefined && alpha < 1) {
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return "#" + [r, g, b].map(n => n.toString(16).padStart(2, "0")).join("");
}

// Chrome mode: your userContent.css widens this probe element on extension
// pages while userChrome.ui-chrome-mode is on (an extension can't read
// about:config itself, but a user style sheet can).
function chromeModeOn() {
  let probe = document.getElementById("heliumfox-style-probe");
  if (!probe) {
    probe = document.createElement("div");
    probe.id = "heliumfox-style-probe";
    probe.style.cssText = "position:absolute;width:1px;height:0;visibility:hidden;pointer-events:none";
    (document.body || document.documentElement).append(probe);
  }
  return getComputedStyle(probe).width === "2px";
}
const STYLE_NAMES = { helium: "HeliumFox Colors", chrome: "ChromeFox Colors" };

// The hue and strength a set of settings stands for
function hueOf(settings) {
  if (settings.preset === "custom") {
    return { h: settings.hue, k: 1 };
  }
  const p = PRESETS.find(x => x.id === settings.preset) || PRESETS[1];
  return { h: p.h, k: p.k };
}

// ── The palette: every surface's colour for one hue, light or dark ──
// L = lightness (0-1), c = chroma at full strength (scaled by k).
// style "helium": Helium's look. style "chrome": Chrome's paler look (used
// while your userChrome's chrome mode is on), measured from Chrome's own
// generated themes: less colour in the surfaces (nudged up a touch, ~10%,
// from the measured values), a lighter toolbar, and a pastel accent.
function paletteSpec(dark, style) {
  const c = (L, C) => [L, C];
  if (style === "chrome") {
    if (dark) {
      return {
        frame:        c(0.263, 0.035),   // tab bar
        frameInactive:c(0.245, 0.031),
        toolbar:      c(0.364, 0.037),   // nav bar and selected tab
        field:        c(0.289, 0.036),   // address bar
        fieldBorder:  c(0.40,  0.036),
        text:         c(0.913, 0.016),
        textDim:      c(0.70,  0.020),
        accent:       c(0.836, 0.112),   // pastel, like Chrome's
        accentText:   c(0.26,  0.050),
        popup:        c(0.30,  0.036),
        popupBorder:  c(0.40,  0.036),
        popupHover:   c(0.40,  0.039),
        sidebar:      c(0.289, 0.036),
        sidebarBorder:c(0.245, 0.031),
        ntp:          c(0.263, 0.035),   // new tab: the tab bar colour
        ntpCard:      c(0.364, 0.038),
        separator:    c(0.46,  0.030),
        hover:        "rgba(255, 255, 255, 0.08)",
        active:       "rgba(255, 255, 255, 0.14)",
        dark: true,
      };
    }
    return {
      frame:        c(0.915, 0.031),
      frameInactive:c(0.935, 0.022),
      toolbar:      c(0.985, 0.008),
      field:        c(0.945, 0.020),
      fieldBorder:  c(0.88,  0.020),
      text:         c(0.24,  0.020),
      textDim:      c(0.46,  0.020),
      accent:       c(0.50,  0.120),
      accentText:   "#ffffff",
      popup:        c(0.985, 0.008),
      popupBorder:  c(0.89,  0.018),
      popupHover:   c(0.935, 0.022),
      sidebar:      c(0.955, 0.018),
      sidebarBorder:c(0.89,  0.020),
      ntp:          c(0.915, 0.031),
      ntpCard:      c(0.985, 0.008),
      separator:    c(0.80,  0.020),
      hover:        "rgba(0, 0, 0, 0.06)",
      active:       "rgba(0, 0, 0, 0.11)",
      dark: false,
    };
  }
  if (dark) {
    return {
      frame:        c(0.235, 0.045),   // tab bar
      frameInactive:c(0.215, 0.035),
      toolbar:      c(0.295, 0.050),   // nav bar and selected tab
      field:        c(0.205, 0.040),   // address bar
      fieldBorder:  c(0.34,  0.045),
      text:         c(0.94,  0.025),
      textDim:      c(0.74,  0.030),
      accent:       c(0.76,  0.120),
      accentText:   c(0.20,  0.040),
      popup:        c(0.255, 0.045),
      popupBorder:  c(0.34,  0.045),
      popupHover:   c(0.335, 0.050),
      sidebar:      c(0.235, 0.045),
      sidebarBorder:c(0.20,  0.040),
      ntp:          c(0.235, 0.045),   // new tab: the tab bar colour
      ntpCard:      c(0.295, 0.050),
      separator:    c(0.42,  0.045),
      hover:        "rgba(255, 255, 255, 0.10)",
      active:       "rgba(255, 255, 255, 0.17)",
      dark: true,
    };
  }
  return {
    frame:        c(0.905, 0.040),
    frameInactive:c(0.925, 0.030),
    toolbar:      c(0.975, 0.015),
    field:        c(0.935, 0.025),
    fieldBorder:  c(0.86,  0.030),
    text:         c(0.25,  0.040),
    textDim:      c(0.45,  0.040),
    accent:       c(0.52,  0.150),
    accentText:   "#ffffff",
    popup:        c(0.985, 0.010),
    popupBorder:  c(0.88,  0.025),
    popupHover:   c(0.93,  0.030),
    sidebar:      c(0.95,  0.025),
    sidebarBorder:c(0.88,  0.030),
    ntp:          c(0.905, 0.040),     // new tab: the tab bar colour
    ntpCard:      c(0.985, 0.010),
    separator:    c(0.78,  0.030),
    hover:        "rgba(0, 0, 0, 0.07)",
    active:       "rgba(0, 0, 0, 0.13)",
    dark: false,
  };
}

// ── Vibrancy ──
// The most colourful point of a hue (the lightness where sRGB allows the
// most chroma). At full vibrancy the tab bar lands exactly on it: for hue 29
// that's #FF0000.
const cuspCache = new Map();
function maxChroma(L, h) {
  let lo = 0, hi = 0.4;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (inGamut(oklchToRgb(L, m, h))) lo = m; else hi = m;
  }
  return lo;
}
function cusp(h) {
  const key = Math.round(h * 10);
  if (!cuspCache.has(key)) {
    let best = [0.6, 0];
    for (let L = 0.3; L <= 0.97; L += 0.004) {
      const c = maxChroma(L, h);
      if (c > best[1]) best = [L, c];
    }
    cuspCache.set(key, best);
  }
  return cuspCache.get(key);
}
const lerp = (a, b, t) => a + (b - a) * t;
function rgbOf(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}
function mixHex(a, b, t) {
  const x = rgbOf(a), y = rgbOf(b);
  return "#" + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, "0")).join("");
}
function luminance(hex) {
  const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = rgbOf(hex).map(f);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const x = luminance(a) + 0.05, y = luminance(b) + 0.05;
  return Math.max(x, y) / Math.min(x, y);
}

// Where each surface heads as vibrancy goes up: [lightness, chroma, how far]
// from the hue's most colourful point (Lc, Cc). The toolbar sits a little
// lighter than the tab bar, the address bar a little darker (lighter in light
// mode), and menus and the sidebar only go three quarters of the way.
const VIBRANT_TARGETS = {
  frame:         (Lc, Cc) => [Lc, Cc, 1],
  frameInactive: (Lc, Cc) => [Lc - 0.03, Cc * 0.9, 1],
  toolbar:       (Lc, Cc) => [Math.min(Lc + 0.07, 0.97), Cc * 0.85, 1],
  field:         (Lc, Cc, dark) => dark ? [Math.max(Lc - 0.13, 0.2), Cc * 0.8, 1] : [Math.min(Lc + 0.16, 0.97), Cc * 0.6, 1],
  popup:         (Lc, Cc, dark) => [dark ? Math.max(Lc - 0.05, 0.2) : Math.min(Lc + 0.1, 0.97), Cc * 0.7, 0.75],
  sidebar:       (Lc, Cc) => [Lc, Cc, 0.75],
  ntp:           (Lc, Cc) => [Lc, Cc, 1],
  ntpCard:       (Lc, Cc) => [Math.min(Lc + 0.07, 0.97), Cc * 0.85, 1],
};

// The palette for one hue. k = colour strength of the preset; vib = the
// vibrancy setting (-100..100, 0 = the normal look).
function palette(h, k, dark, style = "helium", vib = 0) {
  const spec = paletteSpec(dark, style);
  const kk = vib < 0 ? k * (1 + vib / 100) : k;
  const t = vib > 0 ? vib / 100 : 0;
  const [Lc, Cc] = cusp(h);
  const p = {};
  for (const [key, v] of Object.entries(spec)) {
    if (!Array.isArray(v)) { p[key] = v; continue; }
    let [L, C] = v;
    C *= kk;
    const target = VIBRANT_TARGETS[key];
    if (t > 0 && target) {
      const [tl, tc, w] = target(Lc, Cc, dark);
      L = lerp(L, tl, t * w);
      C = lerp(C, tc, t * w);
    }
    p[key] = oklch(L, C, h);
  }
  for (const s of ["frame", "toolbar", "field", "popup", "sidebar", "ntp"]) {
    p[s + "Text"] = p.text;
  }
  if (t > 0) {
    // Text on each surface: near-white or near-black, whichever reads better
    const light = oklch(0.97, 0.01 * kk, h), deep = oklch(0.2, 0.03 * kk, h);
    const pick = bg => (contrast(bg, light) >= contrast(bg, deep) ? light : deep);
    for (const s of ["frame", "toolbar", "field", "popup", "sidebar", "ntp"]) {
      p[s + "Text"] = pick(p[s]);
    }
    p.text = p.sidebarText;
    p.textDim = mixHex(p.sidebarText, p.sidebar, 0.22);
    p.popupBorder = mixHex(p.popup, p.popupText, 0.2);
    p.popupHover = mixHex(p.popup, p.popupText, 0.12);
    p.fieldBorder = mixHex(p.field, p.fieldText, 0.2);
    p.separator = mixHex(p.frame, p.frameText, 0.3);
    p.sidebarBorder = mixHex(p.sidebar, "#000000", 0.2);
    // Past a third of the way the accent becomes the toolbar's text colour,
    // so it still stands out on bright surfaces
    if (t > 0.35) {
      p.accent = p.toolbarText;
      p.accentText = p.toolbarText === light ? deep : light;
    }
    const darkText = p.toolbarText === deep;
    p.hover = darkText ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.12)";
    p.active = darkText ? "rgba(0, 0, 0, 0.15)" : "rgba(255, 255, 255, 0.2)";
  }
  p.dark = dark;
  return p;
}

// ── Custom colour: one exact colour becomes the tab bar; everything else
// is worked out from it, and it decides light or dark by itself ──
function hexToOklch(hex) {
  const v = rgbOf(hex).map(c => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * v[0] + 0.5363325363 * v[1] + 0.0514459929 * v[2]);
  const m = Math.cbrt(0.2119034982 * v[0] + 0.6806995451 * v[1] + 0.1073969566 * v[2]);
  const s = Math.cbrt(0.0883024619 * v[0] + 0.2817188376 * v[1] + 0.6299787005 * v[2]);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
function isHex(value) {
  return /^#[0-9a-f]{6}$/i.test(value || "");
}

// How vivid a custom colour's accent is: 0 = the older pale accent,
// 1 = as colourful as your colour (at the lightness that just stands out
// from the toolbar), 0.5 = halfway
const ACCENT_VIVIDNESS = 0.5;

// Chrome mode, dark custom colours: how far below chrome mode's own themes
// the nav bar, address bar, menus and sidebar may go. 0 = never darker than
// theirs (nav bar 0.364 lightness); 0.04 = down to 0.324. Higher = darker
// nav bar on very dark colours. Colours lighter than that floor aren't
// affected: their surfaces keep the same step above the tab bar.
const CHROME_FLOOR_DROP = 0.04;

function paletteFromColor(hex, style = "helium") {
  hex = hex.toLowerCase();
  const [L, C, h] = hexToOklch(hex);
  const dark = luminance(hex) < 0.18;
  const p = {
    frame: hex,
    frameInactive: oklch(dark ? Math.max(L - 0.02, 0) : Math.min(L + 0.02, 1), C * 0.9, h),
    // Toolbar a step lighter; address bar a step darker on dark colours,
    // lighter on light ones; menus close to the tab bar
    toolbar: oklch(Math.min(L + 0.06, 0.99), C * (dark ? 1.05 : 0.5), h),
    field: oklch(dark ? Math.max(L - 0.03, 0.05) : Math.min(L + 0.09, 0.995), C * (dark ? 0.9 : 0.35), h),
    popup: oklch(dark ? Math.min(L + 0.025, 0.99) : Math.min(L + 0.07, 0.995), C * (dark ? 1 : 0.4), h),
    sidebar: hex,
    ntp: hex,
  };
  if (style === "chrome") {
    // Chrome mode: the same steps as chrome mode's own themes, each surface
    // as much lighter than the tab bar as theirs are, and never darker than
    // theirs. So the darker your colour, the more the nav bar, selected tab,
    // address bar, menus and sidebar lift above it. Colour in the same
    // proportion to the tab bar as theirs (paler on light colours).
    const spec = paletteSpec(dark, "chrome");
    const [fL, fC] = spec.frame;
    const lift = key => {
      const [sL, sC] = spec[key];
      const floor = dark ? sL - CHROME_FLOOR_DROP : sL;
      return oklch(Math.min(Math.max(L + (sL - fL), floor), 0.995), C * (sC / fC), h);
    };
    for (const key of ["toolbar", "field", "popup", "sidebar"]) p[key] = lift(key);
  }
  p.ntpCard = p.toolbar;
  const light = "#fafafa", deep = oklch(0.2, Math.min(C, 0.03), h);
  const pick = bg => (contrast(bg, light) >= contrast(bg, deep) ? light : deep);
  for (const s of ["frame", "toolbar", "field", "popup", "sidebar", "ntp"]) {
    p[s + "Text"] = pick(p[s]);
  }
  p.text = p.sidebarText;
  p.textDim = mixHex(p.sidebarText, p.sidebar, 0.22);
  // Accent (focus ring, selected text, highlights): as colourful as your
  // colour is for its lightness, at the lightness nearest mid-grey that
  // still stands out 3:1 from the toolbar (lighter on dark colours, deeper
  // on light ones). Mid lightness is where most hues can be most colourful,
  // so a vivid pick gets a vivid ring instead of a pastel one. Starting
  // near the middle keeps greens and yellows from going neon, and greys
  // get a grey ring.
  const vivid = C < 0.008 ? 0 : Math.min(1, C / Math.max(maxChroma(L, h), 1e-6));
  const accentAt = l => oklch(l, vivid * maxChroma(l, h), h);
  p.accent = null;
  for (let i = 0; i <= 85; i++) {
    const l = dark ? 0.5 + i * 0.005 : Math.max(0.62 - i * 0.005, 0.2);
    const a = accentAt(l);
    if (contrast(a, p.toolbar) >= 3) { p.accent = a; break; }
  }
  if (!p.accent) p.accent = p.toolbarText;
  // Blended toward the older, paler accent (a light pastel on dark colours,
  // a mid tone on light ones) by ACCENT_VIVIDNESS, in lightness and colour
  if (ACCENT_VIVIDNESS < 1 && p.accent !== p.toolbarText) {
    const pale = oklch(dark ? 0.78 : 0.5,
      vivid ? Math.max(Math.min(C * (dark ? 1.3 : 1.2), dark ? 0.15 : 0.17), dark ? 0.06 : 0.08) : 0, h);
    const [La, Ca] = hexToOklch(p.accent), [Lp, Cp] = hexToOklch(pale);
    const blend = oklch(lerp(Lp, La, ACCENT_VIVIDNESS), lerp(Cp, Ca, ACCENT_VIVIDNESS), h);
    if (contrast(blend, p.toolbar) >= 2.2) p.accent = blend;
  }
  p.accentText = pick(p.accent);
  p.popupBorder = mixHex(p.popup, p.popupText, 0.2);
  p.popupHover = mixHex(p.popup, p.popupText, 0.12);
  p.fieldBorder = mixHex(p.field, p.fieldText, 0.2);
  p.separator = mixHex(p.frame, p.frameText, 0.3);
  p.sidebarBorder = mixHex(p.sidebar, "#000000", 0.2);
  const darkText = p.toolbarText === deep;
  p.hover = darkText ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.12)";
  p.active = darkText ? "rgba(0, 0, 0, 0.15)" : "rgba(255, 255, 255, 0.2)";
  p.dark = dark;
  return p;
}

// The palette for the current settings: the custom colour if it's on,
// otherwise the chosen preset or hue
function currentPalette(settings, dark, style) {
  if (settings.customColor && isHex(settings.customHex)) {
    return paletteFromColor(settings.customHex, style);
  }
  const { h, k } = hueOf(settings);
  return palette(h, k, dark, style);
}

// ── Gradient: two hues at the tab bar's lightness, a bit more colourful
// than the flat tab bar so the blend shows. The first colour keeps the
// preset's strength; the second always gets full strength, so it still
// shows with Grey (strength 0) and the muted presets ──
function gradientFor(settings, dark, style = "helium") {
  // Not in chrome mode (Chrome's themes are flat), and not with a custom
  // colour (that's one exact colour)
  if (!settings.gradient || settings.customColor || style === "chrome") return null;
  const { h, k } = hueOf(settings);
  const L = dark ? 0.30 : 0.89;
  const fullC = dark ? 0.075 : 0.055;
  const c1 = oklch(L, fullC * k, h);
  const c2 = oklch(L, fullC, settings.hue2);
  const pos = GRAD_POSITIONS[settings.gradPos] || GRAD_POSITIONS["top-left"];
  if (settings.gradType === "linear" && pos.to) {
    return { css: `linear-gradient(${pos.to}, ${c1}, ${c2})`, fn: "linear-gradient", args: `${pos.to}, ${c1}, ${c2}` };
  }
  const args = `farthest-corner at ${pos.at}, ${c1}, ${c2}`;
  return { css: `radial-gradient(${args})`, fn: "radial-gradient", args };
}

// ── The Firefox theme built from a palette ──
// colorScheme: "light", "dark" or "system" (Device mode).
// gradient: from gradientFor(), or null for flat colours.
function buildTheme(p, colorScheme, gradient = null) {
  const theme = buildFlatTheme(p, colorScheme);
  if (gradient) {
    // Behind the tab bar and the toolbars, like Nova's own gradient themes;
    // the toolbars turn see-through so it shows through them too
    theme.images = { additional_backgrounds: [{ [gradient.fn]: gradient.args }] };
    Object.assign(theme.properties, {
      backgrounds_area: "top_toolbars",
      additional_backgrounds_alignment: ["left top"],
      additional_backgrounds_tiling: ["no-repeat"],
      additional_backgrounds_size: ["100% 100%"],
    });
    const glass = p.dark ? "rgba(255, 255, 255, 0.07)" : "rgba(255, 255, 255, 0.45)";
    theme.colors.toolbar = glass;
    theme.colors.tab_selected = glass;
  }
  return theme;
}

function buildFlatTheme(p, colorScheme) {
  return {
    colors: {
      frame: p.frame,
      frame_inactive: p.frameInactive,
      tab_background_text: p.frameText,
      tab_text: p.toolbarText,
      tab_selected: p.toolbar,
      tab_line: p.accent,
      tab_loading: p.accent,
      tab_background_separator: p.separator,
      toolbar: p.toolbar,
      toolbar_text: p.toolbarText,
      bookmark_text: p.toolbarText,
      icons: p.toolbarText,
      icons_attention: p.accent,
      toolbar_top_separator: "transparent",
      toolbar_bottom_separator: p.sidebarBorder,
      toolbar_vertical_separator: p.separator,
      button_background_hover: p.hover,
      button_background_active: p.active,
      toolbar_field: p.field,
      toolbar_field_text: p.fieldText,
      toolbar_field_border: "transparent",
      toolbar_field_focus: p.field,
      toolbar_field_text_focus: p.fieldText,
      toolbar_field_border_focus: p.accent,
      toolbar_field_highlight: p.accent,
      toolbar_field_highlight_text: p.accentText,
      toolbar_field_separator: p.separator,
      popup: p.popup,
      popup_text: p.popupText,
      popup_border: p.popupBorder,
      popup_highlight: p.popupHover,
      popup_highlight_text: p.popupText,
      sidebar: p.sidebar,
      sidebar_text: p.sidebarText,
      sidebar_border: p.sidebarBorder,
      sidebar_highlight: p.accent,
      sidebar_highlight_text: p.accentText,
      ntp_background: p.ntp,
      ntp_card_background: p.ntpCard,
      ntp_text: p.ntpText,
    },
    properties: {
      color_scheme: colorScheme,
      content_color_scheme: colorScheme,
    },
  };
}
