# Final release verification

Run this gate on the intended `main` commit before creating a version tag. A green local build alone is not a production release signal.

## Automated checks

```bash
npm ci
npm audit --audit-level=high
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The Playwright suite covers desktop Chromium, Firefox and WebKit plus mobile Chromium and WebKit emulation. It includes clean-session boot, direct navigation, responsive control layout, WebGL initialization failure, context-loss recovery, real WebGL restoration, runtime errors, accessibility checks and a 60-second GPU-resource stability soak. Physical-device visual confirmation is useful, but is not a release blocker when the automated responsive/browser checks pass.

## Production checks

After the intended `main` commit is deployed to Vercel, run:

```bash
npm run monitor:production
npm run verify:deployment -- https://solar-system-itspinions-projects.vercel.app
```

To require an exact deployed commit, set `EXPECTED_COMMIT_SHA` to the full Git SHA before running `scripts/verify-deployment.mjs`. The deployment verifier checks HTTP-to-HTTPS redirect, Vercel delivery, security headers, CSP source restrictions, HTML caching, SPA deep links, compressed fingerprinted assets, and immutable asset caching. The uptime monitor checks the production build identity and asset availability.

The existing production deployment must be tested separately from a Vercel preview: preview deployments may require SSO authentication and are not a substitute for verifying the public production domain.

## Deferred operational hardening — not release blockers

The following items are intentionally deferred for v1.1.0. They do not affect the application's core functionality or the current release gate:

- **Sentry DSN and telemetry activation:** keep the existing runtime error handling, WebGL fallback, uptime monitor and incident reporting. Browser error events will not be sent to Sentry until `VITE_SENTRY_DSN` is configured; this is optional.
- **Additional GitHub branch protection:** no new branch-protection configuration is required for this release. Continue normal repository management.
- **Vercel Deployment Checks integration:** no additional Vercel dashboard checks are required. Use the existing GitHub Actions CI, production monitor and manual deployment verifier.

Keep `operations.md` and `ci-cd.md` as the operational references for monitoring, incident response, deployment and rollback.

## Release decision

Publish when dependency audit, lint, type checking, unit tests, production build, browser tests, production deployment verification and uptime checks pass. Confirm the deployed build identity matches the intended `main` commit, and keep the WebGL fallback, incident form, rollback runbook, README and `CHANGELOG.md` intact. The deferred items above must not be treated as failures or blockers.
