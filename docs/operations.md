# Production monitoring and operations

This document is the operational runbook for the Solar System Explorer production deployment at `https://solar-system-itspinions-projects.vercel.app`.

## Monitoring architecture

### Active uptime and deployment monitoring

The active production-monitoring path is `.github/workflows/uptime.yml`. It checks production every 15 minutes, after successful production-deployment verification, and on manual dispatch. It verifies the homepage, Vercel edge response, `/build-info.json` commit identity, SPA deep-link fallback, and the JavaScript/CSS assets referenced by the homepage. Each check is retried up to three times. Persistent failures create a deduplicated GitHub incident issue; a later successful check closes the tracked availability issue and records recovery. This monitoring remains active independently of Sentry. The monitor uses GitHub Actions as the scheduler and alert mechanism. Scheduled runs are not a hard real-time SLA: GitHub may delay scheduled jobs during load. Keep repository Actions enabled and check the workflow's latest run if the expected monitoring cadence is interrupted.

### Optional browser error telemetry (Sentry)

The application includes the Sentry Browser SDK, but browser events are sent to Sentry only after `VITE_SENTRY_DSN` is configured at build time. When enabled, the SDK captures uncaught JavaScript exceptions and unhandled promise rejections. The application also reports failed script, stylesheet, image and source-element loads, WebGL 2 initialization failures, and WebGL context-loss events with the application release and deployed commit attached.

Sentry is intentionally opt-in. Until a DSN is added, browser-side events are not sent to an external collector; console diagnostics, runtime error handling, the WebGL recovery UI, and the active uptime monitor still operate. This repository does not contain a Sentry account or project DSN.

To activate browser telemetry:

1. Create a **Browser JavaScript** project in Sentry and copy its client DSN.
2. In Vercel, open the Solar System project and go to **Settings → Environment Variables**.
3. Add `VITE_SENTRY_DSN` with the DSN value for the **Production** environment. A DSN is a public ingest identifier, not an authentication token; never put a Sentry auth token in a `VITE_` variable.
4. Redeploy production so Vite embeds the setting into the static bundle.
5. Open the production page, trigger a controlled test error in the production deployment, and verify the event appears in Sentry under the `production` environment with `application.release` and `deployment.commit` tags.
6. Configure a Sentry issue alert for a new production error and an alert for repeated/high-volume errors. Route the notification to an email or team channel you actively monitor.

The SDK does not attach user identity in this application. It removes query strings from captured request URLs and strips authorization/cookie headers before sending events. Do not add user identifiers, session contents, or form values to telemetry contexts. The deployment CSP permits Sentry's global (`*.ingest.sentry.io`), US (`*.ingest.us.sentry.io`) and EU (`*.ingest.de.sentry.io`) regional ingest hosts; the actual DSN host is determined by the Sentry project region.

## Incident reporting

Users can select **Report an issue** in the application footer or from the WebGL recovery screen. The GitHub issue form captures the problem category, observed behavior, reproduction steps, browser and device details, and optional sanitized error text.

GitHub issues are public. Do not request or include passwords, personal data, authentication tokens, private URLs, browser storage, or unredacted logs. The automated uptime issue is separate from user-submitted reports and is deduplicated while an incident remains open.

## Incident triage

1. Confirm whether the failure is global or device-specific. Check the open `Production availability incident` issue and the latest `Production uptime monitor` run.
2. For browser-only reports, use the supplied reproduction details and browser console diagnostics first. If the optional Sentry DSN has been configured, inspect events by environment, release, `deployment.commit`, and failure tags (`failure.type=asset-load`, `webgl-initialization`, or `webgl-context-lost`); Sentry event lookup is not available while telemetry is unconfigured. Compare the event time with the Vercel deployment history.
3. For failed page or asset responses, inspect the monitor log and Vercel deployment/request logs. Check the production commit identity, the deployment state, and whether the homepage, deep link, JavaScript and CSS assets return successful responses.
4. Determine scope and severity. A WebGL failure on one device is not necessarily a production outage; distinguish device capability/context loss from global delivery failures.
5. Restore service first when the current deployment is defective. Preserve the failing deployment URL, commit SHA, any available Sentry event IDs, and the workflow run URL for later diagnosis.
6. After recovery, verify the public homepage, a direct SPA deep link, asset delivery, and a clean browser session. Document the cause, user impact, mitigation and follow-up work in the incident issue.

