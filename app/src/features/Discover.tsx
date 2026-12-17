import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { randomIndex, type Collision } from '../data/events';
import { BIN_WIDTH, JPSI_BIN, formatPairMass, histogram, rangeLabel, summarizeJpsiRegion, type MassBin } from '../data/histogram';
import { RecordLink } from './RecordLink';
import { EventTour, massExample, type TourControls } from './EventTour';

export interface BrowsePosition { bin: number | null; page: number; expanded: boolean }

// A one-event bin stays visible without a minimum-height floor or a false bar at zero.
const heightFraction = (count: number, peak: number) => Math.sqrt(count / peak);

const SpectrumFormation = memo(function SpectrumFormation({ bins, peak, finish }: { bins: MassBin[]; peak: number; finish: () => void }) {
  // Two paths, not 10,000 DOM nodes. The starting positions are illustrative;
  // only the final position encodes data (the same bin and stack height as the bar).
  const width = bins.length * 10;
  const paths = useMemo(() => {
    const groups = [0, 1].map(() => ({ start: '', contact: '', fan: '', end: '' }));
    const mark = (x: number, y: number) => `M${x.toFixed(2)},${y.toFixed(2)}h.35`;
    bins.forEach((bin, i) => bin.events.forEach((event, rank) => {
      const side = event.line % 2;
      const sign = side ? 1 : -1;
      const along = (event.line * .618034) % 1;
      const across = (event.line * .414214) % 1 - .5;
      const offset = across * Math.sin(Math.PI * along);
      const group = groups[side];
      group.start += mark(width * (.5 + sign * (.13 + .36 * along)), 48 + sign * 12 * along + offset * 27);
      group.contact += mark(width * (.5 + sign * along * .009), 48 + offset * 3);
      const bearing = 2 * Math.PI * along;
      const spread = .55 + across * .75;
      group.fan += mark(width * (.5 + .29 * spread * Math.cos(bearing)), 48 + 43 * spread * Math.sin(bearing));
      const stack = (rank + .5) / bin.events.length * heightFraction(bin.events.length, peak);
      group.end += mark(i * 10 + 1.5 + rank % 7 * 1.1, 100 - 100 * stack);
    }));
    return groups;
  }, [bins, peak, width]);
  return <svg className="spectrum-formation" aria-hidden="true" viewBox={`0 0 ${width} 100`}
    preserveAspectRatio="none" onAnimationEnd={e => { if (e.target === e.currentTarget) finish(); }}>
    {paths.map(({ start, contact, fan, end }, i) => <path key={i} d={end}>
      <animate attributeName="d" dur="1.45s" values={`${start};${contact};${fan};${end}`} keyTimes="0;.32;.52;1"
        calcMode="spline" keySplines=".45 0 .8 .65; .12 .65 .3 1; .3 0 .2 1" fill="freeze"/>
    </path>)}
    <ellipse cx={width / 2} cy="48" rx="0" ry="0" fill="none" stroke="#ffe0a6" opacity="0" vectorEffect="non-scaling-stroke">
      <animate attributeName="rx" begin=".46s" dur=".36s" values="1;83"/>
      <animate attributeName="ry" begin=".46s" dur=".36s" values=".4;28"/>
      <animate attributeName="opacity" begin=".46s" dur=".36s" values=".75;0"/>
    </ellipse>
  </svg>;
});

