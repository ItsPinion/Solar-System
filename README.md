# Solar System

An interactive, cinematic 3D solar-system explorer built with **Three.js**, **TypeScript**, and **Vite**.

[![CI](https://github.com/ItsPinion/Solar-System/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ItsPinion/Solar-System/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ItsPinion/Solar-System)](https://github.com/ItsPinion/Solar-System/releases/latest)

**Live demo:** https://solar-system-itspinions-projects.vercel.app

## Features

### Explore the solar system
- The Sun, eight major planets, planetary rings, five dwarf planets, 27 named moons, and 180 procedurally generated illustrative moonlets.
- Asteroid populations, near-Earth objects, Jupiter's Trojan regions, centaurs, Kuiper-belt and scattered-disc objects, detached bodies, and a schematic Oort cloud.
- Seven comet models with orbital paths, recent-motion traces, and dust/ion tails.
- Spacecraft, orbiters, landers, rovers, interplanetary dust, solar-wind particles, and a heliosphere boundary.

### Interact with celestial objects
- Search the catalogue by object name or category; matching is case- and accent-insensitive.
- Select any catalogued object in the scene or search results to inspect its category, parent or mission context, approximate model radius, and live telemetry.
- Monitor live distance from the Sun, world-space coordinates, and estimated velocity while the simulation runs.
- The camera automatically follows the selected object after selection; manual camera orbit or zoom releases follow. Select the object again or use the follow control to resume.
- Drag major planets, the Sun, and background stars. Dragged objects return to their orbital/home positions when released.
- Toggle eight independent scene layers.

### Control the simulation
- Pause and resume motion.
- Select simulation speed from 0.25× to 10×.
- Step the simulation clock backward or forward by ten seconds.
- Toggle orbital paths and comet trajectories independently.

### Responsive and accessible controls
- Touch-friendly controls, pinch-to-zoom, mobile-safe-area spacing, and compact-device rendering settings.
- Keyboard shortcuts, visible focus indicators, accessible control labels, and reduced-motion support.
- Startup loading feedback and clear messages for WebGL initialization, runtime, and graphics-context errors.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus the object search field |
| `Space` | Pause or resume the simulation (when not editing a control) |
| `R` | Reset the scene |
| `Escape` | Close the open panel or dismiss search focus |

## Getting started

### Requirements

- Node.js 22 or newer
- npm
- A modern browser with WebGL enabled

### Install and run

```bash
git clone https://github.com/ItsPinion/Solar-System.git
cd Solar-System
npm ci
npm run dev
```

Open the local URL printed by Vite.

### Available commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm test` | Run the automated Node.js test suite |
| `npm run test:watch` | Run tests in watch mode |
| `npm run build` | Type-check and create the production bundle |
| `npm run preview` | Preview the production build locally |

## Architecture

The production build separates the application entry point, Three.js core, Three.js renderer utilities, extended populations, and cinematic effects. The extended populations and cinematic post-processing (bloom and color grading) are loaded asynchronously after the core scene starts. The scene renders immediately; if optional effects fail, the simulation continues with the standard renderer. The build uses Three.js's pre-minified ESM distribution and Terser compression, and keeps each emitted JavaScript chunk below Vite's default 500 kB warning threshold.

Rendering performance is managed with GPU-side star twinkling shaders, distance-based planet sphere tessellation, frustum culling for bounded particle fields and asteroid instances, and adaptive internal resolution. Lower-capability devices use a lower pixel-ratio ceiling while retaining cinematic post-processing. The read-only `window.__solarSystemPerformance` diagnostic snapshot exposes frame rate, smoothed frame time, pixel ratio, draw calls, triangles, geometry/texture/program counts, LOD levels, and extended-catalogue readiness for browser profiling. Three.js reports resource counts rather than actual allocated VRAM bytes; browser tooling is required for hardware-specific GPU-memory measurements.

```text
.
├── .github/
│   └── workflows/
│       ├── ci.yml          # Pull request and main-branch verification
│       └── release.yml     # Verify and publish v* GitHub releases
├── src/
│   ├── main.ts             # Scene setup, interaction, and simulation loop
│   ├── populations.ts      # Lazily loaded moons, asteroids, comets, spacecraft, and layers
│   ├── surfaces.ts         # Procedural surface and atmosphere shaders
│   └── cinematic.ts        # Lazily loaded space environment and rendering effects
│   ├── core.js             # Pure catalogue and simulation-time utilities
│   └── core.d.ts           # TypeScript declarations for core utilities
├── tests/
│   └── core.test.mjs       # Automated utility tests
├── index.html
├── package.json
└── package-lock.json
```

The scene is rendered with Three.js. `main.ts` coordinates camera controls, selection, simulation time, adaptive quality, and the render loop. `populations.ts` owns asynchronously initialized extended object groups and their animation. `surfaces.ts` contains procedural surface shaders. Small deterministic helpers live in `core.js` so they can be tested directly with Node's built-in test runner.

## Testing and continuous integration

Tests use Node.js's built-in `node:test` runner; no separate test framework is required. The suite covers:

- Search normalization, including case and diacritics.
- Name/category matching, ranking, result limits, and invalid limits.
- Simulation-time formatting and boundary handling.
- Forward/backward time adjustments and invalid input handling.

GitHub Actions runs unit tests, a production build, `npm audit --audit-level=high`, and the Playwright Chromium suite on pull requests and pushes to `main`. Chromium is installed explicitly with `npx playwright install --with-deps chromium`. On pushes to `main`, a separate job verifies the live Vercel production site and runs the same browser suite against the deployed URL. Playwright reports are retained as workflow artifacts.

Dependabot checks npm dependencies and GitHub Actions weekly and groups compatible update pull requests. The CI audit blocks high- and critical-severity dependency advisories.

## Deployment

The repository is connected to Vercel. Git integration provides preview deployments for branches and production deployments from `main`. `vercel.json` configures a restrictive Content Security Policy and standard browser security headers. The HTML entry point is revalidated on each request; fingerprinted `/assets/` files are cached for one year with `immutable`.

After a push to `main`, GitHub Actions polls the actual production URL, checks the security and cache headers, fetches the built JavaScript and CSS assets, and confirms that the CDN responds. It then executes the Playwright desktop and mobile Chromium suite against production—not only the local Vite server. Run the same deployment checks manually with `npm run verify:deployment -- https://your-production-domain`.

## Release

The current release is **v1.0.1**. Release history and generated release notes are available on the [GitHub Releases page](https://github.com/ItsPinion/Solar-System/releases).

To publish a future release, update `CHANGELOG.md`, commit the changes, and push an annotated version tag after the main-branch checks pass:

```bash
git tag -a v1.1.0 -m "Solar System v1.1.0"
git push origin v1.1.0
```

The tag-triggered workflow verifies that the package version matches the tag, audits dependencies, runs unit and Chromium browser tests, builds the production bundle, checks the contents of the downloadable `.tar.gz` archive, and creates the GitHub Release with generated notes. A release tag should point to the same commit already deployed from `main`; Vercel production deployments are driven by pushes to that branch.

## Scope and scientific limitations

This project is an educational, cinematic visualization—not a precision ephemeris, orbital mechanics solver, or live astronomical catalogue. Orbital radii, speeds, object sizes, population distributions, and moonlet counts are illustrative. Generated particles represent populations rather than individually catalogued discoveries. The Oort cloud and heliosphere are compressed into a navigable scene scale. Model distances and coordinates are scene units, not real astronomical units.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks, and pull-request guidance.

## License

No open-source license is currently specified. All rights are reserved; redistribution, modification, and commercial use are not granted by this repository. Add an explicit license only if you intend to distribute the source under open-source terms.
