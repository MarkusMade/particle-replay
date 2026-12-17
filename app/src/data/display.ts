import type { Point } from '../features/detectorModel';
import { localJSON } from './local';

export interface DisplayEvent {
  run: number;
  event: number;
  tracks: Point[][];
  muons: { pt: number; charge: number; points: Point[] }[];
  cells: [number, Point, Point, Point, Point][];
}

function isPoint(value: unknown): value is Point {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
}
function isLine(value: unknown): value is Point[] {
  return Array.isArray(value) && value.length >= 2 && value.every(isPoint);
}

export function decodeDisplay(raw: unknown): DisplayEvent {
  const d = raw as Partial<DisplayEvent> | null;
  if (d?.run !== 178424 || d.event !== 666626491 ||
      !Array.isArray(d.tracks) || d.tracks.length !== 163 || !d.tracks.every(isLine) ||
      !Array.isArray(d.muons) || d.muons.length !== 4 || !d.muons.every(m =>
        m && Number.isFinite(m.pt) && m.pt > 0 && (m.charge === 1 || m.charge === -1) && isLine(m.points)) ||
      !Array.isArray(d.cells) || d.cells.length !== 2398 || !d.cells.every(c =>
        Array.isArray(c) && c.length === 5 && Number.isFinite(c[0]) && c.slice(1).every(isPoint))) {
    throw new Error('Invalid four-muon display file');
  }
  return d as DisplayEvent;
}

export async function loadDisplay(signal: AbortSignal) {
  return decodeDisplay(await localJSON('exhibits/four-muon.json', signal));
}
