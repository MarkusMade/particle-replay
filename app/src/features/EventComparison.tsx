import { memo, useRef, useState } from 'react';
import type { Collision } from '../data/events';
import { formatPairMass } from '../data/histogram';
import { openingAngle } from '../physics/directions';
import { EventTour, type TourControls } from './EventTour';

function AngleDiagram({ data }: { data: Collision }) {
  const angle = openingAngle(data.muons[0].vector, data.muons[1].vector);
  const half = angle * Math.PI / 360;
  const x = 33 * Math.sin(half), y = -33 * Math.cos(half);
  return <>
    <svg viewBox="-42 -42 84 48" aria-hidden="true">
      <path d={`M${-x},${y}L0,0`} className="profile-first" />
      <path d={`M0,0L${x},${y}`} className="profile-second" />
      <circle r="2" fill="currentColor" />
    </svg>
    <strong>{angle.toFixed(1)}°</strong>
  </>;
}

function PairProfile({ data, label, showMass = true }: { data: Collision; label: string; showMass?: boolean }) {
  return <figure className="pair-profile"><figcaption>{label}</figcaption>
    <AngleDiagram data={data}/>
    {showMass && <span>{data.mass.toFixed(5)} GeV/c²</span>}
    <small>Event {data.event}<span>Run {data.run}</span></small>
  </figure>;
}

export function EventComparison({ data, firstExample }: { data: Collision; firstExample: Collision }) {
  return <section className="comparison" aria-label="Compare guided events">
    <div className="pair-profiles"><PairProfile data={firstExample} label="First pair" showMass={false}/><PairProfile data={data} label="This pair" showMass={false}/></div>
    <p>Both pairs face you. The first barely opens. The second points almost opposite ways.</p>
  </section>;
}

export function MassPrediction({ guide, first, second }: { guide: TourControls; first: Collision; second: Collision }) {
  const [choice, setChoice] = useState<Collision | null>(null);
  const firstOption = useRef<HTMLButtonElement>(null);
  return <section className="guide-stage" aria-label="Compare two CMS pairs">
    <div className="guide-visual prediction">
      <h1>{choice ? 'Calculated pair mass' : 'Combined energy'}</h1>
      <div className="pair-profiles">{[first, second].map((pair, i) =>
        <button key={pair.event} ref={i === 0 ? firstOption : undefined} className="pair-profile" aria-pressed={choice === pair}
          aria-describedby="guide-hint" onClick={() => setChoice(pair)}>
          Pair {i === 0 ? 'A' : 'B'}
          <AngleDiagram data={pair}/>
          <span>{choice ? `${formatPairMass(pair.mass)} GeV/c²` : `${(pair.muons[0].vector[0] + pair.muons[1].vector[0]).toFixed(2)} GeV`}</span>
          <small>Event {pair.event}</small>
        </button>)}</div>
    </div>
    <EventTour guide={guide} title={choice ? choice === second ? 'Yes, pair B is heavier' : 'Pair B is heavier' : undefined}
      action={choice && <button onClick={() => { setChoice(null); firstOption.current?.focus(); }}>Try again</button>}>
      {choice ? 'In A, much of the energy moves the pair as a whole. In B, the momentum arrows partly cancel.' :
        'A has more energy. B opens wider. Pick A or B to see both masses.'}
    </EventTour>
  </section>;
}

export const PinnedComparison = memo(function PinnedComparison({ current, pinned, clear }: {
  current: Collision | null; pinned: Collision; clear: () => void;
}) {
  return <section className="live-comparison" aria-label="Pinned comparison">
    <div className="compare-head"><p>{current ? '3D angle · calculated pair mass' : `Pinned ${pinned.event} · Use Next to compare`}</p>
      <button onClick={clear}>Clear pin</button></div>
    {current && <div className="pair-profiles"><PairProfile data={pinned} label="Pinned" /><PairProfile data={current} label="Current" /></div>}
  </section>;
});
