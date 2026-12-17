# ParticleReplay — licence and third-party notices

## Data included in `public/data`

Thomas McCauley (2014), **Dimuon event information derived from the Run2010B public Mu dataset**. CERN Open Data Portal. [Record 700](https://opendata.cern.ch/record/700), [DOI 10.7483/OPENDATA.CMS.CB8H.MFFA](https://doi.org/10.7483/OPENDATA.CMS.CB8H.MFFA).

The record releases these data under [Creative Commons Zero v1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). The exhibit transforms `MuRun2010B_0.csv`; see `public/data/manifest.json` and `scripts/prepare.py`. Neither CMS nor CERN endorses this application. CC0 applies to the data, not to names, marks, software or the repository as a whole.

## Separate display event

The separate display event in `public/exhibits/four-muon.json` is derived from Thomas McCauley (2014), **Higgs candidate events for use in education and outreach**, CERN Open Data Portal, [record 300](https://opendata.cern.ch/record/300), [DOI 10.7483/OPENDATA.CMS.N9MJ.QEEC](https://doi.org/10.7483/OPENDATA.CMS.N9MJ.QEEC), [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/). It is an educational subset of `4lepton.ig` (Run 178424, Event 666626491).

## Software and assets

ParticleReplay’s original code is licensed under the MIT License. Third-party components retain their own licences.

The browser bundle includes React 19.3.1, React DOM 19.3.1 and scheduler 0.28.0 (MIT), as well as output helpers from Vite 8.4.0 and Rolldown 1.3.4 (MIT). React DOM retains this additional attribution: **Modernizr 3.0.0pre (Custom Build) | MIT**. The following copyright notices and common MIT terms apply to their respective portions:

```
Copyright (c) 2026 MarkusMade
Copyright (c) Meta Platforms, Inc. and affiliates.
Copyright (c) 2019-present, VoidZero Inc. and Vite contributors
Copyright (c) 2024-present VoidZero Inc. & Contributors
Copyright (c) 2017 Rollup contributors (https://github.com/rollup/rollup/graphs/contributors)
Copyright (c) 2020 Evan Wallace

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The npm development tools and platform binaries are not shipped with the static site. Data and script paths above are relative to `app/`. See `docs/SBOM.cdx.json`, `package-lock.json` and `docs/PROVENANCE.md` at the repository root for build-time components and exact registry versions. Keep this notice with the static site.

The interface uses installed system fonts. No font files, external illustrations, photographs, logos, sound or third-party detector models are distributed here.
