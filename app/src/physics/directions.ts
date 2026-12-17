import type { FourVector } from './mass';

/** Spatial angle, independent of the display camera. Both momenta must be nonzero. */
export function openingAngle(a: FourVector, b: FourVector) {
  const normalize = ([, x, y, z]: FourVector) => {
    const length = Math.hypot(x, y, z);
    if (!Number.isFinite(length) || length === 0) throw new Error('Undefined momentum direction');
    return [x / length, y / length, z / length];
  };
  const [x, y, z] = normalize(a);
  const [u, v, w] = normalize(b);
  const cross = Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u);
  return Math.atan2(cross, x * u + y * v + z * w) * 180 / Math.PI;
}
