// HeliumFox Colors: applies the chosen colours as Firefox's theme, at startup
// and whenever they change.

"use strict";

// Light or dark. In Device mode the theme is applied with color_scheme
// "system", which makes this follow Windows' own setting.
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
let settings = { ...DEFAULT_SETTINGS };
let style = "helium"; // or "chrome" while userChrome's chrome mode is on

async function loadSettings() {
  settings = { ...DEFAULT_SETTINGS, ...(await browser.storage.local.get()) };
}

function wantsDark() {
  if (settings.mode === "dark") return true;
  if (settings.mode === "light") return false;
  return darkQuery.matches;
}

// One apply at a time, in order, each reading the latest settings. So an
// older apply can't land after a newer one, or after colours were switched
// off (each one checks settings.enabled when its turn comes).
let applying = Promise.resolve();
function apply() {
  applying = applying.then(applyNow, applyNow);
  return applying;
}

async function applyNow() {
  // Off: nothing to do here. The sidebar's switch removes our colours and
  // brings back your selected theme (theme.reset() alone would go to
  // Firefox's default theme, and calling it at startup would too)
  if (!settings.enabled) return;
  let dark = wantsDark();
  const p = currentPalette(settings, dark, style);
  let scheme = settings.mode === "device" ? "system" : dark ? "dark" : "light";
  if (settings.customColor) {
    // A custom colour is light or dark by itself
    dark = p.dark;
    scheme = dark ? "dark" : "light";
  }
  await browser.theme.update(buildTheme(p, scheme, gradientFor(settings, dark, style)));
}

// Chrome mode on or off: Chrome's paler colours and the ChromeFox name
async function checkStyle() {
  const now = chromeModeOn() ? "chrome" : "helium";
  if (now === style) return;
  style = now;
  browser.sidebarAction.setTitle({ title: STYLE_NAMES[style] });
  browser.browserAction.setTitle({ title: STYLE_NAMES[style] });
  await apply();
}

async function start() {
  await loadSettings();
  style = chromeModeOn() ? "chrome" : "helium";
  browser.sidebarAction.setTitle({ title: STYLE_NAMES[style] });
  browser.browserAction.setTitle({ title: STYLE_NAMES[style] });
  await apply();
  // An extension isn't told when an about:config pref changes, so look
  // every 2 seconds (a cheap style check)
  setInterval(checkStyle, 2000);
}

browser.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local") return;
  await loadSettings();
  await apply();
});

// Device mode: Windows switched between light and dark
darkQuery.addEventListener("change", () => {
  if (settings.mode === "device") apply();
});

// Toolbar button: open or close the sidebar panel
browser.browserAction.onClicked.addListener(() => {
  browser.sidebarAction.toggle();
});

start();
