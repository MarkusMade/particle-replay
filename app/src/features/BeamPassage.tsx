import type { projection } from './Detector';
import type { replayFrame } from './replayTiming';

// Draw a tapered trail along each projected beam. Only the outgoing muons
// have per-event directions; the approach and the light at contact are staging.
export function BeamPassage({ project, beam }: {
  project: ReturnType<typeof projection>; beam: ReturnType<typeof replayFrame>['beam'];
}) {
  const { incoming, approach, trail, bloom, impact, flat } = beam;
  const distance = 164 * beam.distance;
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <radialGradient id="contact-light">
        <stop stopColor="#ffffed"/><stop offset=".08" stopColor="#ffe1a0" stopOpacity=".95"/>
        <stop offset=".28" stopColor="#ffc267" stopOpacity=".4"/><stop offset="1" stopColor="#ff9e44" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id="beam-light">
        <stop stopColor="#e9fbff"/><stop offset=".24" stopColor="#79daff" stopOpacity=".65"/>
        <stop offset="1" stopColor="#43bcff" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id="beam-tail">
        <stop stopColor="#edfbff"/><stop offset=".3" stopColor="#8dddfd" stopOpacity=".8"/>
        <stop offset="1" stopColor="#4db9ef" stopOpacity="0"/>
      </linearGradient>
    </defs>
    {incoming && <g className="beam-approach">{[-1, 1].map(side => {
      const head = project([0, 0, side * distance]);
      const tail = project([0, 0, side * (distance + (30 + 42 * approach) * trail)]);
      const dx = tail.x - head.x, dy = tail.y - head.y;
      const length = Math.hypot(dx, dy), angle = Math.atan2(dy, dx) * 180 / Math.PI;
      return <g key={side}>
        <g transform={`translate(${head.x} ${head.y}) rotate(${angle})`} opacity={trail}>
          <path fill="url(#beam-tail)" d={`M0,-1.6L${length},0 0,1.6Z`}/>
          <ellipse rx="12" ry="7" fill="url(#beam-light)"/>
        </g>
        <circle cx={head.x} cy={head.y} r="1.65" fill="#edfcff"/>
      </g>;
    })}</g>}
    <circle r={flat ? 10 : 9 + 67 * bloom} fill="url(#contact-light)" opacity={incoming ? bloom : 1}/>
    {!flat && bloom > 0 && <ellipse className="impact-core" rx={8 + 50 * bloom} ry={2 + 3 * bloom}
      fill="url(#contact-light)" opacity={bloom}/>}
    {!flat && !incoming && impact < 1 && <circle className="focus-ring"
      r={3 + 54 * (1 - (1 - impact) ** 2)} opacity={.8 * bloom}/>}
  </g>;
}
