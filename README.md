# RapidCase

**Live site: https://rapidcase.github.io/**

Design 3D-printable electronics enclosures in your browser. Set the size, pick a lid, add ports, vents, standoffs and labels, and download STL files that are ready to slice. Everything runs locally: there is no server and no account.

## Features

- **Enclosure**: length, width and height measured inside or outside, with wall, floor and lid thickness, corner radius and top/bottom chamfers.
- **Lids**: screw-on, snap-fit (optional pry slot on any wall), sliding (dovetail running to the open end, with an optional click-in detent) and hinged (optional click-shut snap and pry slot), each with its own settings.
- **Fastening**: self-tapping screws, heat-set inserts or nut traps in M2, M2.5, M3 and M4, for lid screws and PCB standoffs (set per standoff and per board). Lid nut traps can sit under the base or at the top of the posts for short screws.
- **Holes, ports and panel parts**: round and rectangular cutouts on any face (including the lid), from one list with an Add menu grouped into Ports (USB-C, Micro/Mini-USB, USB-A/B, HDMI standard/mini/micro, DC barrel jacks, Ethernet, SD, microSD, audio), Cable glands, Displays, Buttons, Switches and LEDs. Optional inside recess for displays and buttons.
- **Vents**: slots, round holes and hexagon patterns.
- **Standoffs and board presets**: custom standoffs and any number of board presets in one enclosure, each with its own position, height and screw type and size (self-tapping, heat-set insert or nut trap); boards also have their own rotation. Board presets (Arduino Uno, Mega and Nano, ESP32 dev boards including the ESP32-C3 SuperMini, Raspberry Pi 3/4/5/Zero and Pico) place standoffs (or corner guides) and offer port cutouts that follow each board, and "Size the box to fit the boards" fits the box around all of them. Unverified board data is flagged in the interface. An optional **PCB test print** exports a thin open plate with just the standoffs, to check the fit with little filament.
- **Dividers**: internal walls running along X or Y, wall to wall or with a set length and position.
- **Mounting**: wall flanges (countersunk, recessed or plain screw holes, optionally slotted), keyholes with adjustable head clearance, and rubber feet recesses.
- **Text and logos**: embossed or engraved text in bundled open-source fonts (Roboto, Montserrat, Oswald, Roboto Mono, Allerta Stencil) or a simple built-in stroke font, and SVG logos.
- **Extras**: zip-tie anchors with adjustable height, battery compartments (AA, AAA, 18650, 9 V, coin cells and LiPo pouches), and a gasket groove with a matching printable gasket (TPU).
- **Viewer**: orbit/pan/zoom, an axis gimbal (click an axis to look along it), X/Y axis markers on the ground plane, assembled / exploded / side-by-side layouts, light and pure-black dark themes, and a measure tool that snaps to vertices, faces (with the gap between parallel faces) or centres (faces, holes and rounded edges, with their diameter).
- **Saving and export**: autosave in the browser, undo/redo (Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z), versioned JSON import/export, and STL (for printing) or STEP (for CAD) export as a ZIP with one file per part.

## Setup

You need [Node.js](https://nodejs.org/) 20 or newer.

```sh
npm install
npm run dev
```

Open the address it prints (normally http://localhost:5173).

Other commands:

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm run preview` | Serves the built `dist/` folder locally |
| `npm test` | Builds every lid type and many feature combinations, checks each exported STL is watertight and manifold, and reads STEP exports back with OpenCascade to check the solids |
| `npm run typecheck` | Type-checks only |

## Static hosting

`npm run build` produces a fully static site in `dist/`. Upload the contents of that folder to any static host. The build uses relative paths, so it also works from a sub-folder (for example `https://example.com/tools/rapidcase/`).

- **GitHub Pages**: push `dist/` to a `gh-pages` branch, or use a Pages workflow that runs `npm ci && npm run build` and publishes `dist/`.
- **Netlify / Cloudflare Pages / Vercel**: build command `npm run build`, output folder `dist`.
- **Any web server**: copy `dist/` into the web root. Make sure `.wasm` files are served as `application/wasm` (most servers already do).

The geometry engine is WebAssembly, so the page must be served over HTTP(S); opening `dist/index.html` straight from disk will not work.

## Using it

- The settings panel is on the left; the 3D preview updates automatically.
- Drag to orbit, right-drag to pan, scroll to zoom. **Reset view** fits the model. Toggle the base, lid, other parts and board preview, or turn on **Exploded** to lift the lid.
- Positions of holes, vents and labels are offsets from the centre of the face, as seen from outside. Standoffs, dividers and other internal parts use X/Y from the centre of the box.
- Problems that stop the model building appear in a red box (the last valid model stays visible); less serious issues are listed under **warnings**.
- **Export** opens a dialog where you pick STL or STEP and the parts to include. You get a ZIP with one file per part, each laid flat for printing (base upright, lid upside down, extra parts flat). STEP files contain proper solids with flat walls merged into single faces; curved surfaces stay faceted. Everything is in millimetres.
- **Measure**: turn it on, pick a snap mode, click two points. Esc clears the measurement, a second Esc leaves the tool.

## Project layout

```
src/
  geometry/      Solid modelling (no UI code). Runs in a Web Worker.
    build.ts       Assembles all features into parts
    lids.ts        Enclosure body and the four lid types
    cutouts.ts     Holes, ports and vents
    pcb.ts         Standoffs, board presets and dividers
    mounting.ts    Flanges, keyholes, feet
    extras.ts      Text, logos, zip ties, batteries, gasket
    fonts.ts       Outline fonts for text (opentype.js)
    faces.ts       Face coordinate frames
    constants.ts   Default clearance and other shared constants
    worker.ts      Web Worker entry
  data/          Presets: ports and panel parts, boards, fasteners, batteries, fonts
  model/         Config types, defaults, validation, units
  state/         Design store (undo/redo, autosave), worker client
  ui/            Settings panel and top bar
  viewer/        three.js preview and measure tool
tests/           Geometry and validation tests (Vitest)
```

## Adding presets

Presets are plain data, so adding one needs no other code changes:

- **Ports and panel parts**: add an entry to `src/data/cutoutPresets.ts`.
- **Boards**: add an entry to `src/data/boards.ts` with outline, holes, ports and which values you verified.
- **Screws**: `src/data/fasteners.ts`. **Batteries**: `src/data/batteries.ts`.
- **Fonts**: install the font's `@fontsource/...` package, add it to `src/data/fonts.ts` and its file URL to `src/geometry/fontUrls.ts`.

## Notes

- The **Support** button in the top bar links to Ko-fi. Set your page in `src/config.ts` (`KOFI_URL`).
- Visits are counted with [GoatCounter](https://www.goatcounter.com), which sets no cookies and collects no personal data. Set the site code in `src/config.ts` (`GOATCOUNTER_CODE`); leave it empty to turn counting off. Local development servers are never counted.

- All values are stored in millimetres; inches are only a display unit, so switching back and forth never changes a value.
- The fit clearance for mating parts (default 0.2 mm) is defined once in `src/geometry/constants.ts` and can be changed per design under Enclosure > Advanced.
- Text fonts are bundled from Fontsource packages and are open source (SIL Open Font License or Apache 2.0); their licence files are in `node_modules/@fontsource/*/LICENSE`. The built-in stroke font draws capitals only.
- Port, panel-part and some board dimensions are typical values. Measure your parts before printing a final enclosure, and print a test piece for snap fits (or use the PCB test print to check a board).

Built with React, TypeScript, Vite, three.js and [Manifold](https://github.com/elalish/manifold).
