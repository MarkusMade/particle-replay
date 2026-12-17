import { memo, useMemo, useRef, useState } from 'react';
import type { DisplayEvent } from '../data/display';
import { projection } from './Detector';

// In this view the four measured paths separate even on a narrow phone.
const start = { yaw: -1.5, pitch: -.35 };
const unitsPerMetre = 39;
const cellColors = ['#4288c1', '#43a5f1', '#65e2ff', '#e3fcff'];
// The scan pauses at the same boundaries used to draw each layer.
export const scanStops = { paths: .34, hits: .67, cells: 1 };

type Project = ReturnType<typeof projection>;
const coords = ({ x, y }: { x: number; y: number }) => `${x.toFixed(2)},${y.toFixed(2)}`;

// Each line starts at its first associated source point, not a common vertex.
function tracker(data: DisplayEvent, project: Project) {
  const hits: string[] = [];
  const tracks = data.tracks.map(points => {
    const path = points.map(p => coords(project(p)));
    hits.push(path.map(p => `M${p}h.01`).join(''));
    return `M${path.join('L')}`;
  });
  return { tracks, hits: hits.join('') };
}

// Batch the thousands of crystal faces by energy so changing the cut only changes ink.
function calorimeter(data: DisplayEvent, project: Project) {
  const faces: string[][] = [[], [], [], []];
  for (const [energy, ...corners] of data.cells) {
    const bin = energy < .5 ? 0 : energy < 1 ? 1 : energy < 3 ? 2 : 3;
    faces[bin].push(`M${corners.map(p => coords(project(p))).join('L')}Z`);
  }
  return faces.map(group => group.join(''));
}

function muonPaths(data: DisplayEvent, project: Project) {
  const fits = data.muons.map(m => m.points.map(project));
  const points = fits.flat();
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  // Fit every published point, leaving space for the endpoint labels and scale bar.
  const fitScale = Math.min(300 / (right - left || 1), 232 / (bottom - top || 1));
  return {
    muons: fits.map(points => `M${points.map(coords).join('L')}`),
    ends: fits.map(points => points[points.length - 1]),
    fitScale, cx: (left + right) / 2, cy: (top + bottom) / 2,
  };
}

export type Layers = { tracks: boolean; cells: boolean; muons: boolean };
export type Framing = 'full' | 'inner' | 'scan';
const TrackInk = memo(function TrackInk({ tracks }: { tracks: string[] }) {
  return <>{tracks.map((d, i) => <path key={i} pathLength="1" d={d} />)}</>;
});

