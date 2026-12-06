# Contributing

Contributions are welcome through focused issues and pull requests.

## Development setup

- Node.js 22 or newer
- npm
- A modern browser with WebGL support

```bash
git clone https://github.com/ItsPinion/Solar-System.git
cd Solar-System
npm ci
npm run dev
```

## Before opening a pull request

Run the same checks used by continuous integration:

```bash
npm test
npm run build
git diff --check
```

Keep changes scoped, describe user-visible behavior, and include screenshots for meaningful visual changes. Do not commit generated `dist/`, local environment files, credentials, or machine-specific configuration.

## Pull requests

- Explain the problem and the approach.
- List the tests and manual checks performed.
- Call out known limitations or browser-specific behavior.
- Keep unrelated formatting or refactoring out of feature changes.

Pull requests targeting `main` run the GitHub Actions CI workflow. A passing build is required before merging.