export function Discover({ rows, current, position, onPosition, open, guide }: {
  rows: Collision[];
  current: number;
  position: BrowsePosition;
  onPosition: (position: BrowsePosition) => void;
  open: (e: Collision, fromList?: boolean) => void;
  guide?: TourControls;
}) {
  const bins = useMemo(() => histogram(rows), [rows]);
  const peak = Math.max(1, ...bins.map(bin => bin.events.length));
  const { below, middle, above, first } = useMemo(() => summarizeJpsiRegion(bins[JPSI_BIN].events), [bins]);
  const labels = useMemo(() => bins.map(({ low, events }) =>
    `${rangeLabel(low)} GeV/c²: ${events.length.toLocaleString('en')} ${events.length === 1 ? 'event' : 'events'}`), [bins]);
  const { bin: selected, page, expanded } = position;
  const [forming, setForming] = useState(() => !guide && selected === null && !expanded && document.visibilityState === 'visible' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const finish = useCallback(() => setForming(false), []);
  useEffect(() => {
    if (!forming) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => setForming(false);
    preference.addEventListener('change', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      preference.removeEventListener('change', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [forming]);
  const [focused, focusBin] = useState<number | null>(null);
  const [hovered, hoverBin] = useState<number | null>(null);
  const result = selected === null ? rows : bins[selected].events;
  const active = hovered ?? focused;
  const example = rows.find(e => e.run === massExample.run && e.event === massExample.event);
  const exampleBin = example ? Math.floor(example.mass / BIN_WIDTH) : null;
  const preview = selected === JPSI_BIN ? first : selected === exampleBin ? example : result[0];
  const count = `${result.length.toLocaleString('en')} ${result.length === 1 ? 'pair' : 'pairs'}`;
  function choose(bin: number | null) {
    setForming(false);
    onPosition({ bin, page: 0, expanded });
  }
  const header = <header className="section-head"><h1>Mass spectrum</h1>
    <p className="intro">{rows.length.toLocaleString('en')} CMS events <RecordLink record={700}/></p></header>;
  const plot = <div className="spectrum-plot">
      <h2>Events per {BIN_WIDTH} GeV/c² bin · square-root scale</h2>
      <div className="chart-body"><div className="scale">{[peak, 1000, 100, 0].filter((n, i) => !i || n < peak).map(n =>
        <span key={n} style={{ top: `${100 * (1 - heightFraction(n, peak))}%` }}>{n.toLocaleString('en')}</span>)}</div>
        <div className={`bars${forming ? ' forming' : ''}`} aria-label="Mass bins">{bins.map((bin, i) =>
          <button key={i} className="bar" aria-label={labels[i]} aria-pressed={selected === i}
            tabIndex={i === (focused ?? selected ?? 0) ? 0 : -1}
            onFocus={() => { hoverBin(null); focusBin(i); }} onBlur={() => focusBin(null)}
            onMouseEnter={() => hoverBin(i)} onMouseLeave={() => hoverBin(null)}
            onKeyDown={e => {
              const keys: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: bins.length - 1 };
              if (!(e.key in keys)) return;
              e.preventDefault();
              const next = Math.max(0, Math.min(bins.length - 1, keys[e.key]));
              (e.currentTarget.parentElement?.children[next] as HTMLButtonElement)?.focus();
            }} onClick={() => choose(i === selected ? null : i)}>
            <span style={{ height: `${100 * heightFraction(bin.events.length, peak)}%` }} /></button>)}
          {forming && <SpectrumFormation bins={bins} peak={peak} finish={finish}/>}</div>
      </div>
      <div className="x-axis" aria-hidden="true">{[0, 20, 40, 60, 80, 110].map(tick =>
        <span key={tick} style={{ left: `${100 * tick / (bins.length * BIN_WIDTH)}%` }}>
          {tick === 110 && bins.length > 55 ? '≥110' : tick}</span>)}</div>
      <p className="axis-title">Calculated pair mass (GeV/c²)</p>
      <p className="bin-info">{active !== null && active !== selected ? labels[active] : selected !== null ?
        'Select the same bar again to clear it.' : forming ? 'One point per event, grouping by mass.' :
        guide ? 'Full list: Discover → Browse events.' : 'Select a bar to see its details.'}</p>
  </div>;
  if (guide) {
    const showExample = selected === null || !preview;
    return <section className="chart guide-stage" aria-label="Invariant mass histogram">
      <div className="guide-visual">{header}{plot}</div>
      <EventTour guide={guide} title={selected === null ? example && `Find ${formatPairMass(example.mass)} GeV/c²` : `${rangeLabel(bins[selected].low)} GeV/c²`}
        action={showExample && example
          ? <button onClick={() => choose(exampleBin)}>Find our pair</button>
          : preview && <button onClick={() => open(preview)}>View pair</button>}>
        {selected === null ? 'Pick a bar to see a mass range. Twice the height means four times as many pairs.' :
          !preview ? 'No pairs fall in this range. Try another bar.' :
          selected === exampleBin ? `Our pair at ${formatPairMass(preview.mass)} GeV/c² is one of ${count} from 8 to under 10 GeV/c².` :
          selected === JPSI_BIN ? `Of ${count} here, ${middle.toLocaleString('en')} fall near 3.1 GeV/c². A particle called J/ψ can split into two muons and make a peak here.` :
          `${count} in this bar. View ${result.length === 1 ? 'this pair' : 'one example'} or choose a different bar.`}
      </EventTour>
    </section>;
  }
  return <>
    {header}
    <div className="discovery">
    <section className="chart" aria-label="Invariant mass histogram">
      {plot}
      {selected !== null && <section className="bin-detail" aria-label="Bar details">
        <div className="result-head">
          <strong aria-live="polite">{rangeLabel(bins[selected].low)} GeV/c² · {count}</strong>
          <button onClick={() => choose(null)}>Clear filter</button>
        </div>
        {preview ? <button onClick={() => open(preview)}>View one pair at {formatPairMass(preview.mass)} GeV/c²</button>
          : <p>No events in this range. Choose another bar.</p>}
        {selected === JPSI_BIN && <div className="peak-note">
        <p><strong>{middle.toLocaleString('en')} pairs</strong> from 3.0 to under 3.2 GeV/c². Equal ranges below and above hold {below.toLocaleString('en')} and {above.toLocaleString('en')}.</p>
        <p>J/ψ decays can cause a peak here. Mass alone can’t tell which pairs came from them.</p>
        </div>}
      </section>}
      <details><summary>How to read this spectrum</summary>
        <p>Each event adds one muon pair to a bar. Height shows the square root of the count so even one event is visible.</p>
        <p>A particle decaying into two muons can produce a peak near its mass, like the <a href="https://www.nobelprize.org/prizes/physics/1976/ting/facts/">J/ψ</a> near 3.1 GeV/c². A peak cannot identify the parent of a single pair.</p>
      </details>
    </section>
    <button className="browse-events" aria-expanded={expanded} aria-controls="matching-events" onClick={() => {
      setForming(false);
      onPosition({ ...position, expanded: !expanded });
    }}>{expanded ? 'Hide event list' : 'Browse events'}</button>
    <section className="results" id="matching-events" hidden={!expanded}><h2 className="sr-only">Matching events</h2>
      <div className="result-head">
      <label className="bin-select">Mass window <span className="select-wrap"><select value={selected ?? ''} onChange={e => choose(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">All masses</option>{labels.map((label, i) => <option key={i} value={i}>{label}</option>)}</select></span></label>
       {result.length > 1 && <button onClick={() => {
         const i = result.indexOf(rows[current]);
         open(result[i === -1 ? Math.floor(Math.random() * result.length) : randomIndex(i, result.length)]);
       }}>Random pair</button>}</div>
      <p aria-live="polite">{result.length.toLocaleString('en')} matching {result.length === 1 ? 'event' : 'events'}{result.length ? ` · showing ${page * 10 + 1}–${Math.min(result.length, page * 10 + 10)}` : '. Choose another mass window or clear the filter.'}</p>
      {result.length > 0 && <><ul className="events">{result.slice(page * 10, page * 10 + 10).map(e => <li key={e.line}><button onClick={() => open(e, true)} aria-current={e === rows[current] ? 'true' : undefined}>
        <span><strong>Event {e.event}</strong><small>Run {e.run}</small></span><span>{formatPairMass(e.mass)} GeV/c² →</span></button></li>)}</ul>
        <div className="toolbar"><button onClick={() => onPosition({ ...position, page: page - 1 })} disabled={!page}>Previous page</button>
          <button onClick={() => onPosition({ ...position, page: page + 1 })} disabled={(page + 1) * 10 >= result.length}>Next page</button></div></>}
    </section></div>
  </>;
}
