# Contributing

Thanks for your interest in ParticleReplay. Bug reports, small fixes and documentation improvements are all welcome.

## Setup

You need Node.js 24. Python 3.9 or newer is only needed for the data tools and their tests. See [docs/QUALITY.md](docs/QUALITY.md) for the full setup and quality checks.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run dev
```

## Checks

Run the full check suite before opening a pull request:

```sh
npm run check
```

CI runs the same command on pull requests and on pushes to `main`.

## Pull requests

1. Fork the repository and create a branch for your change.
2. Keep the change small and focused, and update the documentation if behavior changes.
3. Make sure `npm run check` passes.
4. Open a pull request against `main`, describe what changed and why, and link any related issue.
