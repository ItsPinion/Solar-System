# Changelog

All notable changes to this project are documented here.

## [1.1.0] - 2026-12-10

### Added
- Expanded selected-object information with approximate model radius, category, parent-body or mission context, and live distance, world-position, and velocity telemetry.
- Camera follow for selected objects; manual camera orbit or zoom disables follow, and selecting the object again resumes it.
- Scheduled production uptime monitoring that checks deployment identity, SPA fallback and built assets, with deduplicated GitHub incident issue handling.
- Public GitHub issue form for user-reported incidents and an operations runbook covering deployment, rollback, recovery, releases and maintenance.
- Final release verification guidance covering code quality, browser behavior, production deployment and release packaging.

### Changed
- Redesigned the interface with more compact panels, clearer control grouping and improved responsive layouts.
- Refined object information and astronomy facts to make selected-object details easier to scan.
- Optimized scene rendering and mobile resource usage; cinematic post-processing is lazy-loaded so the core scene can render first, with a graceful fallback if optional effects fail.
- Improved renderer lifecycle handling, render suspension/resume, browser-test stability and WebGL context-loss recovery.
- Hardened production routing, security headers, content security policy, asset compression and immutable asset caching.
- Strengthened CI and release verification, including browser coverage, production build identity checks and release archive validation.

### Security and maintenance
- Updated dependency and response-header checks and documented routine dependency review.
- Retained runtime error handling, WebGL fallback, uptime monitoring, incident procedures and rollback documentation.
- Deferred Sentry DSN activation, additional GitHub branch-protection configuration and Vercel Deployment Checks integration; these are not v1.1.0 release blockers.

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
