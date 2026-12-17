import type { Collision } from './events';

export const BIN_WIDTH = 2;
// Reference mass rounded from the PDG listing; this locates a window, not a parent particle.
export const JPSI_BIN = Math.floor(3.097 / BIN_WIDTH);
export interface MassBin { low: number; events: Collision[] }

export function histogram(events: Collision[]): MassBin[] {
  // Keep the educational window visible even if a narrow sample has empty bins.
  const count = events.some(e => e.mass >= 110) ? 56 : 55;
  const bins: MassBin[] = Array.from({ length: count }, (_, i) => ({ low: i * BIN_WIDTH, events: [] }));
  for (const e of events) bins[Math.min(55, Math.floor(e.mass / BIN_WIDTH))].events.push(e);
  return bins;
}

export function rangeLabel(low: number) {
  return low === 110 ? '≥110' : `${low}–<${low + BIN_WIDTH}`;
}

// A rounded label must still belong to the bin selected with the unrounded mass.
export function formatPairMass(mass: number) {
  const upper = (Math.floor(mass / BIN_WIDTH) + 1) * BIN_WIDTH;
  for (const digits of [3, 5]) {
    const label = mass.toFixed(digits);
    if (mass >= 110 || Number(label) < upper) return label;
  }
  return `<${upper}`;
}

export function summarizeJpsiRegion(events: Collision[]) {
  let below = 0, middle = 0, above = 0;
  let first: Collision | undefined;
  for (const event of events) {
    if (event.mass < 2.8 || event.mass >= 3.4) continue;
    if (event.mass < 3.0) below++;
    else if (event.mass < 3.2) {
      middle++;
      first ??= event;
    } else above++;
  }
  return { below, middle, above, first };
}
