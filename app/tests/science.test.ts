import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodeChunk, decodeStarter, loadStarter, nextIndex, randomIndex, sampleChunks, validateOrder } from '../src/data/events';
import { BIN_WIDTH, formatPairMass, histogram, JPSI_BIN, rangeLabel, summarizeJpsiRegion } from '../src/data/histogram';
import { pairMass, pairTotals } from '../src/physics/mass';
import { openingAngle } from '../src/physics/directions';
import { massExample, tour } from '../src/features/EventTour';
import { moments } from '../src/features/SpecialMoments';
import { decodeDisplay } from '../src/data/display';
import { pairCamera, projection } from '../src/features/Detector';
import type { FourVector } from '../src/physics/mass';

// Synthetic analytic fixture; real rows are read separately from public/data.
const rest = [2, '01', '02', '10', ['1', '5', '3', '0', '4'], ['-1', '5', '-3', '0', '-4']];
function readData(name: string) {
  return JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8'));
}

it('retains the record-300 hit associations, four global fits and calibrated cell energies', () => {
  const raw = JSON.parse(readFileSync(new URL('../public/exhibits/four-muon.json', import.meta.url), 'utf8'));
  const event = decodeDisplay(raw);
  expect(event.tracks.flat()).toHaveLength(2103);
  expect(event.tracks[0][0]).toEqual([-.0469727, -.0118539, .0957754]);
  expect(event.muons[0].points.at(-1)).toEqual([1.91422, -.747668, 10.4309]);
  expect(event.muons.map(m => [m.charge, m.pt, m.points.length])).toEqual([
    [-1, 25.0167, 21], [1, 30.6535, 21], [-1, 15.6571, 21], [1, 8.51924, 21],
  ]);
  expect([.5, 1, 3].map(cut => event.cells.filter(([e]) => e >= cut).length)).toEqual([546, 288, 48]);
  expect(Math.min(...event.cells.map(([e]) => e))).toBe(-.778961);
  expect(() => decodeDisplay({ ...raw, event: 90830792 })).toThrow();
  raw.tracks[0][0][2] = null;
  expect(() => decodeDisplay(raw)).toThrow();
});

describe('mass in GeV/c²', () => {
  it('handles rest, opposite momenta and collinear lightlike vectors', () => {
    expect(pairMass([1, 0, 0, 0], [2, 0, 0, 0])).toBe(3);
    expect(pairMass([5, 3, 0, 4], [5, -3, 0, -4])).toBe(10);
    expect(pairMass([5, 3, 0, 4], [5, 3, 0, 4])).toBe(0);
  });
  it('clamps only relative binary64 roundoff and rejects invalid values', () => {
    expect(pairMass([1, 1 + Number.EPSILON, 0, 0], [0, 0, 0, 0])).toBe(0);
    for (const e of [1, 1e-12, 1e80]) {
      expect(() => pairMass([e, e * 1.01, 0, 0], [0, 0, 0, 0])).toThrow();
    }
    for (const e of [Infinity, NaN, -1, 1e308]) {
      expect(() => pairMass([e, 0, 0, 0], [0, 0, 0, 0])).toThrow();
    }
  });
});

it('computes spatial angles independently of energies, including parallel and antiparallel cases', () => {
  expect(openingAngle([5, 0, 0, 2], [12, 0, 0, 8])).toBe(0);
  expect(openingAngle([5, 0, 0, 2], [12, 0, 0, -8])).toBe(180);
  expect(openingAngle([5, 0, 0, 2], [12, 0, -8, 0])).toBe(90);
  expect(() => openingAngle([1, 0, 0, 0], [1, 0, 0, 1])).toThrow();
});

it('verifies the three guide identities and the advertised contrasts against the real starter split', () => {
  const rows = decodeChunk(readData('starter.json'));
  const angles = rows.map(r => openingAngle(r.muons[0].vector, r.muons[1].vector));
  const ratios = rows.map(r => {
    const energies = r.muons.map(m => m.vector[0]);
    return Math.max(...energies) / Math.min(...energies);
  });
  const selected = [angles.indexOf(Math.min(...angles)), angles.indexOf(Math.max(...angles)), ratios.indexOf(Math.max(...ratios))];
  const examples = tour.filter(s => s.view === 'Replay');
  expect(examples.map(s => [s.run, s.event])).toEqual([...selected, selected[2], selected[2]].map(i => [rows[i].run, rows[i].event]));
  expect(angles[selected[0]].toFixed(1)).toBe('9.5');
  expect(angles[selected[1]].toFixed(1)).toBe('145.3');
  expect(ratios[selected[2]].toFixed(1)).toBe('53.3');
  const [a, b, example] = selected.map(i => rows[i]);
  const totals = (row: typeof example) => pairTotals(row.muons[0].vector, row.muons[1].vector);
  expect(totals(a).energy).toBeGreaterThan(totals(b).energy);
  expect(a.mass).toBeLessThan(b.mass);
  expect([a, b].map(row => [totals(row).energy.toFixed(2), row.mass.toFixed(3)])).toEqual([
    ['53.89', '3.190'], ['12.60', '11.290'],
  ]);
  expect(totals(example).energy).toBeCloseTo(170.93072, 8);
  expect(Math.sqrt(totals(example).momentum2)).toBeCloseTo(170.67773649, 8);
  expect(example.mass.toFixed(5)).toBe('9.29631');
  expect(example.sourceMass).toBe('9.29907');
});

