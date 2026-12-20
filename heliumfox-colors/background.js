// HeliumFox Colors: applies the chosen colours as Firefox's theme, at startup
// and whenever they change, and brings back your own theme when they're
// switched off.

"use strict";

const STYLE_NAMES = { helium: "HeliumFox Colors", chrome: "ChromeFox Colors" };
let settings = { ...DEFAULT_SETTINGS };
let style = "helium"; // or "chrome" while userChrome's chrome mode is on

// Every theme change goes through this queue: one at a time, in order, each
// reading the latest settings when its turn comes. So an older change can't
// land after a newer one, or after the colours were switched off.
let applying = Promise.resolve();
function queue(job) {
  applying = applying.then(job, job);
  return applying;
}
// An apply that's still waiting its turn will read the latest settings
// anyway, so a second one queued behind it would only repeat it
let applyWaiting = false;
function apply() {
  if (applyWaiting) return applying;
  applyWaiting = true;
  return queue(() => {
    applyWaiting = false;
    return applyNow();
  });
}

async function applyNow() {
  // Off: nothing to do (theme.reset() at startup would replace your own
  // theme with Firefox's default one)
  if (!settings.enabled) return;
  const dark = isDarkFor(settings);
  // Device mode follows the system through color_scheme "system". A custom
  // colour is light or dark by itself.
  const scheme = settings.mode === "device" && !settings.customColor ? "system" : dark ? "dark" : "light";
  const p = currentPalette(settings, dark, style);
  await browser.theme.update(buildTheme(p, scheme, gradientFor(settings, dark, style)));
}

// Colours switched off. Firefox's theme.reset() always goes back to the
// default theme, even when another one is selected in Add-ons (it stays
// selected there, just not shown). So note the selected theme first, reset,
// then switch that theme off and on again to bring it back. If the colours
// are switched back on part way, stop: the apply queued after this puts
// them back.
async function restoreTheme() {
  let selected = null;
  try {
    const all = await browser.management.getAll();
    selected = all.find(a => a.type === "theme" && a.enabled && a.id !== browser.runtime.id)?.id;
  } catch (e) {
    // No add-on list: Firefox's default theme it is
  }
  if (settings.enabled) return;
  await browser.theme.reset();
  if (settings.enabled || !selected || selected === "default-theme@mozilla.org") return;
  try {
    await browser.management.setEnabled(selected, false);
    await browser.management.setEnabled(selected, true);
  } catch (e) {
    console.warn("HeliumFox Colors: couldn't bring back your theme", e);
  }
}

// Chrome mode on or off: Chrome's paler colours and the ChromeFox name
function setStyle(now) {
  style = now;
  for (const action of [browser.sidebarAction, browser.browserAction]) {
    action.setTitle({ title: STYLE_NAMES[style] });
  }
}

async function start() {
  settings = await readSettings();
  setStyle(currentStyle());
  await apply();
  // An extension isn't told when an about:config pref changes, so look
  // every 2 seconds (a cheap style check)
  setInterval(() => {
    const now = currentStyle();
    if (now === style) return;
    setStyle(now);
    apply();
  }, 2000);
}

// The change carries the new values, so there's no need to read storage
// again. A removed key goes back to its default.
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  for (const [key, { newValue }] of Object.entries(changes)) {
    settings[key] = newValue === undefined ? DEFAULT_SETTINGS[key] : newValue;
  }
  const off = changes.enabled && changes.enabled.newValue === false && changes.enabled.oldValue !== false;
  if (off) queue(restoreTheme);
  else apply();
});

// Device mode: the system switched between light and dark
darkQuery.addEventListener("change", () => {
  if (settings.mode === "device") apply();
});

// Toolbar button: open or close the sidebar panel
browser.browserAction.onClicked.addListener(() => {
  browser.sidebarAction.toggle();
});

start();
