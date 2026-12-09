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

## Required GitHub branch protection

This is a repository setting and cannot be enforced by workflow YAML alone. In GitHub, open **Settings → Rules → Rulesets** (or **Settings → Branches → Branch protection rules**) and apply a ruleset to the `main` branch:

1. Require a pull request before merging.
2. Require status checks to pass before merging.
3. Require these checks:
   - `Quality gates`
   - `Playwright browser tests (chromium)`
   - `Playwright browser tests (webkit)`
   - `Playwright browser tests (mobile-chromium)`
4. Require branches to be up to date before merging if the repository's merge workflow can support the additional reruns.
5. Block force pushes and branch deletion. Restrict bypass to the smallest possible set of administrators.

The CI concurrency group is unique for every non-PR run, so main-branch verification runs are not cancelled by later pushes. New runs for the same pull request may supersede an older PR run.

## Required Vercel Deployment Checks

GitHub branch protection protects merges; Vercel Deployment Checks protect production promotion. Configure both.

In the Solar System Vercel project, open **Settings → Build and Deployment → Deployment Checks**:

1. Confirm the project is connected to the `ItsPinion/Solar-System` GitHub repository and that production automatic domain assignment is enabled.
2. In **Settings → Environment Variables**, ensure Vercel's **Automatically expose System Environment Variables** option is enabled. The production build uses `VERCEL_GIT_COMMIT_SHA` to stamp `build-info.json`; without it, exact-commit verification will fail safely.
3. Add the native **Lint** and **Typecheck** checks for the **Production** environment and mark them required.
4. Add the GitHub Actions check runs for the CI workflow. Require `Quality gates` and all three browser-matrix checks before promotion.
5. Do not use Force Promote to bypass failed checks during routine releases.

Vercel builds the production deployment, waits for the required deployment checks, and only then assigns the production domain. The separate `Production deployment verification` workflow runs after the CI workflow completes and verifies that the public production URL serves the same commit SHA before testing the deployed application.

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

## Phase 6 monitoring configuration

Browser error reporting uses the Sentry Browser SDK and is enabled only when `VITE_SENTRY_DSN` is supplied at build time. The DSN is a public ingest identifier; do not use a Sentry auth token in a `VITE_` variable. Configure the DSN in Vercel's Production environment and redeploy to activate exception, rejected-promise, asset-load and WebGL failure telemetry. The CSP allows Sentry's global, US-region and EU-region ingest host patterns. See [the production operations runbook](operations.md) for activation, issue alerts, user reports and recovery steps.

## Phase 5 production configuration

The application is a static Vite SPA. It has no server-side runtime configuration. Vercel system environment variables are exposed at build time so VERCEL_GIT_COMMIT_SHA can stamp /build-info.json; the production verifier confirms the exact deployed commit. `VITE_SENTRY_DSN` is an optional browser-ingest configuration described in the Phase 6 section above.

The Vercel production project uses the stable solar-system-itspinions-projects.vercel.app alias (alongside its other Vercel aliases). HTTP requests redirect to HTTPS. Vercel serves Brotli or gzip compressed HTML and static assets. Hashed files under /assets/ use one-year immutable caching; HTML and build identity metadata revalidate.

vercel.json rewrites unknown application paths to /index.html, allowing direct navigation and refresh on nested SPA paths. Existing static files continue to be served from the deployment filesystem.

Playwright uses Chromium, Firefox, WebKit, mobile Chromium and mobile WebKit projects. The WebKit projects exercise the browser engine used by Safari; they are not a substitute for a manual run in Apple's shipping Safari browser on macOS/iOS.

## External configuration status

The CI runners use Node.js 26 to match the Vercel project's configured Node.js 26.x build runtime.

GitHub required status checks and Vercel Deployment Checks remain intentionally unconfigured under the accepted Phase 4 exception. CI and the post-deployment production smoke workflow still run and report their results, but these checks do not block merging or domain assignment.
