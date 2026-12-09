# CI/CD and production release controls

## Automated workflow

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| `.github/workflows/ci.yml` | Pull requests to `main`, pushes to `main`, manual dispatch, weekly schedule | Dependency audit, ESLint, TypeScript checks, unit tests, production build, and desktop Chromium/Firefox/WebKit plus mobile Chromium/WebKit tests |
| `.github/workflows/production-smoke.yml` | Successful `CI` workflow completion on `main` | Waits for the live Vercel URL to serve the exact triggering commit, verifies headers and fingerprinted assets, then runs all five Playwright browser projects against production |
| `.github/workflows/uptime.yml` | Every 15 minutes, manual dispatch, successful production-verification runs | Checks the live homepage, build identity, SPA deep links and fingerprinted assets; opens a deduplicated GitHub incident issue on persistent failure and closes it after recovery |
| `.github/workflows/release.yml` | Version tags (`v*`) | Re-verifies the release commit, audits/lints/type-checks/tests/builds, verifies the deployed commit, and publishes a release archive |

The production build emits `/build-info.json`. Its commit field is populated from Vercel's `VERCEL_GIT_COMMIT_SHA` during Git deployments and from `GITHUB_SHA` in GitHub Actions. The production smoke script compares it with the CI run's full commit SHA. This prevents an HTTP 200 response from an older deployment being mistaken for the deployment being verified.

Playwright runs with GitHub annotations and an HTML report in CI. Browser traces, failure screenshots, textual logs, test reports, and the production build are uploaded as workflow artifacts. CI artifacts are retained for 14 days; production and release verification artifacts for 30 days.

## Deferred optional hardening

Additional GitHub branch-protection requirements and Vercel Deployment Checks are intentionally deferred. They are optional operational hardening, not unfinished application requirements or release blockers.

- **GitHub:** no additional required-status-check policy is being added for the five CI browser projects. The repository's existing `Protect main` ruleset is left unchanged; this document does not ask maintainers to expand or replace it. GitHub Actions still runs the quality gates and all five browser projects and reports their results.
- **Vercel:** separate Deployment Checks are not configured as production-promotion gates. Vercel's normal Git integration continues to deploy `main`; the existing `Production deployment verification` workflow runs after successful main-branch CI, checks the exact deployed commit and assets, and reports its result. That workflow does not block production-domain assignment.

The CI concurrency group is unique for every non-PR run, so main-branch verification runs are not cancelled by later pushes. New runs for the same pull request may supersede an older PR run.

## Local commands

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run verify:deployment -- https://solar-system-itspinions-projects.vercel.app
npm run monitor:production
```

To verify a particular deployed commit, supply its full SHA:

```bash
EXPECTED_COMMIT_SHA=<40-character-commit-sha> npm run verify:deployment -- https://solar-system-itspinions-projects.vercel.app
npm run monitor:production
```

The live-site check validates the production HTML response, the expected build commit, HTTP-to-HTTPS redirect, Vercel CDN routing, security headers, SPA deep-link fallback, fingerprinted JavaScript/CSS asset availability and MIME types, immutable asset caching, Brotli/gzip compression, and repeated homepage availability. Browser tests also exercise direct navigation, refresh, and a clean storage/cookie session.

## Optional Sentry browser telemetry

The active production monitor is `.github/workflows/uptime.yml`; it runs independently of Sentry and checks availability, build identity, SPA fallback and deployed assets. Browser error reporting through the Sentry Browser SDK is optional and remains inactive until `VITE_SENTRY_DSN` is supplied at build time. The DSN is a public ingest identifier; do not use a Sentry auth token in a `VITE_` variable. Configure the DSN in Vercel's Production environment and redeploy only when browser telemetry is desired. The CSP allows Sentry's global, US-region and EU-region ingest host patterns. See [the production operations runbook](operations.md) for optional activation, issue alerts, user reports and recovery steps.

## Phase 5 production configuration

The application is a static Vite SPA. It has no server-side runtime configuration. Vercel system environment variables are exposed at build time so `VERCEL_GIT_COMMIT_SHA` can stamp `/build-info.json`; the production verifier confirms the exact deployed commit. `VITE_SENTRY_DSN` is an optional browser-ingest configuration described in the Optional Sentry browser telemetry section above.

The Vercel production project uses the stable solar-system-itspinions-projects.vercel.app alias (alongside its other Vercel aliases). HTTP requests redirect to HTTPS. Vercel serves Brotli or gzip compressed HTML and static assets. Hashed files under /assets/ use one-year immutable caching; HTML and build identity metadata revalidate.

vercel.json rewrites unknown application paths to /index.html, allowing direct navigation and refresh on nested SPA paths. Existing static files continue to be served from the deployment filesystem.

Playwright uses Chromium, Firefox, WebKit, mobile Chromium and mobile WebKit projects. The WebKit projects exercise the browser engine used by Safari; they are not a substitute for a manual run in Apple's shipping Safari browser on macOS/iOS.

## External configuration status

The CI runners use Node.js 26 to match the Vercel project's configured Node.js 26.x build runtime.

Additional GitHub required-status-check rules and Vercel Deployment Checks remain intentionally deferred. The existing GitHub `Protect main` ruleset is unchanged. CI and post-deployment production verification continue to run and report results, but these optional integrations do not block merges or Vercel production-domain assignment.
