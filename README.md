# HeliumFox Colors

A Firefox sidebar add-on that colours the whole browser from one colour, the
way Helium and Chrome do. Pick a preset or any colour you like, and Firefox
gets a matching theme for the tab bar, toolbars, address bar, menus, sidebar
and new tab page. You can add a two-colour gradient too.

| HeliumFox | ChromeFox |
|---|---|
| <img src="docs/screenshots/heliumfox-firefox.png" width="420" alt="Firefox in the HeliumFox look: a dark blue gradient behind the tab bar and toolbars"> | <img src="docs/screenshots/chromefox-firefox.png" width="420" alt="Firefox in the ChromeFox look: a flat dark teal tab bar with Chrome-style tabs and a lighter toolbar"> |
| <img src="docs/screenshots/heliumfox-sidebar.png" width="320" alt="The HeliumFox Colors sidebar in dark mode, with the Custom hue slider, Custom colour off and the Gradient card open"> | <img src="docs/screenshots/chromefox-sidebar.png" width="320" alt="The ChromeFox Colors sidebar in dark mode, with the Custom colour picker open on #08213A"> |

## Features

- **14 presets**, from Grey and Slate to Teal, Mustard, Rose and Violet, plus a
  **Custom hue** slider (the last swatch, with the dropper).
- **Light, Dark or Device.** Device follows your system's light or dark setting.
- **Custom colour.** Pick any colour with the square and hue strip, or type a
  hex code. Your colour becomes the tab bar exactly. Everything else is worked
  out from it, and it decides light or dark by itself.
- **Gradient.** Pick a second colour, Radial or Linear, and which corner or
  side the first colour starts from. The gradient sits behind the tab bar and
  toolbars.
- **The sidebar wears your colours**, so you can see the result as you pick.
- **Turn it off and your old theme comes back.** Switch off "Use these colours"
  and Firefox goes back to the theme you had selected in Add-ons.
