import { memo } from 'react';
import { detectorModel, type Point } from './detectorModel';
import type { FourVector } from '../physics/mass';

export interface Camera { yaw: number; pitch: number; zoom: number }
export const home: Camera = { yaw: -.94, pitch: .28, zoom: 1 };

// From either normal to the pair plane both momenta have zero camera depth.
// Prefer the normal on the opening camera's side to keep the turn short.
export function pairCamera([, x, y, z]: FourVector, [, u, v, w]: FourVector): Camera {
  let nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  if (!Math.hypot(nx, ny, nz)) {
    nx = z; ny = 0; nz = -x;
    if (!Math.hypot(nx, nz)) nx = 1;
  }
  if (projection(home, false, false)([nx, ny, nz]).depth < 0) { nx = -nx; ny = -ny; nz = -nz; }
  return { yaw: Math.atan2(nx, nz), pitch: Math.atan2(ny, Math.hypot(nx, nz)), zoom: 1 };
}

export function blendCamera(start: Camera, end: Camera, t: number): Camera {
  if (t <= 0) return start;
  if (t >= 1) return end;
  const mix = t * t * (3 - 2 * t);
  const arc = Math.atan2(Math.sin(end.yaw - start.yaw), Math.cos(end.yaw - start.yaw));
  return { yaw: start.yaw + mix * arc, pitch: start.pitch + mix * (end.pitch - start.pitch),
    zoom: start.zoom + mix * (end.zoom - start.zoom) };
}

// Positive depth faces the viewer. The transverse view has no perspective.
const eyeDistance = 550;
export function projection({ yaw, pitch, zoom }: Camera, flat: boolean, perspective = true) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return ([x, y, z]: Point) => {
    if (flat) return { x: zoom * x, y: -zoom * y, depth: z };
    const along = x * sy + z * cy;
    const depth = along * cp + y * sp;
    const scale = perspective ? zoom * eyeDistance / (eyeDistance - depth) : zoom;
    return { x: scale * (x * cy - z * sy), y: scale * (along * sp - y * cp), depth };
  };
}

// Group wires at similar depths into a single SVG path. Thousands of grid
// segments need only a few dozen DOM nodes when the camera moves.
const depthSteps = 20;
function layer(depth: number) {
  return Math.min(depthSteps - 1, Math.max(0, Math.floor((depth + 150) / 300 * depthSteps)));
}

function WireShell({ camera }: { camera: Camera }) {
  const { vertices, edges, panels } = detectorModel();
  const project = projection(camera, false);
  const rotateNormal = projection({ ...camera, zoom: 1 }, false, false);
  const points = vertices.map(project);
  const xy = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const slices = Array.from({ length: depthSteps }, () => ({
    outer: [] as string[], core: [] as string[],
    surfaces: new Map<string, { paths: string[]; depth: number; glass: boolean }>(),
  }));
  for (const { a, b, core } of edges) {
    const slice = slices[layer((points[a].depth + points[b].depth) / 2)];
    (core ? slice.core : slice.outer).push(`M${xy[a]}L${xy[b]}`);
  }
  panels.forEach(({ corners, normal, material }) => {
    const n = rotateNormal(normal);
    const centre = vertices[corners[0]];
    const planeOffset = normal[0] * centre[0] + normal[1] * centre[1] + normal[2] * centre[2];
    const facing = n.depth - planeOffset / eyeDistance;
    const glass = material === 'glass';
    // See the inner wall through the cutaway; keep the near lining open.
    const inward = material === 'lining';
    if (inward ? facing >= 0 : facing <= 0) return;
    const depth = corners.reduce((sum, i) => sum + points[i].depth, 0) / corners.length;
    const slice = layer(depth);
    const near = slice / (depthSteps - 1);
    // A fixed studio light above and right of the viewer, in camera space.
    const light = Math.max(0, (.24 * n.x - .86 * n.y + .45 * n.depth) * (inward ? -1 : 1));
    const shine = light ** 8;
    let color: string;
    if (glass) {
      const edge = (1 - facing) ** 3;
      color = `hsl(202 88% ${Math.round(37 + 29 * light + 18 * edge)}% / ${Math.round(5 + 63 * edge + 26 * shine)}%)`;
    } else if (inward) {
      color = `hsl(213 62% ${Math.round(6 + 9 * light + 10 * shine)}%)`;
    } else {
      const luminosity = 9 + 12 * near + 33 * light + 30 * shine;
      color = `hsl(${material === 'alloy' ? 207 : 196} 62% ${Math.round(luminosity)}%)`;
    }
    // Faces of the same shade in a narrow depth band share one paint call.
    const batches = slices[slice].surfaces;
    let batch = batches.get(color);
    if (!batch) { batch = { paths: [], depth: 0, glass }; batches.set(color, batch); }
    batch.paths.push(`M${corners.map(i => xy[i]).join('L')}Z`);
    batch.depth += depth;
  });
  return slices.map(({ surfaces, core, outer }, i) => {
    const near = i / (depthSteps - 1);
    const ordered = [...surfaces].sort(([, a], [, b]) => a.depth / a.paths.length - b.depth / b.paths.length);
    return <g key={i}>
      {ordered.map(([color, batch], j) =>
        <path key={j} className={batch.glass ? 'glass-facet' : 'metal-facet'} d={batch.paths.join('')} fill={color} />)}
      <path d={outer.join('')} className="shell-wire" strokeOpacity={.12 + .56 * near} />
      <path d={core.join('')} className="core-wire" strokeOpacity={.23 + .60 * near} />
    </g>;
  });
}

export const Detector = memo(function Detector({ camera, flat, shell }: { camera: Camera; flat: boolean; shell: boolean }) {
  const project = projection(camera, flat);
  const beamStart = project([0, 0, -150]), beamEnd = project([0, 0, 150]);
  return <g aria-hidden="true">
    <g className="detector-shell">
      {!flat && shell && <WireShell camera={camera} />}
      {flat && shell && [20, 48, 70].map(r => <circle className="section-ring" key={r} r={r * camera.zoom} />)}
    </g>
    {!flat && <path className="beam-axis" d={`M${beamStart.x},${beamStart.y}L${beamEnd.x},${beamEnd.y}`} />}
  </g>;
});

// Drawn outside the scene group so the axes stay put while the scene scales.
export const Orientation = memo(function Orientation({ camera, flat, activeAxis }: {
  camera: Camera; flat: boolean; activeAxis?: number;
}) {
  const orient = projection({ ...camera, zoom: 1 }, flat, false);
  const axes: [string, Point][] = [['x', [17, 0, 0]], ['y', [0, 17, 0]], ['z', [0, 0, 17]]];
  return <g transform="translate(141 84)" className="orientation" aria-hidden="true">
    {axes.filter(([label]) => !flat || label !== 'z').map(([label, point], i) => {
      const end = orient(point);
      return <g key={label} className={`axis axis-${label}`} data-active={activeAxis === i + 1 ? '' : undefined}>
        <line x2={end.x} y2={end.y} />
        <text x={end.x * 1.45} y={end.y * 1.45} dy=".3em">{label}</text></g>;
    })}
  </g>;
});
