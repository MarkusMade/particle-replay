// Display geometry in arbitrary units. These regular grids and collars are
// part of the drawing, independent of the event. They never represent hits.
export type Point = readonly [number, number, number];
const vertices: Point[] = [];
const edges: { a: number; b: number; core: boolean }[] = [];
type Material = 'rim' | 'lining' | 'glass' | 'alloy';
const panels: { corners: number[]; normal: Point; material: Material }[] = [];

const startAngle = -151 * Math.PI / 180;
const sweep = 306 * Math.PI / 180;
function vertex(radius: number, angle: number, z: number) {
  vertices.push([radius * Math.cos(angle), radius * Math.sin(angle), z * 1.12]);
  return vertices.length - 1;
}

function sleeve(radius: number, halfLength: number, rings: number, core: boolean) {
  const steps = 64;
  const arc = core ? 2 * Math.PI : sweep;
  let previous: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    const current: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const p = vertex(radius, startAngle + arc * i / steps, halfLength * (2 * ring / rings - 1));
      current.push(p);
      if (i) edges.push({ a: current[i - 1], b: p, core });
      if (ring && i % 4 === 0 && !(core && i === steps)) edges.push({ a: previous[i], b: p, core });
    }
    previous = current;
  }
}

function collar(inner: number, outer: number, z: number, width: number, pieces: number, arc = sweep) {
  for (let i = 0; i < pieces; i++) {
    const lo = startAngle + i * arc / pieces;
    const hi = startAngle + (i + 1) * arc / pieces;
    const bevel = Math.min(1.7, width / 4);
    const ring = (end: number, radius: number) => [vertex(radius, lo, end), vertex(radius, hi, end),
      vertex(inner, hi, end), vertex(inner, lo, end)];
    const back = z - width / 2, front = z + width / 2;
    const [a, b, c, d] = ring(back, outer - bevel);
    const [e, f, g, h] = ring(front, outer - bevel);
    const aa = vertex(outer, lo, back + bevel), bb = vertex(outer, hi, back + bevel);
    const ee = vertex(outer, lo, front - bevel), ff = vertex(outer, hi, front - bevel);
    const nx = Math.cos((lo + hi) / 2), ny = Math.sin((lo + hi) / 2);
    const k = Math.SQRT1_2;
    panels.push(
      { corners: [aa, bb, ff, ee], normal: [nx, ny, 0], material: 'rim' },
      { corners: [a, b, bb, aa], normal: [k * nx, k * ny, -k], material: 'rim' },
      { corners: [ee, ff, f, e], normal: [k * nx, k * ny, k], material: 'rim' },
      { corners: [h, g, c, d], normal: [-nx, -ny, 0], material: 'rim' },
      { corners: [d, c, b, a], normal: [0, 0, -1], material: 'alloy' },
      { corners: [e, f, g, h], normal: [0, 0, 1], material: 'alloy' },
    );
    if (arc < 2 * Math.PI && i === 0)
      panels.push({ corners: [e, h, d, a, aa, ee], normal: [ny, -nx, 0], material: 'rim' });
    if (arc < 2 * Math.PI && i === pieces - 1)
      panels.push({ corners: [b, c, g, f, ff, bb], normal: [-ny, nx, 0], material: 'rim' });
  }
}

// Concentric endplate ribs make the open bore legible when seen at an angle.
function endplate(z: number) {
  const radii = [51, 56, 61, 65];
  const steps = 84;
  for (const radius of radii) {
    let prev = vertex(radius, startAngle, z);
    for (let i = 1; i <= steps; i++) {
      const angle = startAngle + sweep * i / steps;
      const next = vertex(radius, angle, z);
      edges.push({ a: prev, b: next, core: false });
      if (radius === 65 && i % 2 === 0) {
        const inner = vertex(i % 6 === 0 ? 51 : 61, angle, z);
        edges.push({ a: inner, b: next, core: false });
      }
      prev = next;
    }
  }
}

// Short longitudinal bands keep the transparent envelope interleaved with
// the hardware in depth. Its silhouette is shaded, not an event signal.
function barrel(radius: number, halfLength: number, segments: number, rows: number, material: Material) {
  for (let i = 0; i < segments; i++) {
    const lo = startAngle + sweep * i / segments, hi = lo + sweep / segments;
    const normal: Point = [Math.cos((lo + hi) / 2), Math.sin((lo + hi) / 2), 0];
    for (let row = 0; row < rows; row++) {
      const z = halfLength * (2 * row / rows - 1), end = z + 2 * halfLength / rows;
      panels.push({ corners: [vertex(radius, lo, z), vertex(radius, hi, z),
        vertex(radius, hi, end), vertex(radius, lo, end)], normal, material });
    }
  }
}

// The opening and default replay never need the optional cutaway.
export function detectorModel() {
  if (!vertices.length) {
    sleeve(70, 120, 38, false);
    sleeve(48, 101, 14, false);
    sleeve(20, 86, 15, true);
    barrel(70, 118, 52, 4, 'glass');
    barrel(43, 95, 32, 4, 'lining');
    for (const end of [-1, 1]) {
      endplate(end * 119);
      collar(65, 75, end * 119, 7, 40, 2 * Math.PI);
      collar(69, 74, end * 108, 3, 28);
      collar(37, 51, end * 94, 9, 32);
      collar(47, 51, end * 48, 5, 24);
    }
  }
  return { vertices, edges, panels };
}
