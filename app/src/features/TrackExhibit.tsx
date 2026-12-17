import { useEffect, useRef, useState } from 'react';
import { loadDisplay, type DisplayEvent } from '../data/display';
import { DisplayScene, scanStops, type Framing, type Layers } from './DisplayScene';
import { RecordLink } from './RecordLink';
import { PlayerIcon } from './Player';
import { EventTour, type TourControls } from './EventTour';
import { GuideFinish } from './GuideFinish';

const labels = { tracks: 'Tracker hits & tracks', cells: 'Calorimeter cells', muons: 'Global muons' };
const scanDuration = 7200;
const stages = [
  { end: scanStops.paths, title: '1 · Muon paths', action: 'Show hits',
    hint: 'Each pink path is fitted to detector signals. Its bend in a magnetic field helps measure momentum.' },
  { end: scanStops.hits, title: '2 · Tracker hits', action: 'Show energy',
    hint: 'Gold dots mark where particles crossed the tracker. Linking hits helps trace a particle’s path.' },
  { end: scanStops.cells, title: '3 · Calorimeter', action: 'Play again',
    hint: 'Blue cells show energy left behind. Muons usually leave little and pass through. That helps identify them.' },
];

function Scan({ data, guide }: { data: DisplayEvent; guide?: TourControls }) {
  const [layers, setLayers] = useState<Layers>({ tracks: false, cells: false, muons: true });
  const [selected, select] = useState<number | null>(null);
  const [framing, setFraming] = useState<Framing>('full');
  const [tool, setTool] = useState('layers');
  const [flat, setFlat] = useState(false);
  const [entrance, setEntrance] = useState(() => document.visibilityState === 'visible');
  const [minBin, setMinBin] = useState(1);
  const [hitsOnly, setHitsOnly] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(1);
  const [chapter, setChapter] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const position = useRef(1);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cuts = [.5, 1, 3];
  const [countsAtCut] = useState(() => cuts.map(cut => data.cells.filter(([e]) => e >= cut).length));
  const litCells = countsAtCut[minBin - 1];
  const [hits] = useState(() => data.tracks.reduce((n, path) => n + path.length, 0));
  function seek(t: number) { position.current = t; setProgress(t); }
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setReduced(preference.matches);
      if (preference.matches) { seek(1); setChapter(null); setRunning(false); setEntrance(false); }
    };
    const pause = () => { if (document.hidden) setRunning(false); };
    preference.addEventListener('change', update);
    document.addEventListener('visibilitychange', pause);
    return () => {
      preference.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', pause);
    };
  }, []);
  useEffect(() => {
    if (!running || reduced) return;
    const start = performance.now() - position.current * scanDuration;
    // Hold each completed layer and its explanation until the reader continues.
    const end = chapter === null ? 1 : stages[chapter].end;
    let frame: number;
    function tick(now: number) {
      const t = Math.min(end, Math.max(0, (now - start) / scanDuration));
      seek(t);
      if (t < end) frame = requestAnimationFrame(tick);
      else setRunning(false);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, reduced, chapter]);
  const stage = chapter === null ? null : stages[chapter];
  const paused = stage && !running && progress < stage.end;
  function toggleScan() {
    if (running) { setRunning(false); return; }
    if (paused) { setRunning(true); return; }
    setEntrance(false);
    const next = chapter === null ? (reduced ? 1 : 0) : (chapter + 1) % stages.length;
    setChapter(next);
    setFraming('scan');
    // Build the dense tracker and cell drawings only when the reader requests them.
    setLayers({ tracks: next >= 1, cells: next >= 2, muons: true });
    setHitsOnly(reduced);
    select(null);
    seek(reduced ? stages[next].end : next === 0 ? 0 : stages[next - 1].end);
    setRunning(!reduced);
  }
  function stopScan() {
    setRunning(false);
    setChapter(null);
    seek(1);
  }
  function toggleLayer(layer: keyof Layers) {
    setEntrance(false);
    stopScan();
    setLayers(l => ({ ...l, [layer]: !l[layer] }));
    if (layer === 'muons') select(null);
  }
  function inspect(i: number) {
    setEntrance(false);
    stopScan(); setLayers(l => ({ ...l, muons: true }));
    select(selected === i ? null : i); setFraming('full');
  }
  const counts = { tracks: data.tracks.length, cells: litCells, muons: data.muons.length };
  const inner = framing === 'inner' || (framing === 'scan' && progress >= .55);
  let reading = 'CMS is a particle detector at CERN. Unlike the lines in Replay, these paths are fitted to detector signals.';
  if (stage) reading = stage.hint;
  else if (selected !== null) {
    const muon = data.muons[selected];
    reading = `Muon ${selected + 1} · ${muon.pt} GeV/c across the beam · charge ${muon.charge > 0 ? '+1' : '−1'}e`;
  } else if (layers.cells) reading = stages[2].hint;
  else if (layers.tracks) reading = stages[1].hint;
  else if (!layers.muons) reading = 'Choose a detector layer to inspect its measurements.';
  let action = stage?.action ?? (reduced ? 'Show hits' : 'Layer scan');
  if (running) action = 'Pause';
  else if (paused) action = 'Resume';
  else if (reduced && stage?.end === scanStops.cells) action = 'Muon paths';
  const scanButton = <button className="scan-play" onClick={toggleScan}
    aria-label={running ? 'Pause layer scan' : paused ? 'Resume layer scan' : action === 'Layer scan' ? 'Play layer scan' : undefined}>
    {!reduced && <PlayerIcon mark={running ? 'pause' : 'play'}/>}{action}
  </button>;
  const drawing = <DisplayScene data={data} layers={layers} selected={selected} progress={progress} framing={framing} setFraming={setFraming}
    flat={flat} setFlat={setFlat} entrance={entrance && !reduced} inspect={inspect} hitsOnly={hitsOnly} minBin={minBin}/>;
  const heading = <header className="section-head scan-viewhead">
        <h1>{stage?.title ?? (inner ? 'Inside the detector' : 'Four muon tracks')}</h1>
        <p className="identity">13 October 2011 · a separate CMS collision</p>
      </header>;
  return <section className="scan-exhibit" aria-label="Reconstructed collision">
    {guide ? <div className="guide-stage">
      <div className="guide-visual">{drawing}{heading}</div>
      {finished ? <GuideFinish back={() => setFinished(false)} replay={guide.end} moments={guide.moments}/> :
        <EventTour guide={guide} action={scanButton} pause={running ? toggleScan : undefined}
          finish={() => { setRunning(false); setFinished(true); }}>{reading}</EventTour>}
    </div> : <>
      {drawing}
      <div className="track-notes">
        {heading}
        <p className="track-reading" aria-live="polite">{reading}</p>
        <div className="scan-player">{scanButton}{reduced && <span>Reduced motion · still view</span>}</div>
    <details name="track-information" className="scan-inspector"><summary>Layers &amp; measurements</summary>
      <label className="track-tool-select">Inspect <select value={tool} onChange={e => setTool(e.target.value)}>
        <option value="layers">Detector layers</option><option value="muons">Muon measurements</option>
        <option value="view">View &amp; playback</option></select></label>
      {tool === 'view' && <>
      <div className="scan-viewbar">
        <div className="plane-switch" aria-label="View direction" role="group">
          <button aria-pressed={!flat} onClick={() => setFlat(false)}>3D</button>
          <button aria-pressed={flat} onClick={() => setFlat(true)}>XY</button></div>
        <div className="plane-switch" role="group" aria-label="Framing">
           <button aria-pressed={inner} onClick={() => setFraming('inner')}>Inner detector</button>
           <button aria-pressed={!inner} onClick={() => setFraming('full')}>Full paths</button></div></div>
       {!reduced && <label className="layer-position">Scan position<input aria-label="Layer scan position" aria-valuetext={stage?.title} type="range" min="0" max="100" step="1" value={Math.round(100 * progress)}
          onChange={e => { setEntrance(false); setFraming('scan'); setLayers({ tracks: true, cells: true, muons: true }); setRunning(false);
            const value = Number(e.target.value) / 100;
            setChapter(stages.findIndex(s => s.end >= value)); seek(value); }}/></label>}</>}
      {tool === 'layers' && <>
      <div className="scan-keys">{(Object.keys(labels) as (keyof Layers)[]).map(key =>
        <button key={key} className={`key-${key}`} aria-pressed={layers[key]} onClick={() => toggleLayer(key)}>
          <i aria-hidden="true"/><span>{labels[key]}</span><b>{counts[key]}</b></button>)}</div>
      <p><b>Gold dots</b> are {hits.toLocaleString('en')} published tracker hits. Lines join hits assigned to the same track.</p>
      <button className="hit-mode" aria-pressed={hitsOnly} onClick={() => {
          stopScan(); setHitsOnly(!hitsOnly); setLayers(l => ({ ...l, tracks: true }));
      }}>Hits only</button>
       <p><b>Cell energy.</b> {litCells} of {data.cells.length.toLocaleString('en')} cell faces meet the cut. Brighter blue means higher energy. These cells aren’t matched to individual tracks here.</p>
      <div className="energy-key" role="group" aria-label="Minimum cell energy">{cuts.map((cut, i) =>
        <button key={cut} aria-pressed={minBin === i + 1} onClick={() => {
          stopScan(); setMinBin(i + 1); setLayers(l => ({ ...l, cells: true }));
         }}>≥{cut} GeV</button>)}</div></>}
       {tool === 'muons' && <><p>Choose a muon to see its full path. The number is its momentum across the beam.</p>
      <div className="scan-muon-list">{data.muons.map((m, i) => <button key={i} aria-pressed={selected === i} onClick={() => inspect(i)}>
         <span>μ{['₁', '₂', '₃', '₄'][i]} <small>{m.charge > 0 ? '+1' : '−1'}e</small></span><b>{m.pt} GeV/c</b></button>)}</div></>}
    <p className="scan-source">The scan shows layers, not flight time.</p>
    <p className="source-line">Run {data.run} · Event {data.event} <RecordLink record={300}/></p>
    </details></div></>}</section>;
}

export function TrackExhibit({ guide }: { guide?: TourControls }) {
  const [data, setData] = useState<DisplayEvent | null>(null);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadDisplay(controller.signal).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);
  if (error) return <section role="alert"><h1>Could not load track display</h1>
    <button onClick={() => { setError(false); retry(n => n + 1); }}>Retry</button>
    {guide && <button onClick={guide.end}>Leave tour</button>}</section>;
  return data ? <Scan data={data} guide={guide}/> : <><p role="status">Loading the four-muon event…</p>
    {guide && <button onClick={guide.end}>Leave tour</button>}</>;
}