it('places pairs on a bin boundary in the higher interval, including the overflow bin', () => {
  const [row] = decodeChunk([rest]);
  const bins = histogram([1.999999, 2, 109.999999, 110, 115].map(mass => ({ ...row, mass })));
  expect(BIN_WIDTH).toBe(2);
  expect(bins.filter(b => b.events.length).map(b => [rangeLabel(b.low), b.events.map(e => e.mass)])).toEqual([
    ['0–<2', [1.999999]], ['2–<4', [2]], ['108–<110', [109.999999]], ['≥110', [110, 115]],
  ]);
});

it('keeps a mass just below an edge distinct from a mass on the edge', () => {
  expect(formatPairMass(1.999999)).toBe('<2');
  expect(formatPairMass(2)).toBe('2.000');
});

it('matches the four captioned moments to their selection rules across the entire file', () => {
  const rows = decodeChunk(readData('starter.json'));
  for (const { file } of readData('manifest.json').chunks) rows.push(...decodeChunk(readData(file)));
  const angles = rows.map(r => openingAngle(r.muons[0].vector, r.muons[1].vector));
  const masses = rows.map(r => r.mass);
  const indices = [angles.indexOf(Math.min(...angles)), angles.indexOf(Math.max(...angles)),
    masses.indexOf(Math.max(...masses)), masses.findIndex(m => m >= 3 && m < 3.2)];
  expect(rows).toHaveLength(10_000);
  expect(indices.map(i => [rows[i].run, rows[i].event])).toEqual(moments.map(m => [m.run, m.event]));
  expect(indices.map(i => rows[i].line)).toEqual([5274, 4671, 5241, 3]);
  const [a, b] = rows[indices[0]].muons;
  expect(Math.round(b.vector[0] / a.vector[0])).toBe(49);
  const [left, right] = rows[indices[1]].muons.map(m => m.vector);
  expect(angles[indices[1]]).toBeLessThan(180);
  expect(angles[indices[1]].toFixed(1)).toBe('180.0');
  expect(Math.hypot(left[1] + right[1], left[2] + right[2], left[3] + right[3])).toBeLessThan(1);
  const energy = rows[indices[2]].muons[0].vector[0];
  expect(Math.round(energy)).toBe(149);
  expect(energy).toBeGreaterThan(left[0] + right[0]);
  expect(masses[indices[2]].toFixed(3)).toBe('109.201');
});

it('projects every shipped pair into its own plane with the true opening angle', () => {
  const rows = decodeChunk(readData('starter.json'));
  for (const { file } of readData('manifest.json').chunks) rows.push(...decodeChunk(readData(file)));
  const pairs = rows.map(r => [r.muons[0].vector, r.muons[1].vector]);
  // Collinear vectors have no unique normal; include the special y-axis case.
  pairs.push([[1, 0, 1, 0], [1, 0, -1, 0]], [[1, 0, 0, 1], [1, 0, 0, 2]]);
  let maxError = 0;
  for (const [a, b] of pairs) {
    const project = projection(pairCamera(a, b), false);
    const tip = ([, x, y, z]: FourVector) => {
      const length = Math.hypot(x, y, z);
      return project([100 * x / length, 100 * y / length, 100 * z / length]);
    };
    const [p, q] = [tip(a), tip(b)];
    const drawn = Math.atan2(Math.abs(p.x * q.y - p.y * q.x), p.x * q.x + p.y * q.y) * 180 / Math.PI;
    maxError = Math.max(maxError, Math.abs(drawn - openingAngle(a, b)));
  }
  expect(rows).toHaveLength(10_000);
  expect(maxError).toBeLessThan(1e-9);
});

it('preserves string IDs and published values; rejects malformed local data', () => {
  expect(decodeChunk([rest])[0]).toMatchObject({ run: '01', event: '02', mass: 10, sourceMass: '10' });
  for (const value of [null, [{}], [rest.slice(1)], [[2, '1', '9', '', ...rest.slice(4)]],
    [[...rest.slice(0, 4), ['1', '4', 'NaN', '0', '3'], rest[5]]]]) {
    expect(() => decodeChunk(value)).toThrow();
  }
  expect(() => validateOrder(decodeChunk([rest, rest]))).toThrow();
});

it('distinguishes an empty starter from a truncated or shifted first page before playback', () => {
  const rows = readData('starter.json');
  expect(decodeStarter([])).toEqual([]);
  expect(() => decodeStarter(rows.slice(0, -1))).toThrow(/starter/);
  const nextRow = readData('events-00.json')[0];
  expect(() => decodeStarter([...rows.slice(1), nextRow])).toThrow(/source row/);
  expect(() => decodeStarter([...rows.slice(0, -1), nextRow])).toThrow(/source row/);
});

