# Data and credits

ParticleReplay’s original code is licensed under the [MIT License](../LICENSE). The two CERN datasets below are CC0 1.0. Third-party components retain their own licences; see the [distribution notices](../app/THIRD_PARTY_NOTICES.md) and [software inventory](SBOM.cdx.json).

## Rebuild the data

Save [MuRun2010B_0.csv](https://opendata.cern.ch/record/700/files/MuRun2010B_0.csv) and [4lepton.ig](https://opendata.cern.ch/record/300/files/4lepton.ig) in `.local/source/`. From the repository root, use Python 3.9+ and an empty `.local/rebuild/` directory. Both scripts check the input SHA-256 before writing.

```sh
python3 app/scripts/prepare.py .local/source/MuRun2010B_0.csv --out .local/rebuild/data
python3 app/scripts/prepare_display.py .local/source/4lepton.ig --out .local/rebuild/exhibits/four-muon.json
diff -qr app/public .local/rebuild
```

The comparison should print nothing. The [offline tests](../app/tests/test_prepare.py) also check the JSON inventory and payload digests without the originals.

## DATA-001 — dimuon pairs

Thomas McCauley (2014), [Dimuon event information derived from the Run2010B public Mu dataset](https://opendata.cern.ch/record/700), DOI `10.7483/OPENDATA.CMS.CB8H.MFFA`, [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/). Of the 100,000 selected events, Replay and Discover use the entire first numbered file in source order. This is not a random sample.

- Retrieved `MuRun2010B_0.csv` on 2026-12-01. SHA-256 `7af9206099dca53393c4ef4696be70f29da3bfecdc881b0d5f5bb48e9d612628`, 1,515,458 bytes; Adler-32 matches record.
- Header: `Run,Event,Type1,E1,px1 ,py1,pz1,pt1,eta1,phi1,Q1,Type2,E2,px2,py2,pz2,pt2,eta2,phi2,Q2,M`. There is a trailing space on the first `px1` label. The file has 10,000 rows, 21 fields per row and 10,000 distinct (Run, Event) pairs.
- Record selection: exactly two muons, at least one high-quality global muon, pair mass 2–110 GeV in natural units. `E` in GeV, momentum in GeV/c, mass in GeV/c², `phi` in radians; `eta` dimensionless. Type codes retained at source; no inferred particle parent or timing.
- [Generated manifest](../app/public/data/manifest.json): 10,000 validated, 0 excluded. The [parser](../app/scripts/prepare.py) writes the first 32 rows and ten subsequent chunks. Each row is `[sourceLine, run, event, sourceMass, muon1, muon2]`; each muon is `[Q,E,px,py,pz]` as published strings. The source type, pt, eta and phi fields are validated but not exported. Mass and histogram counts are computed in the client.
- SHA-256 of `starter.json` followed by the ten chunks in manifest order: `726c5ba2fac1c33a1a33130545bbb071fb572f8094938f02b54bc6f74c048ff4`.

## DATA-002 — recorded track display

Thomas McCauley (2014), [Higgs candidate events for use in education and outreach](https://opendata.cern.ch/record/300), DOI `10.7483/OPENDATA.CMS.N9MJ.QEEC`. The [record metadata](https://opendata.cern.ch/api/records/300) specifies CC0-1.0, and describes a selected educational subset, not a full physics analysis. The [CMS education guide](https://opendata.cern.ch/docs/cms-guide-for-education) identifies this as real collision display data. No CMS viewer code, detector model, image or logo incorporated.

- Retrieved [`4lepton.ig`](https://opendata.cern.ch/record/300/files/4lepton.ig) on 2026-12-01. Verified catalog size 4,086,175 bytes and Adler-32 `33171393`; pinned SHA-256 `bfba7aefd9784a486f9c06381acb3993d771a081330235647695a72258b25a3c`. Read only `Events/Run_178424/Event_666626491`, first of three members. Its `Event_V2` identity and GMT date identify the 13 October 2011 collision. Record 301 was considered; the smaller four-lepton archive contains the required coordinates and associations.
- The [extractor](../app/scripts/prepare_display.py) resolves `TrackHits_V1` (Tracks_V2 → Hits_V1) and `MuonGlobalPoints_V1` (GlobalMuons_V1 → Points_V1) in archive order. It retains the four published global pₜ/charges and every `energy` and `front_1`…`front_4` from `EB`, `EE`, `HB`, `HE` `RecHits_V2`, including subthreshold and negative energies. It omits timing and cell back faces. No smoothing, fitted curve generation, fabricated origin or inferred identities. Bare `nan` tokens in unrelated fields are normalized for parsing only.
- Consulted the CMS outreach exporter for coordinate conventions and association semantics: [ISpyTrack.cc](https://github.com/cms-outreach/ispy-analyzers/blob/master/src/ISpyTrack.cc), [ISpyMuon.cc](https://github.com/cms-outreach/ispy-analyzers/blob/master/src/ISpyMuon.cc), [ISpyEBRecHit.cc](https://github.com/cms-outreach/ispy-analyzers/blob/master/src/ISpyEBRecHit.cc). The conversion from CMS global positions (cm) to display positions is division by 100. No implementation copied.
- Shipped `app/public/exhibits/four-muon.json`, SHA-256 `aa235d37e96514882c47bdf659e70e4ac742330ebcb1654e41c84e699ba63d7a`, 369,588 bytes.

## Additional sources consulted
| Date | Source URL, title/author | Purpose | Incorporated content? |
|---|---|---|---|
| 2026-12-01 | [Record metadata](https://opendata.cern.ch/api/records/700), CERN Open Data Portal | Cross-check files: one 100k aggregate and ten numbered 10k splits, not eleven independent samples. Split 0: 1,515,458 bytes; Adler-32 `fcc5312a`. | Metadata and attribution; no logos or site assets. |
| 2026-12-01 | [CMS educational notebooks](https://opendata.cern.ch/record/5101); [CMS HEP tutorial](https://opendata.cern.ch/record/50) | Educational context; further reading | Ordinary link to 5101 only. No notebook code or illustrations. |
| 2026-12-01 | GitHub Actions official repositories: [checkout](https://github.com/actions/checkout), [setup-node](https://github.com/actions/setup-node), [upload-pages-artifact](https://github.com/actions/upload-pages-artifact), [deploy-pages](https://github.com/actions/deploy-pages) | Manual Pages workflow references | GitHub release, commit and license APIs checked: respectively v7.0.1, v7.1.0, v5.0.0, v5.0.1; MIT. References pinned by commit in workflow. No action code bundled or run. |
| 2026-12-05 | [Large Hadron Collider](https://home.cern/resources/faqs/facts-and-figures-about-lhc), CERN; [speed of light in vacuum](https://physics.nist.gov/cgi-bin/cuu/Value?c), NIST/CODATA | Beam and light-speed context. DATA-001 contains no flight times. | Scientific facts in original wording only. |
| 2026-12-05 | S. Navas et al. (Particle Data Group), [J/ψ(1S) listing, pp. 1–2](https://pdg.lbl.gov/2024/listings/rpp2024-list-J-psi-1S.pdf); Nobel Prize Outreach, [Samuel C. C. Ting: Work](https://www.nobelprize.org/prizes/physics/1976/ting/facts/) | Reference mass 3096.900 MeV/c², dimuon decay mode and independent discoveries in 1974. The counts in Discover come from the CMS file, not from either reference. | Facts and ordinary links only. No PDF, table, photograph or quotation distributed. |
| 2026-12-15 | GitHub Docs: [private project sites](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites), [Pages REST API](https://docs.github.com/en/rest/pages/pages#get-a-github-pages-site), [CLI in workflows](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-github-cli) | Ownership, visibility, private subdomains and deployment checks | Technical reference only. No access to the owner's GitHub account or settings. |
| 2026-12-15 | [Vite public base path](https://vite.dev/guide/build.html#public-base-path), [MDN Request.credentials](https://developer.mozilla.org/en-US/docs/Web/API/Request/credentials), [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/) | Relative asset paths, same-origin requests and registry advisory checks | Behaviour and interface definitions only. No new dependencies or copied code. |
| 2026-12-15 | GitHub [global advisories API](https://docs.github.com/en/rest/security-advisories/global-advisories#list-global-security-advisories), official action tags and [upload-pages-artifact v5.0.0 definition](https://github.com/actions/upload-pages-artifact/blob/v5.0.0/action.yml) | [Version-specific review](QUALITY.md#security-and-hosting) including the nested `actions/upload-artifact` v7.0.0 reference | Public package and action metadata only. No action was executed. |
| 2026-12-15 | GitHub Docs: [plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [project site URLs](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), [custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) | Public demo link, manual activation and deployment permissions | Configuration reference only. No new dependencies or assets. |

### Direct package review
Official `https://registry.npmjs.org/<package>/<version>` metadata consulted 2026-12-01. React and react-dom 19.3.1 (Meta, MIT); @types/react 19.3.3 and @types/react-dom 19.3.0 (DefinitelyTyped, MIT); Vite 8.4.0 (Vite contributors, MIT); Vitest 5.1.2 (Vitest contributors, MIT); TypeScript 5.9.3 (Microsoft, Apache-2.0); ESLint 10.16.0 and typescript-eslint 8.74.0 (respective contributors, MIT). No install/preinstall/postinstall scripts declared by these exact direct packages. TypeScript 5.9 fits the lint parser's `<6.1.0` peer range.

Also reviewed @types/node 24.19.4 (DefinitelyTyped, MIT; no install scripts) for Node-based test imports.

### Toolchain and transitive review
Owner-approved development runtime: official Node.js 24.23.0 Darwin arm64 archive from `https://nodejs.org/dist/v24.23.0/`, SHA-256 `fceeebf57c1f4f18aa6aa92114e60e3a55fa8a31210fffac52a2886b24a957c6`, npm 11.21.3. Verified against upstream SHASUMS, inspected archive paths and verified the executable's macOS signature. Local tool only; not distributed. `package-lock.json` records 162 public npm entries with SHA-512 integrity; all have declared license expressions. The only flagged install hook is fsevents 2.3.3 (`node-gyp rebuild`); installation uses `--ignore-scripts`. Only React, React DOM and scheduler are production npm dependencies.

[CycloneDX inventory](SBOM.cdx.json) generated with `npm sbom --sbom-format=cyclonedx --package-lock-only --offline`. Reconciled all 162 names, versions, license IDs and SHA-512 hashes with the lock; 136 entries installed here, 26 optional entries absent. Exact expression counts: MIT 119, Apache-2.0 15, MPL-2.0 12, BSD-2-Clause 6, ISC 6, BlueOak-1.0.0 2, BSD-3-Clause 2. Only the browser portions listed in [the distribution notice](../app/THIRD_PARTY_NOTICES.md) ship with the site.

Among installed packages without a separately named license file, esrecurse, imurmurhash and natural-compare carry notices in README/source; @humanfs/types declares Apache 2.0 in its README; the Rolldown native binding matches the MIT licensed Rolldown package and repository. All five are tooling, not distributed binaries. Lightning CSS and its platform packages are MPL-2.0 build tools; no Lightning CSS source is incorporated in the authored stylesheet. Vite and Rolldown contain upstream dependency notices (`vite/LICENSE.md`, `rolldown/THIRD-PARTY-LICENSE`). The build copies `app/THIRD_PARTY_NOTICES.md` into `app/dist/` with the MIT terms, helper authors’ attribution and Modernizr credit from React DOM.

## Detector geometry and guided events
The [playback controls](../app/src/features/Player.tsx) use original inline SVG drawings of conventional symbols. No icon set or external font is used.

The Special moments selection uses DATA-001 only. A scan of all 10,000 rows of the pinned CSV selected lines 5274 (smallest spatial angle), 4671 (largest spatial angle), 5241 (largest calculated mass) and 3 (first calculated mass in [3.0, 3.2) GeV/c²). Each caption describes that row in this split. No new assets, measurements or dependencies.

The [sectional mesh](../app/src/features/Detector.tsx), angle arc and interaction graphics are original procedural drawings in arbitrary display units. They do not model CMS dimensions, materials or hit locations. The [guide](../app/src/features/EventTour.tsx) derives angles, momentum magnitude and the energy ratio from published fields.

| View | Data used | Presentation choices |
|---|---|---|
| Replay and About | DATA-001 line 2 for the opening and signed momentum example. Playback follows CSV order. | The camera faces the plane of each pair. The incoming beams, flash and timings are illustrative. No incoming paths, light signals or flight times are supplied. |
| Beginner guide | DATA-001 lines 28 and 20, in that order, for the angle comparison and mass prediction. Line 24 for energy, signed momentum sums, pair mass and spectrum lookup. | Both prediction answers use calculated masses. The optional hints and diagrams use the same data as Replay. |
| Discover | All DATA-001 rows, grouped by calculated mass. | Each moving mark represents one pair. Its motion illustrates grouping. Bar height uses a square-root count scale. |
| Tracks | DATA-002 only, including the guide’s final step. | Hit positions, cell faces and fitted paths share one spatial scale. The metre bar uses the same projection. Scan order is illustrative. |

## Images and visual references

The [README preview](demo.gif) is a 10-second recording of the app captured locally in WebKit on 16 December 2026. It starts with DATA-001 line 2. In **Discover**, the pointer selects the 10–<12 GeV/c² bar (872 pairs) and opens its first pair (line 20, event 90916331). The final view shows the calculated pair mass of 11.290 GeV/c² and the 3D opening angle of 145.3°. The animations are sped up for the demo.

Three visual references informed contrast, wire density and spacing. Redistribution rights were not established. No files or artwork from these references are included.
