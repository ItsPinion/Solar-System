# Solar System

An interactive, cinematic 3D solar-system explorer built with **Three.js**, **TypeScript**, and **Vite**.

[![CI](https://github.com/ItsPinion/Solar-System/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ItsPinion/Solar-System/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ItsPinion/Solar-System)](https://github.com/ItsPinion/Solar-System/releases/latest)

**Live demo:** https://solar-system-itspinions-projects.vercel.app

[![Solar System Explorer preview](docs/solar-system-overview.png)](https://solar-system-itspinions-projects.vercel.app)

*Application screenshot.*

### Short demonstration

![Solar System Explorer animated walkthrough](docs/solar-system-demo.gif)

The animated walkthrough shows the scene running and an object being selected from the catalogue. [Watch the short MP4 demonstration](docs/solar-system-demo.mp4).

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
- Touch-friendly controls, pinch-to-zoom, mobile-safe-area spacing, and user-selectable Low, Medium, High, and Ultra rendering presets.
- Keyboard shortcuts, visible focus indicators, accessible control labels, and reduced-motion support.
- Startup loading feedback, a dedicated WebGL-unavailable recovery screen, and clear messages for runtime and graphics-context errors.
- Favicon, Open Graph metadata, and a large social-preview image for link sharing.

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
| `npm run lint` | Run ESLint across application, tests, and scripts |
| `npm run typecheck` | Type-check application, E2E tests, and build configuration |
| `npm test` | Run the automated Node.js test suite |
| `npm run test:watch` | Run tests in watch mode |
| `npm run build` | Type-check and create the production bundle |
| `npm run preview` | Preview the production build locally |
| `npm run test:e2e` | Run all five Playwright browser projects |
| `npm run verify:deployment -- https://solar-system-itspinions-projects.vercel.app` | Verify the live deployment, commit identity, headers and assets |
| `npm run monitor:production` | Check production availability, build identity, SPA fallback and deployed assets |

## Browser support

The interactive scene requires **WebGL 2**. The supported browser policy targets the latest two stable major releases of:

- Google Chrome and Microsoft Edge on desktop.
- Mozilla Firefox on desktop.
- Safari 17 or newer on macOS and iOS.

A device must have WebGL 2 enabled and enough available GPU memory to create the scene. Hardware acceleration is recommended. Browser vendors, operating-system graphics drivers, power-saving modes, remote desktop sessions, and embedded/in-app browsers can affect WebGL availability.

The Playwright configuration defines **five browser projects**: `chromium` (desktop Chrome), `firefox` (desktop Firefox), `webkit` (desktop Safari engine), `mobile-chromium` (Pixel 7-sized Android emulation), and `mobile-webkit` (iPhone 13-sized iOS emulation). Pull-request and `main`-branch CI run all five projects. The post-deployment production-verification workflow also runs all five against the live site. The tag-based release workflow runs all five against the tagged source, then runs desktop and mobile Chromium smoke tests against production. These are browser-engine and responsive-layout checks, not a substitute for testing the latest two stable browser releases on physical devices. If WebGL 2 cannot be initialized, the application presents a recovery screen with browser and graphics troubleshooting steps instead of leaving users with a blank scene. If a running WebGL context is lost and the browser restores it, the render loop resumes without requiring a page reload.

## Architecture

The production build separates the application entry point, Three.js core, Three.js renderer utilities, extended populations, and cinematic effects. The extended populations and cinematic post-processing (bloom and color grading) are loaded asynchronously after the core scene starts. The scene renders immediately; if optional effects fail, the simulation continues with the standard renderer. The build uses Three.js's pre-minified ESM distribution and Terser compression. The Three.js vendor bundle is approximately 523 kB minified (about 130 kB gzip), so Vite's 500 kB chunk warning remains visible rather than being suppressed.

Rendering performance is managed with GPU-side star twinkling shaders, distance-based planet sphere tessellation, frustum culling for bounded particle fields and asteroid instances, and adaptive internal resolution. Rendering detail is controlled by explicit Low, Medium, High, and Ultra presets; High restores the original full-detail visuals by default on desktop and mobile. The read-only `window.__solarSystemPerformance` diagnostic snapshot exposes frame rate, smoothed frame time, pixel ratio, draw calls, triangles, geometry/texture/program counts, LOD levels, and extended-catalogue readiness for browser profiling. Three.js reports resource counts rather than actual allocated VRAM bytes; browser tooling is required for hardware-specific GPU-memory measurements.

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   └── incident_report.yml
│   ├── dependabot.yml
│   └── workflows/
│       ├── ci.yml
│       ├── production-smoke.yml
│       ├── release.yml
│       └── uptime.yml
├── docs/
│   ├── ci-cd.md
│   ├── operations.md
│   ├── release-verification.md
│   ├── solar-system-demo.gif
│   ├── solar-system-demo.mp4
│   └── solar-system-overview.png
├── e2e/
│   └── solar-system.spec.ts
├── public/
│   ├── favicon.svg
│   ├── robots.txt
│   └── social-preview.png
├── scripts/
│   ├── monitor-production.mjs
│   └── verify-deployment.mjs
├── src/
│   ├── astronomyFacts.ts
│   ├── cinematic.ts
│   ├── core.d.ts
│   ├── core.js
│   ├── env.d.ts
│   ├── main.ts
│   ├── monitoring.ts
│   ├── populations.ts
│   ├── style.css
│   └── surfaces.ts
├── tests/
│   ├── core.test.mjs
│   └── monitor-production.test.mjs
├── .env.example
├── .gitignore
├── CHANGELOG.md
├── CONTRIBUTING.md
├── expanded-system-check.png
├── index.html
├── LICENSE
├── package.json
├── package-lock.json
├── playwright.config.ts
├── README.md
├── tsconfig.json
├── vercel.json
└── vite.config.ts
```

The scene is rendered with Three.js. `main.ts` coordinates camera controls, selection, simulation time, adaptive quality, and the render loop. `populations.ts` owns asynchronously initialized extended object groups and their animation. `surfaces.ts` contains procedural surface shaders. Small deterministic helpers live in `core.js` so they can be tested directly with Node's built-in test runner.

## Performance and verification

Performance depends on the browser, GPU, driver, display resolution, and the number of visible scene layers. The selected quality preset controls the device pixel-ratio ceiling, antialiasing, scene detail, and adaptive internal render resolution. Frustum culling, distance-based planet detail, GPU-side star animation, and bounded particle fields reduce unnecessary rendering work.

The automated verification environment covers the five configured Playwright projects: desktop Chromium, Firefox and WebKit, Pixel 7-sized Android Chromium emulation, and iPhone 13-sized iOS WebKit emulation. Chromium uses SwiftShader software WebGL for reproducible CI graphics tests; this confirms rendering-path compatibility but is **not a physical-device GPU benchmark**. A desktop Chromium soak test runs for 60 seconds and checks that geometry, texture, and shader-program counts remain stable. The suite also runs axe-core checks for WCAG 2.1 A/AA rules. Automated accessibility checks do not replace manual keyboard, screen-reader, and assistive-technology testing. The project does not claim a universal FPS target or a tested list of physical GPUs. For a meaningful device-specific measurement, use the in-app `window.__solarSystemPerformance` diagnostics on the target hardware.

## Testing and continuous integration

Unit tests use Node.js's built-in `node:test` runner, while browser integration tests use Playwright and axe-core. The unit suite covers:

- Search normalization, including case and diacritics.
- Name/category matching, ranking, result limits, and invalid limits.
- Simulation-time formatting and boundary handling.
- Forward/backward time adjustments and invalid input handling.

GitHub Actions runs ESLint, TypeScript type checking, unit tests, a production build, `npm audit --audit-level=high`, and all five Playwright projects on pull requests and pushes to `main`: desktop Chromium, desktop Firefox, desktop WebKit, mobile Chromium, and mobile WebKit. Chromium uses software WebGL for reproducible CI graphics tests. axe-core checks the rendered UI against WCAG 2.1 A/AA rules. After a successful main-branch CI run, a separate production-verification workflow waits for the live Vercel site to serve that exact commit, verifies headers and fingerprinted assets, and runs all five projects against the deployed build. A separate uptime workflow checks production every 15 minutes, validates the build identity, SPA fallback and deployed assets, and opens a GitHub incident issue after repeated failures. HTML reports, traces, screenshots, logs, and build artifacts are retained as workflow artifacts.

Run the verification sequence locally with:

```bash
npm ci
npm audit --audit-level=high
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run verify:deployment -- https://solar-system-itspinions-projects.vercel.app
npm run monitor:production
```

The browser suite uses the five projects listed above. `npm run verify:deployment` checks the actual production URL; set `EXPECTED_COMMIT_SHA` to its full Git SHA when the check must validate one exact deployment. See [CI/CD configuration](docs/ci-cd.md) for the workflow matrix, the [final release verification checklist](docs/release-verification.md) for the release gate, and [the operations runbook](docs/operations.md) for active uptime monitoring, optional Sentry configuration, incident triage and rollback.

Dependabot checks npm dependencies and GitHub Actions weekly and groups compatible update pull requests. The CI audit blocks high- and critical-severity dependency advisories.

## Deployment

The repository is connected to Vercel. Git integration provides preview deployments for branches and production deployments from `main`. `vercel.json` configures a restrictive Content Security Policy and standard browser security headers. The HTML entry point is revalidated on each request; fingerprinted `/assets/` files are cached for one year with `immutable`.

Additional GitHub branch-protection requirements (such as making the CI status matrix mandatory) and Vercel Deployment Checks are **deferred optional hardening**, not unfinished application requirements or release blockers. The existing GitHub `Protect main` ruleset is left unchanged. GitHub Actions CI and post-deployment verification continue to run and report results; the deferred required-check configuration does not gate merges or Vercel production-domain assignment.

After the main-branch CI workflow succeeds, a separate production-verification workflow polls the actual production URL until its `build-info.json` commit matches the triggering Git SHA. It then checks the security and cache headers, fetches fingerprinted JavaScript and CSS assets, confirms CDN availability, and runs Playwright against the deployed production build. This verifies the deployed commit rather than merely accepting an HTTP 200 from an older deployment. Run the same checks manually with `npm run verify:deployment -- https://your-production-domain`; to require a particular commit, set `EXPECTED_COMMIT_SHA` to its full SHA.

## Release

The current application version and release tag are **v1.1.0**. The tag-triggered workflow publishes the GitHub Release, generated notes and downloadable production bundle after release verification completes; published releases are listed on the [GitHub Releases page](https://github.com/ItsPinion/Solar-System/releases). The scheduled uptime monitor is active independently of Sentry; browser error telemetry through Sentry remains optional until `VITE_SENTRY_DSN` is configured. Incident reporting, rollback and maintenance procedures are documented in the [operations runbook](docs/operations.md).

For a future release, update `CHANGELOG.md` with a dated version section, update `package.json`, merge the version change to `main`, verify that Vercel has deployed that exact commit, then create and push an annotated tag. Replace `vX.Y.Z` below with the selected semantic version:

```bash
git tag -a vX.Y.Z -m "Solar System vX.Y.Z"
git push origin vX.Y.Z
```

The tag-triggered workflow verifies that the package version matches the tag and that the tagged commit is the current deployed `main` commit. It then audits dependencies, runs lint, type checks, unit and five-project Playwright tests, verifies the deployed production commit, runs production browser smoke tests, packages the production bundle, and publishes the GitHub Release with the downloadable `.tar.gz` archive and generated notes. Vercel production deployments are driven by pushes to `main`.

## Scope and scientific limitations

This project is an educational, cinematic visualization—not a precision ephemeris, orbital mechanics solver, or live astronomical catalogue. Orbital radii, speeds, object sizes, population distributions, and moonlet counts are illustrative. Generated particles represent populations rather than individually catalogued discoveries. The Oort cloud and heliosphere are compressed into a navigable scene scale. Model distances and coordinates are scene units, not real astronomical units.

**Orbital spacing and body sizes are not drawn to one common physical scale.** Distances are compressed so that the system remains explorable in a single scene, and individual bodies are enlarged where needed to remain visible. Orbit paths are explanatory visual guides, not precision trajectories. Published reference values in the object inspector are separate from the live model telemetry; the simulation does not calculate real-time planetary ephemerides. Do not use the scene for navigation, mission planning, observation scheduling, or scientific measurement.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks, and pull-request guidance.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for the full license text.