export function DisplayScene({ data, layers, progress, selected, framing, setFraming, flat, setFlat, entrance, inspect, minBin, hitsOnly }: {
  data: DisplayEvent; layers: Layers; progress: number; selected: number | null;
  framing: Framing; setFraming: (framing: Framing) => void;
  flat: boolean; setFlat: (flat: boolean) => void; entrance: boolean;
  inspect: (i: number) => void; minBin: number; hitsOnly: boolean;
}) {
  const [pose, setPose] = useState(start);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean; fit?: string } | null>(null);
  const project = useMemo(() => projection({ ...pose, zoom: unitsPerMetre }, flat, false), [pose, flat]);
  const drawing = useMemo(() => muonPaths(data, project), [data, project]);
  const paths = useMemo(() => layers.tracks && tracker(data, project), [data, project, layers.tracks]);
  const faces = useMemo(() => layers.cells && calorimeter(data, project), [data, project, layers.cells]);
  function orbit(dx: number, dy: number) {
    setPose(p => ({ yaw: p.yaw + dx, pitch: Math.min(1.48, Math.max(-1.48, p.pitch + dy)) }));
  }
  const amount = (from: number, to: number) => Math.min(1, Math.max(0, (progress - from) / (to - from)));
  const muon = amount(0, scanStops.paths);
  const track = amount(scanStops.paths, scanStops.hits);
  const calo = amount(scanStops.hits, scanStops.cells);
  // Move from the full muon paths to the much smaller region where hits were recorded.
  // Only the framing changes: the metre bar follows the same scale as every layer.
  const t = framing === 'scan' ? amount(scanStops.paths, .55) : Number(framing === 'inner');
  const close = t * t * (3 - 2 * t);
  const scale = drawing.fitScale + (1 - drawing.fitScale) * close;
  const cx = drawing.cx * (1 - close), cy = drawing.cy * (1 - close);
  return <svg className={`event-scan ${flat ? 'end-view' : ''}`} viewBox="-180 -138 360 276" tabIndex={0} role="img"
      aria-label="Reconstructed four-muon candidate event" aria-describedby="scan-desc"
      onKeyDown={e => {
         if (e.key === 'Home') { setPose(start); setFlat(false); setFraming('full'); }
        else if (!flat && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          orbit(e.key === 'ArrowLeft' ? -.14 : e.key === 'ArrowRight' ? .14 : 0,
            e.key === 'ArrowUp' ? .14 : e.key === 'ArrowDown' ? -.14 : 0);
        } else return;
        e.preventDefault();
      }} onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.focus({ preventScroll: true });
        const fit = (e.target as Element).closest<SVGGElement>('[data-fit]')?.dataset.fit;
        if (flat && fit === undefined) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, fit, moved: false };
      }} onPointerMove={e => {
        const last = drag.current;
        if (!last || last.id !== e.pointerId) return;
        if (!last.moved && Math.hypot(last.x - e.clientX, last.y - e.clientY) < 4) return;
        if (!flat) orbit((last.x - e.clientX) / 145, (e.clientY - last.y) / 145);
        drag.current = { ...last, x: e.clientX, y: e.clientY, moved: true };
      }} onPointerUp={e => {
        const tap = drag.current;
        if (tap?.id === e.pointerId && !tap.moved && tap.fit !== undefined && progress === 1) inspect(Number(tap.fit));
      }} onLostPointerCapture={e => { if (drag.current?.id === e.pointerId) drag.current = null; }}>
      <desc id="scan-desc">Gold connects associated tracker hits, blue polygons show calorimeter cells and pink lines are reconstructed muons. Drag or use arrow keys to rotate in 3D. Home restores the initial view.</desc>
      <defs><linearGradient id="track-edge-x"><stop offset="0" stopOpacity="0"/><stop offset=".09" stopColor="white"/>
        <stop offset=".91" stopColor="white"/><stop offset="1" stopOpacity="0"/></linearGradient>
        <linearGradient id="track-edge-y" x2="0" y2="1"><stop offset="0" stopOpacity="0"/><stop offset=".12" stopColor="white"/>
          <stop offset=".88" stopColor="white"/><stop offset="1" stopOpacity="0"/></linearGradient>
        <mask id="track-sides" maskUnits="userSpaceOnUse" x="-180" y="-138" width="360" height="276">
          <rect x="-180" y="-138" width="360" height="276" fill="url(#track-edge-x)"/></mask>
        <mask id="track-edges" maskUnits="userSpaceOnUse" x="-180" y="-138" width="360" height="276">
          <rect x="-180" y="-138" width="360" height="276" fill="url(#track-edge-y)" mask="url(#track-sides)"/></mask></defs>
      <g mask={close > 0 ? 'url(#track-edges)' : undefined}><g className="scan-framing" transform={`scale(${scale}) translate(${-cx} ${-cy})`}>
        {faces && <g className="scan-cells" opacity={calo * (layers.muons && !close ? .62 : 1)}>{faces.map((d, i) => <path key={i} d={d}
          fill={i >= minBin ? cellColors[i] : 'none'} fillOpacity={.38 + i * .14}
          stroke={i >= minBin ? cellColors[i] : cellColors[0]} strokeOpacity={i >= minBin ? .75 : .18} />)}</g>}
        {paths && <g className="scan-tracks" opacity={layers.muons ? .6 + .4 * close : 1}>
          {!hitsOnly && <g strokeWidth={.64 / scale} strokeDasharray={track < 1 ? '1 1' : undefined} strokeDashoffset={1 - track} opacity={track ? .88 : 0}><TrackInk tracks={paths.tracks}/></g>}
          <path className="scan-hits" d={paths.hits} opacity={hitsOnly ? track : track ** 3 * .85} />
        </g>}
        {layers.muons && <g className="scan-muons" data-entrance={entrance ? '' : undefined} strokeDasharray={muon < 1 ? '1 1' : undefined} strokeDashoffset={1 - muon}>
          {drawing.muons.map((d, i) => <g key={i} data-fit={i} opacity={!muon ? 0 : selected === null || selected === i ? 1 : .15}>
            <path d={d} className="fit-target" pointerEvents={progress === 1 ? 'stroke' : 'none'}/>
            <path d={d} className="muon-halo" strokeWidth={3.6 / scale} pathLength="1"/>
            <path d={d} className="muon-fit" strokeWidth={1.35 / scale} pathLength="1" /></g>)}
        </g>}
      </g></g>
      {layers.muons && close === 0 && muon === 1 && drawing.ends.map(({ x, y }, i) =>
        <text className="fit-label" key={i} x={(x - cx) * scale + 4} y={(y - cy) * scale - 4}
          opacity={selected === null || selected === i ? 1 : .45}>μ{['₁', '₂', '₃', '₄'][i]}</text>)}
      <g className="scan-scale" transform="translate(119 127)">
        <path d={`M0,-3V0h${unitsPerMetre}v-3`} transform={`scale(${scale} 1)`}/><text x="0" y="-6">1 m</text>
      </g>
    </svg>;
}
