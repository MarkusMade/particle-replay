# ParticleReplay

Explore 10,000 proton–proton collisions recorded by CMS at CERN.

**[Open ParticleReplay →](https://markusmade.github.io/particle-replay/)**

[![Open ParticleReplay: watch a collision, select a mass range in Discover and inspect a pair’s mass and opening angle.](docs/demo.gif)](https://markusmade.github.io/particle-replay/)

Independent educational project using [CERN Open Data](docs/PROVENANCE.md). Not affiliated with CERN or CMS.

## Development

You need Node.js 24 (see [docs/QUALITY.md](docs/QUALITY.md) for the full setup and quality checks).

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run dev
```

Before opening a pull request, run the full check suite:

```sh
npm run check
```
