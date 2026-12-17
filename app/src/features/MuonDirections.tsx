import { memo } from 'react';
import type { Collision } from '../data/events';
import { projection, type Camera } from './Detector';
import { fadeIn } from './replayTiming';

interface DirectionProps {
  data: Collision;
  camera: Camera;
  flat: boolean;
  faceOn: boolean;
  angle: string;
  particle: number | null;
  travel: number;
  reveal: number;
}

// Keep the rays still during the beam approach and the fade between events.
export const MuonDirections = memo(function MuonDirections({
  data, camera, flat, faceOn, angle, particle, travel, reveal,
}: DirectionProps) {
  const project = projection(camera, flat);
  const ends = data.muons.map(({ vector: [, x, y, z] }) => {
    const scale = 100 / Math.hypot(x, y, z);
    const tip = project([x * scale, y * scale, z * scale]);
    return { x: reveal * tip.x, y: reveal * tip.y };
  });

  // Offset away from the other tip. A vertical offset alone crossed a ray and
  // swapped sides abruptly as the user orbited past a horizontal pair.
  const dx = ends[0].x - ends[1].x, dy = ends[0].y - ends[1].y;
  const gap = Math.hypot(dx, dy);
  const labelX = gap ? 15 * dx / gap : 0;
  const labelY = gap ? 15 * dy / gap : 15;

  let annotation;
  if (faceOn && travel > 0) {
    const [a, b] = ends.map(p => Math.atan2(p.y, p.x));
    const arc = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    const radius = 45 * camera.zoom * reveal;
    // Narrow wedges cannot contain the label. Put it just outside the first ray.
    const labelAngle = Math.abs(arc) < .62 ? a - Math.sign(arc || 1) * .32 : a + arc / 2;
    annotation = <g className="angle-note" aria-hidden="true">
      <path pathLength="1" strokeDasharray="1" strokeDashoffset={1 - travel}
        d={`M${radius * Math.cos(a)},${radius * Math.sin(a)} A${radius},${radius} 0 0 ${arc > 0 ? 1 : 0} ${radius * Math.cos(b)},${radius * Math.sin(b)}`} />
      {travel > .35 && <text opacity={fadeIn(travel, .35, .63)}
        x={(radius + 15) * Math.cos(labelAngle)} y={(radius + 15) * Math.sin(labelAngle)}>
        {angle}°</text>}
    </g>;
  }
  return <>
    {ends.map((end, i) => <g key={i} data-muon={i} visibility={reveal > 0 ? undefined : 'hidden'} opacity={fadeIn(travel, 0, .15)}
      className={`muon m${i + 1}${particle === i ? ' selected' : ''}`}>
      <path className="pick-line" d={`M0,0L${end.x},${end.y}`} />
      <path className="line-edge" d={`M0,0L${end.x},${end.y}`} />
      <line x1="0" y1="0" x2={end.x} y2={end.y} strokeDasharray={i ? '4 3' : undefined} />
      {i === 0 ? <circle cx={end.x} cy={end.y} r="4" /> :
        <path d={`M${end.x},${end.y - 5}l5,5 -5,5 -5,-5Z`} />}
      {particle === i && <circle className="pick-ring" cx={end.x} cy={end.y} r="8" />}
      {travel > .70 && <text className="muon-label" opacity={fadeIn(travel, .70, 1)}
        x={end.x + (i ? -labelX : labelX)}
        y={Math.max(-120, Math.min(120, end.y + (i ? -labelY : labelY)))}>{i ? 'μ₂' : 'μ₁'}</text>}
    </g>)}
    {annotation}
  </>;
});
