# Changelog

All notable changes to this project are documented here.

## [Unreleased]

### Added
- A documented final release verification gate covering tests, security, production deployment, browser/device coverage, WebGL recovery, performance, headers, monitoring and release documentation.
- Browser error monitoring hooks for uncaught exceptions, unhandled promise rejections, failed page assets, and WebGL initialization/context-loss failures (activated with `VITE_SENTRY_DSN`).
- A scheduled production uptime monitor that checks deployment identity, SPA fallback and built assets, and opens/closes a deduplicated GitHub incident issue.
- A public GitHub issue form for user-reported incidents and a production operations runbook covering deployment, rollback, recovery, releases and maintenance cadence.
- Expanded selected-object information with approximate model radius, category, parent-body or mission context, and live distance, world-position, and velocity telemetry.
- Automatically follow a selected object with the camera; manual camera orbit or zoom disables follow, and selecting the object again resumes it.

## [1.0.1] - 2026-12-07

### Performance
- Split cinematic post-processing into a lazy-loaded chunk so the core scene can begin rendering without waiting for bloom and color-grading modules.
- Keep the standard renderer active while post-processing loads, with a graceful fallback if the optional effects chunk fails.

## [1.0.0] - 2026-12-07

### Added
- Interactive Three.js solar-system scene with the Sun, eight major planets, dwarf planets, named moons, minor moonlets, asteroids, comets, spacecraft, and outer-system populations.
- Searchable celestial-object catalogue and contextual object information panel.
- Camera focus and orbital tracking for selected objects.
- Simulation pause/resume, speed selection, time stepping, orbital-path visibility, and comet-trajectory visibility.
- Independent scene visibility layers and draggable celestial objects.
- Responsive touch layout, keyboard shortcuts, visible focus states, loading feedback, and WebGL/runtime error messaging.
- Automated tests for catalogue search and simulation-time utilities.
- GitHub Actions workflows for continuous integration and tag-based release publishing.

### Notes
- This is an educational visualization. Distances, orbital speeds, object sizes, and generated populations are illustrative rather than precision ephemerides.