- **ChromeFox mode** (optional): Chrome's paler look. See
  [ChromeFox mode](#chromefox-mode-optional) below.

## Install

You need Firefox 142 or newer.

### Install it

The add-on is signed by Mozilla, so it works in normal Firefox and stays
installed.

1. Download
   [`heliumfox-colors-1.22.xpi`](https://github.com/kbc8090/HeliumFox-Colors/raw/main/heliumfox-colors-1.22.xpi).
   If Firefox offers to install it straight away, accept and you're done.
2. In `about:addons`, click the gear, then **Install Add-on From File…**, and
   choose the file.

The sidebar opens by itself. After that, the add-on's toolbar button opens
and closes it. You'll find the button in the Extensions menu (the puzzle
piece), where you can pin it to the toolbar.

It doesn't update by itself. For a newer version, install the new file the same
way. Your colours are kept.

### Run it from the source

For trying out your own changes:

1. Download this repository (**Code → Download ZIP**) and unzip it, or clone it.
2. In Firefox, go to `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and choose
   `heliumfox-colors/manifest.json`.

Firefox removes a temporary add-on when it closes, so you'll need to load it
again next time. To keep a changed version installed, sign it yourself as an
unlisted add-on with
[`web-ext sign`](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/#web-ext-sign),
under an add-on ID of your own.

## ChromeFox mode (optional)

HeliumFox Colors has a second look called **ChromeFox Colors**. It's made for
a `userChrome.css` that restyles Firefox like Chrome. It uses colours
measured from Chrome's own generated themes: paler surfaces, a lighter
toolbar and a pastel accent. It doesn't do gradients, since Chrome's themes
are flat, so the Gradient card is hidden. The sidebar and toolbar button are
renamed ChromeFox Colors.

ChromeFox mode turns on when the `about:config` pref
`userChrome.ui-chrome-mode` is `true` and `userChrome.ui-helium-mode` isn't.
An add-on can't read `about:config`, but a user style sheet can, so a small
rule in `userContent.css` passes the pref along:

1. In `about:config`, set `toolkit.legacyUserProfileCustomizations.stylesheets`
   to `true`.
2. Open your profile folder (`about:support` → **Profile Folder → Open
   Folder**), and make a `chrome` folder in it if there isn't one.
3. Add this to `chrome/userContent.css`:

   ```css
   /* Tells HeliumFox Colors when chrome mode is on (and Helium mode is off) */
   @-moz-document url-prefix("moz-extension://") {
     @media -moz-pref("userChrome.ui-chrome-mode") {
       @media not -moz-pref("userChrome.ui-helium-mode") {
         #heliumfox-style-probe {
           width: 2px !important;
         }
       }
     }
   }
   ```

4. Restart Firefox. Then create the `userChrome.ui-chrome-mode` pref in
   `about:config` (Boolean) and set it to `true`.

The add-on checks for chrome mode every 2 seconds, so after this first set-up
you can flip the pref without restarting. You don't need a `userChrome.css`
at all if you only want the ChromeFox colours.

## How the colours are made

- **Presets** are a hue and a colour strength. Each surface (tab bar, toolbar,
  address bar, menus, sidebar, new tab page) has its own lightness and amount
  of colour, measured from Helium's themes (or Chrome's, in ChromeFox mode).
  The maths is done in [OKLCH](https://oklch.com), so every hue comes out
  equally light. A colour too vivid for the screen loses a little colour until
  it fits.
- **Custom colours** are used as-is for the tab bar. The add-on decides light
  or dark from how bright your colour is: anything darker than 18% luminance
  counts as dark. The toolbar, address bar and menus are steps above or below
  your colour. Text on each surface is near-white or near-black, whichever
  reads better.
- **The accent** (address bar focus ring, selected text, sidebar highlight) for
  a custom colour is about as colourful as your colour. It sits at the
  lightness nearest mid-grey that still stands out 3:1 from the toolbar, then
  it's blended halfway with a paler accent so it doesn't turn neon. Greys get
  a grey accent.
- **Gradients** blend your hue and the second hue at the tab bar's lightness.
  They're drawn with Firefox's own theme images, behind the tab bar and
  toolbars, and the toolbars become see-through so the gradient shows
  through them.

## Permissions

- **theme**: to apply the colours.
- **storage**: to remember your choices. They're kept on this computer only.
- **management**: only used when you switch the colours off. It finds the
  theme you had selected in Add-ons and turns it back on, because Firefox's
  `theme.reset()` always goes to the default theme.

The add-on collects no data and makes no network requests.

## Project files

The signed add-on is `heliumfox-colors-1.22.xpi`. Its source is in
[`heliumfox-colors/`](heliumfox-colors):

| File | What it does |
|---|---|
| `manifest.json` | The add-on's details and permissions |
| `colors.js` | The presets, the colour maths, and building the Firefox theme. Shared by the background script and the sidebar |
| `background.js` | Applies the theme at startup and whenever your choices change, and checks for ChromeFox mode |
| `sidebar.html`, `sidebar.css`, `sidebar.js` | The sidebar panel |
| `icons/icon.svg` | The icon |

## Development

There's no build step. From the repository folder:

```bash
cd heliumfox-colors
```

Check each script for syntax errors:

```bash
for f in *.js; do node --check "$f"; done
```

Run Mozilla's linter. It should report 0 errors and 0 warnings:

```bash
npx web-ext lint
```

Open a fresh Firefox with the add-on loaded (needs Firefox installed):

```bash
npx web-ext run
```

Make an installable zip in `web-ext-artifacts/`:

```bash
npx web-ext build
```

Bump `version` in `manifest.json` for each release, then replace the signed
`.xpi` and its name in this README.

## Limits

- It can only colour what a Firefox theme can. Things like hover effects and
  the shape of panels need a `userChrome.css`.
- Built and tested on Firefox 161 on Windows 10.
- Bringing back your old theme when you switch the colours off hasn't been
  tested with Firefox's Nova colour themes yet.
- Your choices aren't synced to your other computers.

## Credits

Inspired by how [Helium](https://github.com/imputnet/helium) and Google Chrome
build their colour themes from one colour. This project isn't affiliated with
Helium, Google or Mozilla.

## Licence

[MIT](LICENSE)
