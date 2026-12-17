import { pairMass, type FourVector } from '../physics/mass';
import { localJSON } from './local';

export interface Muon {
  charge: string;
  printed: string[];
  vector: FourVector;
}

export interface Collision {
  line: number;
  run: string;
  event: string;
  sourceMass: string;
  mass: number;
  muons: [Muon, Muon];
}

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const starterCount = 32;

function isNumberText(value: unknown): value is string {
  return typeof value === 'string' && numeric.test(value) && Number.isFinite(Number(value));
}

function decodeMuon(raw: unknown): Muon {
  if (!Array.isArray(raw) || raw.length !== 5) throw new Error('Invalid muon fields');
  const [charge, ...printed] = raw;
  if ((charge !== '1' && charge !== '-1') || !printed.every(isNumberText)) {
    throw new Error('Invalid charge or momentum');
  }
  const [e, x, y, z] = printed.map(Number);
  if (e <= 0 || Math.hypot(x, y, z) === 0) throw new Error('Undefined momentum direction');
  return { charge, printed, vector: [e, x, y, z] };
}

export function decodeChunk(raw: unknown): Collision[] {
  if (!Array.isArray(raw)) throw new Error('Invalid event list');
  return raw.map((row: unknown) => {
    if (!Array.isArray(row) || row.length !== 6) throw new Error('Invalid event fields');
    const [line, run, event, sourceMass, a, b] = row;
    if (!Number.isSafeInteger(line) || line < 2 ||
        typeof run !== 'string' || !/^\d+$/.test(run) ||
        typeof event !== 'string' || !/^\d+$/.test(event) ||
        !isNumberText(sourceMass) || Number(sourceMass) < 0) {
      throw new Error('Invalid event identity or mass');
    }
    const muons: [Muon, Muon] = [decodeMuon(a), decodeMuon(b)];
    return { line, run, event, sourceMass, muons, mass: pairMass(muons[0].vector, muons[1].vector) };
  });
}

export function validateOrder(rows: Collision[]) {
  const ids = new Set(rows.map(r => `${r.run}:${r.event}`));
  if (ids.size !== rows.length) throw new Error('Duplicate event identity');
  // Line 1 is the header. This split has no excluded rows, even in the starter.
  if (rows.some((r, i) => r.line !== i + 2)) throw new Error('Missing or unordered source row');
  return rows;
}

export function decodeStarter(raw: unknown) {
  const rows = decodeChunk(raw);
  if (rows.length && rows.length !== starterCount) throw new Error('Incomplete starter sample');
  return validateOrder(rows);
}

export async function loadStarter(signal: AbortSignal) {
  return decodeStarter(await localJSON('data/starter.json', signal));
}

interface Manifest {
  version: number;
  doi: string;
  starter: number;
  valid: number;
  chunks: { file: string; count: number }[];
}

// The captions and examples describe one complete split. Reject even an
// internally consistent shorter manifest before requesting any of its chunks.
export function sampleChunks(raw: unknown, loadedCount: number) {
  const manifest = raw as Partial<Manifest> | null;
  if (manifest?.version !== 1 || manifest.doi !== '10.7483/OPENDATA.CMS.CB8H.MFFA' ||
      manifest.valid !== 10_000 || manifest.starter !== starterCount || loadedCount !== manifest.starter ||
      !Array.isArray(manifest.chunks) || manifest.chunks.length !== 10) {
    throw new Error('Starter does not match data manifest');
  }
  let remaining = manifest.valid - starterCount;
  for (const [i, chunk] of manifest.chunks.entries()) {
    if (chunk?.file !== `events-${String(i).padStart(2, '0')}.json` || chunk.count !== Math.min(1000, remaining)) {
      throw new Error('Invalid chunk manifest');
    }
    remaining -= chunk.count;
  }
  return manifest.chunks;
}

export async function loadSample(starter: Collision[], signal: AbortSignal) {
  const chunks = sampleChunks(await localJSON('data/manifest.json', signal), starter.length);
  const rows = [...starter];
  // Overlap two local reads, but always append in manifest order.
  for (let i = 0; i < chunks.length; i += 2) {
    const parts = await Promise.all(chunks.slice(i, i + 2).map(async chunk => {
      const part = decodeChunk(await localJSON(`data/${chunk.file}`, signal));
      if (part.length !== chunk.count) throw new Error('Incomplete event chunk');
      return part;
    }));
    for (const part of parts) rows.push(...part);
  }
  return validateOrder(rows);
}

export function nextIndex(current: number, step: number, length: number) {
  if (!length) throw new Error('No events available');
  return ((current + step) % length + length) % length;
}

export function randomIndex(current: number, length: number, random = Math.random) {
  return length === 1 ? 0 : nextIndex(current, 1 + Math.floor(random() * (length - 1)), length);
}