## Deployment procedure

1. Make the change on a feature branch and update `CHANGELOG.md` under **Unreleased**.
2. Open a pull request to `main`. Wait for Quality Gates and all five Playwright projects to complete successfully.
3. Merge the pull request. Vercel builds the production deployment from `main`.
4. The `Production deployment verification` workflow checks the exact deployed commit, deployment headers/assets and all supported Playwright browser projects.
5. Confirm the latest `Production uptime monitor` run is green. For a browser-affecting change, inspect a clean session and the primary user flows manually as well.

## Rollback procedure

Use rollback when the current production deployment is broken and a known-good deployment is available. Do not wait for a code fix before restoring service.

### Vercel dashboard

1. Open the Solar System project in Vercel and open **Deployments**.
2. Locate the current production deployment and the last known-good deployment that previously served production traffic.
3. Use **Instant Rollback** from the production deployment tile or the deployment row menu.
4. Confirm the target deployment and production domains before confirming the rollback.
5. Run the production uptime monitor manually and confirm the homepage, build identity, deep-link fallback and assets are healthy.

Vercel Instant Rollback re-points production domains to an existing eligible production deployment; it does not rebuild the old source or update environment variables. Eligibility depends on the Vercel plan. After an Instant Rollback, automatic production domain assignment is turned off. Once a forward fix is ready, use **Undo Rollback** / promote the intended deployment to restore normal automatic production deployment behavior.

### Vercel CLI alternative

From a correctly linked project with the Vercel CLI authenticated:

```bash
vercel rollback
vercel rollback status
```

Confirm recovery against the public production URL after the rollback. For the full command reference, see [Vercel's production rollback guide](https://vercel.com/docs/deployments/rollback-production-deployment).

## Release and changelog policy

`CHANGELOG.md` follows an Unreleased section and dated semantic-version sections. Every user-visible change and operational change belongs in Unreleased during development.

For a release:

1. Move the relevant Unreleased entries into a new dated version heading.
2. Update `package.json` to the same semantic version.
3. Merge the version change to `main` and ensure Vercel production is healthy.
4. Create and push the matching `vX.Y.Z` tag on the exact `main` commit.
5. The `Release` workflow verifies the tag/package version, dependency audit, lint, typecheck, tests, browser runs, deployed commit and release archive before publishing the GitHub Release.

Do not tag a release from a feature branch or a commit that is not the current `main` tip; the release workflow intentionally rejects that state.

## Dependency and security review schedule

| Cadence | Owner action | Existing automation |
| --- | --- | --- |
| Every Monday | Review and merge safe dependency update PRs; inspect changelog and breaking changes. | Dependabot checks npm packages and GitHub Actions weekly. |
| Every pull request, main push and Monday scheduled CI run | Resolve high-severity npm audit findings before release; run lint, typecheck, unit and browser tests. | CI runs `npm audit --audit-level=high` and the test/build gates. |
| First week of each month | Run `npm audit --audit-level=moderate` and `npm outdated`; review transitive dependency changes, browser compatibility, GitHub Actions pin updates, and any deferred Dependabot PRs. Record accepted risk or remediation in the PR/issue. | Monthly maintainer checklist; weekly Dependabot and CI remain active. |
| Before every version tag | Re-run the complete release verification and review the Unreleased changelog. | Tag-based `Release` workflow. |

Useful local review commands:

```bash
npm audit --audit-level=moderate
npm outdated
npm ls --depth=0
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Recovery completion criteria

An incident is considered operationally recovered when the production monitor passes, the public page and its fingerprinted assets load, SPA deep links return the application, the deployed build identity is known, and the relevant browser flow has been checked. Close the incident only after the cause and any preventive action have been recorded.
