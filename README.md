# DEEP EMPIRE

A mobile-first 3D island empire-building and strategy game that runs in the browser.
Build a city on your island, run an economy, research technology, raise an army, navy and air force,
and take the islands of three rival empires.

## Stack (and where it differs from the original brief)

| Area | Used |
|---|---|
| Language | TypeScript (strict) |
| 3D rendering | **A small custom WebGL 2 renderer with GLSL shaders (not Three.js)** |
| Bundler / dev server | **esbuild (not Vite)** |
| UI | HTML + CSS |
| Saves | IndexedDB, falling back to localStorage |
| Data | JSON files in `src/data` |
| Deployment | GitHub Actions to GitHub Pages |

Three.js and Vite could not be installed in the environment this project was built in, so neither is
used. There are no runtime dependencies. All models are procedural meshes and all sound is
synthesised, so there are no downloaded assets.

## Play without building

`play/index.html` is the complete game in one file (a build output, not the source).

1. Create a new **public** GitHub repository.
2. **Add file → Upload files**, choose `index.html` from the `play` folder, and commit.
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch**, pick `main` and `/ (root)`, then Save.
4. After a minute or two the game is at `https://YOUR-NAME.github.io/YOUR-REPO/`.

This works entirely from an Android phone. (Opening the file straight from the Downloads folder may or
may not work, depending on the browser.)

## Requirements for development

Node.js 20 or newer (22 recommended) and npm. A browser with WebGL 2 (current Chrome, Edge, Firefox, Safari).

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173  (rebuilds on change; reload the page)
```

`PORT=8080 npm run dev` changes the port. Edits to `index.html` or `public/` need a restart.

## Build and test

```bash
npm run check        # TypeScript type check
npm test             # automated tests (Node's test runner)
npm run build        # production build in dist/ plus play/index.html
npm run verify       # all three
```

Serve the build with any static server, for example `python3 -m http.server -d dist 8000`.

## Publish the full project with GitHub Actions

The included workflow `.github/workflows/deploy.yml` checks, tests, builds and deploys on every push to `main`.

### From a desktop

```bash
cd deep-empire
git init -b main
git add .
git commit -m "Deep Empire"
git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
git push -u origin main
```

Then open **Settings → Pages → Source** and choose **GitHub Actions**. Watch the **Actions** tab.
If the first run started before Pages was switched on, press **Re-run all jobs**.

### From an Android phone

The phone upload page cannot keep folder structure, so use GitHub Codespaces (free monthly quota):

1. In Chrome, create a new repository with **Add a README file** ticked.
2. **Add file → Upload files** and upload `DEEP_EMPIRE.zip` as it is. Commit.
3. **Code → Codespaces → Create codespace on main** (use "Desktop site" if the button is hidden).
4. In the codespace terminal:
   ```bash
   unzip -o DEEP_EMPIRE.zip
   cp -a deep-empire/. .
   rm -rf deep-empire DEEP_EMPIRE.zip
   git add -A && git commit -m "Add Deep Empire" && git push
   ```
5. **Settings → Pages → Source: GitHub Actions**, then check the **Actions** tab (re-run if needed).

### Base path

Asset URLs are relative (`./assets/...`) by default, so project pages, user pages and custom domains
all work without configuration. To force absolute URLs, set `BASE_PATH=/your-repo/` for the build, or
add a repository variable named `BASE_PATH`. The game has a single page and no routing.

## Controls

| Action | Touch | Mouse / keyboard |
|---|---|---|
| Move camera | One finger drag | Drag, or W A S D / arrows |
| Zoom | Pinch | Wheel, + / − |
| Rotate | Twist two fingers | Right-drag or Shift-drag, Q / E |
| Tilt | Slide two fingers up/down | Right-drag up/down |
| Select | Tap unit or building | Click |
| Select all of a type on screen | Double-tap a unit | Double-click |
| Move / attack | With units selected, tap ground / enemy | Click |
| Pick several units | **Add**, then tap units | same |
| Back / pause | ≡ button | Esc |
| Game speed / pause | Speed button (1×, 2×, 3×, pause) | same |

## How to play

1. Follow the objective in the lower-left corner. Open **Build**, choose a structure, tap the ground, **Confirm**.
2. Keep an eye on **energy**, **workers** (population) and **food**. Shortages slow production, shrink the
   population and weaken troops. Roads beside a building add 12% output.
3. Lumber Mills need nearby trees, Mines need hills, ports, derricks and batteries need the coast.
4. Build a **Research Center** and open **Research** to unlock buildings, units and upgrade levels.
5. A **Market** allows trading in the **Economy** panel.
6. Train troops at a **Military Base**, ships at a **Port** or **Shipyard**, aircraft at an **Airport**.
7. Invade: bring troops to the shore, select a **Landing Ship**, press **Load**, sail, press **Unload**.
   Destroy the enemy Command Center and towers, then keep ground troops there for 10 seconds.
8. **Win** by eliminating all rivals, or by holding 3 islands while every survivor is your ally.
   **Lose** if you hold no island.

Rivals may declare war after a grace period (Easy 12, Normal 8, Hard 5 minutes of game time) if
relations fall far enough. Gifts improve relations.

## Saving

Autosave every 30 seconds and when the tab is hidden, plus three manual slots. Saves are versioned and
checksummed; damaged saves are reported instead of loaded. They live in the browser, so clearing site
data deletes them. Settings are stored separately.

## Known limitations

- Rival empires fight the player and take unclaimed islands, but do not wage war on each other.
- The world is a fixed layout of six islands; their terrain changes with each new game.
- Unit limit: 40 per empire for training.
- Ground units cannot cross water without a Landing Ship or Transport Aircraft.
- Ships repair automatically when idle near a Port or Shipyard; there is no separate dock command.
- Combat is deliberately abstract.
- Automatic graphics quality only steps downward during a session.
- Not installable as an offline app (there is no service worker).

## Troubleshooting

| Problem | Try |
|---|---|
| "Does not support WebGL 2" | Update Chrome; make sure hardware acceleration is on. |
| Low frame rate | Settings → Graphics → Low; close other tabs; enable "Show performance info". |
| No sound | Tap the screen once (browsers require it), check Settings volumes and phone media volume. |
| Blank page on GitHub Pages | Pages source must match your method (branch for `play/`, GitHub Actions for the full project). |
| Actions deploy fails with "Pages not enabled" | Enable Pages (source: GitHub Actions), then re-run the job. |
| Old version shows after deploying | Hard-refresh or clear the site's cache. |
| Save will not store | Private browsing or full storage can block saves. |
| `npm install` fails | Check Node version (`node -v`) and network. |

## Project layout

```
index.html            page shell
src/main.ts           boot
src/core/             app controller, simulation step, state types, new game
src/terrain/ world/   island generation and world queries
src/rendering/        WebGL renderer, procedural models, particles
src/camera/           camera and touch/mouse input
src/buildings/ economy/ research/ missions/
src/military/ naval/ airforce/ combat/ ai/
src/ui/ save/ audio/ utils/ data/
shaders/              GLSL: terrain/objects, water, sky, particles
tests/                automated tests
scripts/              build and test runners
public/assets/        icon and web manifest
play/                 single-file build for quick publishing
dist/                 production build
```
