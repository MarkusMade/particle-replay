# Verification notes

ParticleReplay is a static React and TypeScript app. It [calculates invariant mass](../app/src/physics/mass.ts) from published energies and momenta. Replay shows directions, not measured trajectories or flight times. Tracks shows a separate 2011 collision. These educational selections are unsuitable for a full physics analysis.

## Check one collision

Choose **Watch a proton collision → Details → Source values**. The first pair is Run 146436, Event 90830792, line 2 of `MuRun2010B_0.csv`.

| Muon | Energy (GeV) | pₓ (GeV/c) | pᵧ (GeV/c) | p𝓏 (GeV/c) |
|---|---:|---:|---:|---:|
| 1 | 19.1712 | 3.81713 | 9.04323 | −16.4673 |
| 2 | 5.43984 | −0.362592 | 2.62699 | −4.74849 |

Both point in the negative z direction but have opposite signs along x. Drag to rotate the view. The projected angle changes while the spatial angle stays **15.3°**.

Add the energies and the momentum vectors separately. In natural units (`c = 1`), `M² = (E₁ + E₂)² − |p⃗₁ + p⃗₂|²`. Under **Details → Pair mass**, compare the calculated **2.73234 GeV/c²** with the published **2.73205 GeV/c²**. Choose **Follow the calculation** for the intermediate steps.

### Why the values differ

The largest gap is on CSV line 320, Run 146514, Event 147609488. Total energy is 3,390.10306 GeV and net momentum is about 3,390.07571 GeV/c. Their squares nearly cancel in natural units, so rounding the inputs can greatly affect the small difference. The printed components give **13.61685 GeV/c²**; the file reports **11.3253 GeV/c²**.

Two checks distinguish arithmetic from source precision:

- **Arithmetic.** The [mass calculation](../app/src/physics/mass.ts) allows a negative squared result only within `16 × binary64 epsilon × max(E², |p|²)` of zero to cover rounding in the sums, products and subtraction. Larger negative results are rejected. The [Python tests](../app/tests/test_prepare.py) compare the binary64 calculation with a decimal reference using `(E − |p|)(E + |p|)` for all 10,000 rows. All masses agreed within 10⁻⁸ GeV/c².
- **Printed digits.** Allow half a unit in the last printed decimal of each input. For a sum `s` with combined allowance `h`, its square can change by at most `2|s|h + h²`. Summing the bounds for energy, each momentum component and published mass covers the difference in squared masses for all 10,000 pairs. This is consistent with rounding, not proof of its cause or an experimental uncertainty. The median absolute mass difference was 0.0000523 GeV/c² and the 99th percentile was 0.001678 GeV/c².

## Data

Both [CERN extracts](PROVENANCE.md#rebuild-the-data) reproduced all 13 shipped JSON files byte for byte. The [manifest](../app/public/data/manifest.json) records 10,000 accepted pairs and no exclusions. The separate Tracks event contains 163 tracker polylines, four global muon fits and 2,398 cell faces.

The [science tests](../app/tests/science.test.ts) check the opening angle and mass bin of every pair. Discover bins the unrounded mass, including the lower edge and excluding the upper edge. Bar height represents the square root of the count.

- **Bin edges:** Two calculated masses would round up to the next bin at three decimal places. Replay and Discover show **1.99998** (CSV line 6813) and **9.99970** (line 2514) GeV/c² instead. These extra digits clarify bin membership, not measurement precision.
- **Peak:** Three consecutive 0.2 GeV/c² windows starting at 2.8, 3.0 and 3.2 contain 342, 942 and 200 pairs. The central window includes 852 opposite-sign and 90 same-sign pairs. A peak near the J/ψ mass cannot identify an individual pair’s parent.

## Run locally

Download and unzip the repository or clone it. With Node.js 24 installed, run these commands from the project folder:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
```

Double-click `app/dist/ParticleReplay.html` to open it in your browser. The file includes the event data and works offline. You can move it anywhere.

For development, use `npm run dev` and open the local address printed in the terminal. Stop with **Ctrl+C**.

## Local checks

Run `npm run check` to test and build `app/dist/` (requires Python 3.9+). Use `npm run preview` to inspect the server version locally.

ESLint, 19 Vitest tests, eight Python tests, strict TypeScript and the production build passed on macOS with Node 24.23.0 and npm 11.21.3. The [site checks](../app/tests/site.mjs) verified the content security and referrer policies, checked the embedded data and notices, and served all 18 files byte for byte at both `/particle-replay/` and `/`.

## Browser checks

`npm run test:e2e -- --offline` opens the standalone file directly in macOS WebKit. The spectrum, mobile Tracks view and About checks passed without any network requests.

After building, run `npm run test:e2e` on macOS with WebKit and the Swift compiler. The [WebKit matrix](../app/tests/browser.py) passed all 52 cases at 11 viewport sizes on 16 December 2026 with `index-CPrxJ4MX.js`. After the rounding change, the spectrum check and a 390 × 844 capture confirmed that the first bin shows 1.99998 GeV/c² in both the preview and the event list.

The [interaction checks](../app/tests/browser-checks.js) cover retries, playback, keyboard focus, comparison, all 55 bins, reduced motion, enlarged text, the eight guide topics and the four-muon display.

All 377 frames of the 1280 × 640 [README preview](demo.gif) were checked against the original WebKit captures. The 11-second loop uses 20 ms frames during motion and holds the final reading for 2.2 seconds. In a local test, WebKit displayed the opening text after receiving 8 KiB.

**Limits:** the automated runs used a controlled clock. Run `python3 app/tests/browser.py --foreground` on a visible desktop to measure actual frame intervals. Physical touch, other browser engines and independent usability sessions remain unverified.

## Security

On 16 December 2026, `npm audit --package-lock-only --ignore-scripts --audit-level=high` reported no known vulnerabilities. All 162 locked packages matched the [inventory](SBOM.cdx.json). All 136 locally available archives matched their SHA-512 digests; 26 optional packages were absent.

The [data loader](../app/src/data/local.ts) reads embedded data in the offline file. On the local server it only requests same-origin files, omits credentials and rejects redirects. The app keeps selections in memory and uses no analytics.