it('requests public event data without credentials and reports a missing file before parsing HTML', async () => {
  const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Not found', { status: 404 }));
  try {
    const { signal } = new AbortController();
    await expect(loadStarter(signal)).rejects.toThrow('Could not load data/starter.json (404)');
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/data\/starter\.json$/), {
      signal, mode: 'same-origin', credentials: 'omit', redirect: 'error',
    });
  } finally {
    request.mockRestore();
  }
});

it('rejects a truncated sample, a different source or a redirected chunk before loading', () => {
  const manifest = readData('manifest.json');
  const chunks = manifest.chunks.slice(0, -1);
  expect(() => sampleChunks({ ...manifest, chunks, valid: 9032 }, 32)).toThrow();
  expect(() => sampleChunks({ ...manifest, doi: 'different' }, 32)).toThrow();
  expect(() => sampleChunks(manifest, 31)).toThrow();
  manifest.chunks[0].file = '../starter.json';
  expect(() => sampleChunks(manifest, 32)).toThrow();
});

it('bins half-open boundaries and retains overflow, zero counts and identity', () => {
  const [event] = decodeChunk([rest]);
  const values = [0, 1.99999, 2, 109.9, 110].map(mass => ({ ...event, mass }));
  const bins = histogram(values);
  expect(bins[0].events).toEqual(values.slice(0, 2));
  expect(bins[1].events[0]).toBe(values[2]);
  expect(bins[54].events).toEqual([values[3]]);
  expect(bins[55].events).toEqual([values[4]]);
  expect(rangeLabel(110)).toBe('≥110');
  expect(histogram([]).every(b => b.events.length === 0)).toBe(true);
});

it('wraps and chooses a different event when possible', () => {
  expect(nextIndex(0, -1, 32)).toBe(31);
  expect(nextIndex(31, 1, 32)).toBe(0);
  expect(randomIndex(31, 32, () => 0)).toBe(0);
  expect(randomIndex(0, 32, () => 0.999)).toBe(31);
  expect(randomIndex(0, 1)).toBe(0);
  expect(() => nextIndex(0, 1, 0)).toThrow();
});

it('counts adjacent mass windows once at each boundary and picks the first central row', () => {
  const [event] = decodeChunk([rest]);
  const sample = [2.79, 2.8, 3.18, 3, 3.2, 3.4].map(mass => ({ ...event, mass }));
  expect(summarizeJpsiRegion(sample)).toEqual({ below: 1, middle: 2, above: 1, first: sample[2] });
  expect(summarizeJpsiRegion([sample[4]])).toEqual({ below: 0, middle: 0, above: 1, first: undefined });
});

it('accounts for every shipped event and reproduces independent discrepancy statistics', () => {
  const manifest = readData('manifest.json');
  const starter = decodeStarter(readData('starter.json'));
  expect(starter.length).toBe(manifest.starter);
  const sample = [...starter];
  for (const chunk of sampleChunks(manifest, starter.length)) {
    const part = decodeChunk(readData(chunk.file));
    expect(part.length).toBe(chunk.count);
    sample.push(...part);
  }
  validateOrder(sample);
  expect(sample).toHaveLength(10_000);
  const bins = histogram(sample);
  expect(bins.reduce((n, bin) => n + bin.events.length, 0)).toBe(manifest.valid);
  expect(formatPairMass(sample[6813 - 2].mass)).toBe('1.99998');
  expect(formatPairMass(sample[2514 - 2].mass)).toBe('9.99970');
  expect(bins.every(bin => bin.events.every(row => {
    const displayed = Number(formatPairMass(row.mass));
    return displayed >= bin.low && displayed < bin.low + BIN_WIDTH;
  }))).toBe(true);
  const exampleBin = bins.find(bin => bin.low === 8)!;
  expect(exampleBin.events).toHaveLength(1046);
  expect(exampleBin.events).toContainEqual(expect.objectContaining(massExample));
  const featured = bins[JPSI_BIN];
  expect(featured.low).toBe(2);
  expect(featured.events).toHaveLength(3404);
  expect(summarizeJpsiRegion(featured.events)).toMatchObject({
    below: 342, middle: 942, above: 200, first: { run: '146436', event: '90862225' },
  });
  expect(bins.every(bin => bin === featured || bin.events.length < featured.events.length)).toBe(true);
  const deltas = sample.map(e => Math.abs(e.mass - Number(e.sourceMass))).sort((a, b) => a - b);
  expect(deltas.at(-1)).toBeCloseTo(manifest.absMassDifferenceGeV.max, 8);
  expect(deltas[9899]).toBeCloseTo(manifest.absMassDifferenceGeV.p99NearestRank, 8);
  expect((deltas[4999] + deltas[5000]) / 2).toBeCloseTo(manifest.absMassDifferenceGeV.median, 8);
});
