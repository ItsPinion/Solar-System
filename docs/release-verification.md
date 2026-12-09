# Final release verification

Run this gate on the release candidate branch before merging to `main` or creating a version tag. A green local build alone is not a production release signal.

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

The Playwright matrix covers desktop Chromium, Firefox and WebKit plus mobile Chromium and WebKit emulation. It includes clean-session boot, direct navigation, responsive control layout, WebGL initialization failure, context-loss recovery, real WebGL restoration, runtime errors, accessibility checks and a 60-second GPU-resource stability soak. Use a physical desktop and mobile device for final visual confirmation; software WebGL and device emulation are not physical-GPU benchmarks.

## Production checks

After the change is merged and Vercel has deployed the corresponding `main` commit, run:

```bash
npm run monitor:production
npm run verify:deployment -- https://solar-system-itspinions-projects.vercel.app
```

To require an exact deployed commit, set `EXPECTED_COMMIT_SHA` to the full Git SHA before running `scripts/verify-deployment.mjs`. The deployment verifier checks HTTP-to-HTTPS redirect, Vercel delivery, security headers, CSP source restrictions, HTML caching, SPA deep links, compressed fingerprinted assets, and immutable asset caching. The uptime monitor checks the production build identity and asset availability.

The existing production deployment must be tested separately from a Vercel preview: preview deployments may require SSO authentication and are not a substitute for verifying the public production domain.

## Release decision

Do not tag or announce a production release until all automated checks are green, the production build identity matches the intended `main` commit, and a desktop plus physical mobile smoke test has confirmed the primary experience. Confirm the WebGL fallback, production monitoring configuration, incident form, rollback runbook, README and `CHANGELOG.md`. Browser error reporting is not active until `VITE_SENTRY_DSN` is configured in the Vercel Production environment and the deployment is rebuilt.

The current rollback and incident procedures are in [operations.md](operations.md); workflow details are in [ci-cd.md](ci-cd.md).
