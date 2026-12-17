/** Natural units: energy in GeV, momentum in GeV/c, return mass in GeV/c². */
export type FourVector = readonly [number, number, number, number];

export function pairTotals(a: FourVector, b: FourVector) {
  if (![...a, ...b].every(Number.isFinite) || a[0] < 0 || b[0] < 0) {
    throw new Error('Invalid four-momentum');
  }
  const energy = a[0] + b[0];
  const momentum2 = (a[1] + b[1]) ** 2 + (a[2] + b[2]) ** 2 + (a[3] + b[3]) ** 2;
  return { energy, momentum2 };
}

export function pairMass(a: FourVector, b: FourVector): number {
  const { energy, momentum2 } = pairTotals(a, b);
  const energy2 = energy ** 2;
  const mass2 = energy2 - momentum2;
  const tolerance = 16 * Number.EPSILON * Math.max(energy2, momentum2);
  if (!Number.isFinite(mass2) || mass2 < -tolerance) throw new Error('Invalid mass squared');
  return Math.sqrt(Math.max(0, mass2));
}
