import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { Collision } from '../data/events';
import { formatPairMass } from '../data/histogram';
import { Detector, Orientation, blendCamera, home, pairCamera, projection, type Camera } from './Detector';
import { openingAngle } from '../physics/directions';
import { BeamPassage } from './BeamPassage';
import { MuonDirections } from './MuonDirections';
import { fadeStartMs, fullReplayMs, openingEnd, replayFrame, sequenceEndMs, shortReplayMs } from './replayTiming';
import { EventDetails, type DetailOptions, type DetailPage } from './EventDetails';
import { PinnedComparison } from './EventComparison';
import { Player, PlayerIcon } from './Player';
import { SpecialMoments, type MomentOptions } from './SpecialMoments';
import { MomentumReading, ReplayGuide, tour, type Axis, type TourControls } from './EventTour';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface DirectionProps {
  data: Collision; finishOpening?: () => void;
  stepCollision: (direction: -1 | 1) => void; loadingStep: boolean; discover: () => void;
  guide?: TourControls; details: DetailOptions; pinned: Collision | null;
  startGuide?: () => void; startMoments: () => void; moment?: MomentOptions;
  particle: number | null; selectParticle: (index: number | null) => void;
  sequence: boolean; setSequence: (enabled: boolean) => void; advance?: () => void; loadError: boolean; retry: () => void;
}

export function DirectionView({
  data, finishOpening, stepCollision, loadingStep, discover, details, guide, startGuide,
  startMoments, moment, pinned, particle, selectParticle, sequence, setSequence, advance, loadError, retry,
}: DirectionProps) {
  const [freeCamera, setCamera] = useState(home);
  const [flat, setFlat] = useState(false);
  const [shell, setShell] = useState(false);
  const [detailRoot, setDetailRoot] = useState<DetailPage>('summary');
  const [axis, setAxis] = useState<Axis>(3);
  const topic = guide && tour[guide.step].topic;
  const [followPair, setFollowPair] = useState(true);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const opening = !!finishOpening && !reduced;
  const [fadeReadings] = useState(() => opening && document.visibilityState === 'visible');
  const [position, setPosition] = useState(opening ? 0 : 1);
  const [single, setSingle] = useState<'full' | 'quick' | null>(opening ? 'full' : null);
  const quick = single === 'quick';
  const playing = single === 'full';
  const [speed, setSpeed] = useState(1);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean; muon: number | null; pose: Camera } | null>(null);
  const flight = useRef<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const elapsed = useRef(position);
  const inMoments = !!moment;
  const continuous = sequence && !!advance;
  const [sequencePaused, setSequencePaused] = useState(false);
  const running = continuous || single !== null;
  const shortReplay = quick || continuous;
  const { progress, phase, turn, travel, reveal, push, opacity, framing, beam } = replayFrame(position, shortReplay, flat);
  const aligned = useMemo(() => pairCamera(data.muons[0].vector, data.muons[1].vector), [data]);
  // The cutaway is dark during the turn. Project it once in the final pair plane.
  const pairView = useMemo(() => ({ ...aligned, zoom: freeCamera.zoom }), [aligned, freeCamera.zoom]);
  const detectorCamera = followPair ? pairView : freeCamera;
  const camera = followPair && turn < 1 ? blendCamera({ ...home, zoom: freeCamera.zoom }, pairView, turn) : detectorCamera;
  const faceOn = followPair && !flat && turn === 1;
  const project = projection(camera, flat);
  const angle = useMemo(() => openingAngle(data.muons[0].vector, data.muons[1].vector).toFixed(1), [data]);
  const shellLight = flat ? 1 : .7 * reveal;
  const inspected = particle === null ? null : data.muons[particle];
  const reference = guide || inMoments ? null : pinned;
  const comparingPair = reference && (reference.run !== data.run || reference.event !== data.event);
  function stopFlight() {
    if (flight.current !== null) cancelAnimationFrame(flight.current);
    flight.current = null;
  }
  function facePair() {
    if (sequence) { setSequence(false); seek(1); }
    setFlat(false);
    stopFlight();
    if (reduced) { setCamera(aligned); setFollowPair(true); return; }
    const start = performance.now();
    setCamera(camera);
    setFollowPair(false);
    const tick = (now: number) => {
      const t = clamp((now - start) / 280, 0, 1);
      if (t === 1) { flight.current = null; setCamera(aligned); setFollowPair(true); return; }
      setCamera(blendCamera(camera, aligned, t));
      flight.current = requestAnimationFrame(tick);
    };
    flight.current = requestAnimationFrame(tick);
  }
  function seek(value: number) {
    elapsed.current = value;
    setPosition(value);
  }
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setReduced(preference.matches);
      if (preference.matches) { stopFlight(); setSingle(null); setSequence(false); seek(1); finishOpening?.(); }
    };
    if (preference.matches) finishOpening?.();
    const surface = svg.current;
    function wheel(event: WheelEvent) {
      if (document.activeElement !== surface || event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      stopFlight();
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 200 : 1;
      setCamera(c => ({ ...c, zoom: clamp(c.zoom * Math.exp(-event.deltaY * units * .002), .65, 1.35) }));
    }
    surface?.addEventListener('wheel', wheel, { passive: false });
    preference.addEventListener('change', update);
    return () => {
      stopFlight();
      surface?.removeEventListener('wheel', wheel);
      preference.removeEventListener('change', update);
    };
  }, [setSequence, finishOpening]);
  useEffect(() => {
    function onVisibility() {
      if (finishOpening) {
        setSingle(!document.hidden && !reduced ? 'full' : null);
      } else if (document.hidden) {
        stopFlight();
        setSingle(null);
        // A step or sequence settles on the pair. A single replay keeps its exact frame.
        if (quick || continuous) seek(1);
        if (continuous) setSequencePaused(true);
        setSequence(false);
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [finishOpening, reduced, quick, continuous, setSequence]);
  // Keep the controls mounted during skips. A new pair gets its own clock,
  // including when the user skips in the middle of continuous playback.
  const previousPair = useRef(data);
  useLayoutEffect(() => {
    const changed = previousPair.current !== data;
    previousPair.current = data;
    if (changed || continuous) {
      stopFlight();
      setSequencePaused(false);
      setFollowPair(true);
      setFlat(false);
      const animate = !reduced && (continuous || !inMoments);
      setSingle(animate && !continuous ? 'quick' : null);
      seek(animate ? 0 : 1);
    } else if (inMoments) seek(1);
  }, [data, continuous, reduced, inMoments]);
  useEffect(() => {
    if (!running) return;
    if (reduced) {
      if (!continuous || !advance) return;
      const timer = window.setInterval(advance, 4000);
      return () => window.clearInterval(timer);
    }
    // Time spent waiting for the first visible frame is not part of the opening.
    let previous: number | null = finishOpening || shortReplay ? null : performance.now();
    const revealMs = shortReplay ? shortReplayMs : fullReplayMs;
    const end = finishOpening ? openingEnd : 1;
    let frame: number;
    let hold: number | undefined;
    const tick = (time: number) => {
      const step = elapsed.current + Math.max(0, time - (previous ?? time)) * speed / revealMs;
      previous = time;
      if (continuous && step * revealMs >= sequenceEndMs) {
        advance?.();
        return; // The new row starts its own clock.
      }
      if (!continuous && step >= end) {
        seek(1);
        setSingle(null);
        finishOpening?.();
        return;
      }
      seek(step);
      // Sleep through the still part of each row. The next frame uses the same
      // timestamp basis, so time spent waiting counts towards the hold.
      if (continuous && step >= 1 && step * revealMs < fadeStartMs) {
        hold = window.setTimeout(() => {
          frame = requestAnimationFrame(tick);
        }, (fadeStartMs - step * revealMs) / speed);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      window.clearTimeout(hold);
      cancelAnimationFrame(frame);
    };
  }, [running, continuous, reduced, speed, advance, finishOpening, shortReplay, data]);

  function toggle() {
    if (sequence) return toggleAll();
    if (quick) { setSequence(false); setSingle(null); seek(1); return; }
    if (reduced) return;
    setSequencePaused(false);
    if (!playing && elapsed.current >= 1) { selectParticle(null); seek(0); }
    setSingle(playing ? null : 'full');
  }
  function toggleAll() {
    setSingle(null);
    setSequencePaused(continuous);
    if (sequence || quick) seek(1);
    if (!sequence) selectParticle(null);
    setSequence(!sequence);
  }
  function openDetails() {
    if (sequence || loadingStep) setSequence(false);
    if (sequence || single) { setSingle(null); seek(1); }
    setSequencePaused(false);
    details.show('summary');
  }
  function rotate(dx: number, dy: number, from = camera) {
    stopFlight();
    if (flat) return from;
    const pose = { zoom: camera.zoom, yaw: from.yaw + dx, pitch: clamp(from.pitch + dy, -Math.PI / 2, Math.PI / 2) };
    setFollowPair(false);
    setCamera(pose);
    return pose;
  }
  function zoom(step: number) {
    stopFlight();
    setCamera(c => ({ ...c, zoom: clamp(c.zoom + step, 0.65, 1.35) }));
  }
  function key(event: KeyboardEvent) {
    switch (event.key) {
      case 'ArrowLeft': rotate(-0.15, 0); break;
      case 'ArrowRight': rotate(0.15, 0); break;
      case 'ArrowUp': rotate(0, 0.15); break;
      case 'ArrowDown': rotate(0, -0.15); break;
      case '+': case '=': zoom(0.1); break;
      case '-': zoom(-0.1); break;
      case 'Home': facePair(); break;
      case ' ':
        if (moment) return;
        if (!guide || topic === 'Directions') toggle();
        break;
      default: return;
    }
    event.preventDefault();
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    const prev = drag.current;
    if (prev?.id !== event.pointerId) return;
    if (!prev.moved && Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < 4) return;
    // Several moves can arrive before React draws a frame. Keep every delta.
    const pose = rotate((prev.x - event.clientX) / 120, (event.clientY - prev.y) / 120, prev.pose);
    drag.current = { ...prev, x: event.clientX, y: event.clientY, moved: true, pose };
  }
  function choose(i: number) {
    if (sequence) setSequence(false);
    setSingle(null);
    seek(1);
    selectParticle(particle === i ? null : i);
  }
  const drawing = <svg ref={svg} viewBox="-184 -130 368 260" className={flat ? 'flat' : ''}
      style={finishOpening ? { '--film-offset': 1 - framing } as CSSProperties : undefined}
       tabIndex={finishOpening ? undefined : 0} role="img" aria-label="Two muon directions from a shared origin" aria-describedby="plot-desc" onKeyDown={finishOpening ? undefined : key}
      // Without this, a fast drag that leaves the drawing selects text across the page.
      onPointerDown={e => {
        if (finishOpening || !e.isPrimary || e.button !== 0) return;
        stopFlight();
        e.currentTarget.focus({ preventScroll: true });
        const hit = (e.target as Element).closest<SVGGElement>('[data-muon]');
        if (flat && !hit) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, muon: hit ? Number(hit.dataset.muon) : null, pose: camera };
      }} onPointerMove={move} onPointerUp={e => {
        const tap = drag.current;
        if (tap?.id === e.pointerId && !tap.moved && tap.muon !== null) choose(tap.muon);
      }} onLostPointerCapture={e => { if (drag.current?.id === e.pointerId) drag.current = null; }}>
      <desc id="plot-desc">{finishOpening
        ? `Two illustrated proton beams meet. The lines that follow show the two muon directions recorded by CMS in event ${data.event}.`
        : `Each line shows one muon’s momentum direction. The detector and collision timing are schematic. Drag or use arrow keys in 3D to rotate. ${guide || moment ? `The 3D opening angle is ${angle} degrees.` : 'Open Details for the published measurements.'}`}</desc>
      <g className="collision-scene" transform={`scale(${push})`} opacity={opacity}>
        <g opacity={shellLight}><Detector camera={detectorCamera} flat={flat} shell={shell} /></g>
        <BeamPassage project={project} beam={beam}/>
        <MuonDirections data={data} camera={detectorCamera} flat={flat} faceOn={faceOn} angle={angle}
          particle={particle} travel={travel} reveal={reveal}/>
        {!beam.incoming && <circle r="2.2" fill="#fff5d5" pointerEvents="none" />}
        {topic === 'Directions' && progress === 1 && <circle className="guide-origin" r="8" pointerEvents="none"/>}
      </g>
      {(details.page === 'settings' || topic === 'Momentum') &&
        <Orientation camera={camera} flat={flat} activeAxis={topic === 'Momentum' ? axis : undefined}/>}
      {!faceOn && travel > 0 && <g className="angle-reference" opacity={opacity} transform="translate(-159 100)" aria-hidden="true">
        <path className="profile-first" d="M0,0h22"/>
        <path className="profile-second" d="M0,0h22" transform={`rotate(${-Number(angle)})`}/>
        <text x="29" y="0">3D · {angle}°</text>
      </g>}
    </svg>;
  const readings = !finishOpening && <div className="room-reading" data-reveal={fadeReadings && !reduced ? '' : undefined}>
          <h1 className="identity" aria-live={sequence || guide || moment ? 'off' : 'polite'} aria-atomic="true">
            {continuous ? <span className="sequence-indicator">Playing sequence</span> :
              sequencePaused ? <span className="sequence-paused">Sequence paused</span> : 'CMS muon pair'} <span>·</span> Event {data.event}
          </h1>
          {topic === 'Energy' && <div className="legend guide-muons" role="group" aria-label="Select a muon">
            {data.muons.map((m, i) => <button key={i} className={`m${i + 1}`} aria-pressed={particle === i}
              aria-label={`Muon ${i + 1}`} aria-description={`Charge ${m.charge === '1' ? 'positive' : 'negative'} one e`}
              onClick={() => choose(i)}><i aria-hidden="true"/>Muon {i + 1} · {m.charge === '1' ? '+1' : '−1'}e</button>)}
          </div>}
          {topic === 'Momentum' && <MomentumReading data={data} axis={axis} onAxis={setAxis}/>}
          {(!guide || topic === 'Pair mass' || topic === 'Spectrum') && !comparingPair && <dl className="pair-summary">
            <div className="opening-angle"><dt>3D opening angle</dt><dd>{angle}°</dd></div>
            <div className="particle-readout" aria-live={sequence ? 'off' : 'polite'}>
              {inspected && particle !== null && !guide && !moment
                ? <><dt>Muon {particle + 1} energy · {inspected.charge === '1' ? '+1' : '−1'}e</dt><dd>{inspected.printed[0]} <small>GeV</small></dd></>
                : <><dt>Calculated pair mass</dt><dd>{formatPairMass(data.mass)} <small>GeV/c²</small></dd></>}
            </div>
          </dl>}
          {reference && <PinnedComparison pinned={reference} current={comparingPair ? data : null} clear={details.togglePin}/>}
          {comparingPair && inspected && <p className="guide-energy">Muon {Number(particle) + 1} · {inspected.printed[0]} GeV · {inspected.charge === '1' ? '+1' : '−1'}e</p>}
          {!guide && !moment && <Player playing={sequence} single={playing}
             toggle={playing ? toggle : toggleAll} step={stepCollision}
             pending={loadingStep || (sequence && !advance)}/>}
          {!guide && !moment && <nav className="room-actions" aria-label="Explore this collision">
            <button id="details-toggle" aria-haspopup="dialog" aria-expanded={!!details.page} aria-controls="event-details"
              onClick={openDetails}>Details</button>
            <button onClick={discover}>Discover</button>
            {startGuide && <button id="guide-launch" onClick={startGuide}>Beginner guide</button>}
            <button id="moments-launch" onClick={startMoments}>Special moments</button>
          </nav>}
          {!moment && (sequence || loadingStep) && !advance && (loadError ?
            <p className="sequence-status" role="alert">Could not load more events. <button onClick={retry}>Retry</button></p>
            : <p className={sequence ? 'sr-only' : 'sequence-status'} role="status">Loading 10,000 events…</p>)}
      </div>;
  return <section className="viewer" aria-label="Muon directions">
    {guide ? <div className="stage guide-stage" onKeyDown={event => {
      if (topic === 'Angle' && !event.defaultPrevented && event.key.startsWith('Arrow') &&
          !event.altKey && !event.metaKey && !event.ctrlKey && !event.currentTarget.querySelector('.tour-picker[aria-expanded=true]')) {
        svg.current?.focus({ preventScroll: true });
        key(event);
      }
    }}>
      <div className="guide-visual">{drawing}{readings}</div>
      <ReplayGuide key={topic} guide={guide} data={data} axis={axis} particle={particle} choose={choose}
        tilted={!followPair} reset={facePair} playing={playing} paused={!playing && progress < 1}
        toggle={toggle} reduced={reduced} inspect={page => { setDetailRoot(page); details.show(page); }}/>
    </div> : moment ? <div className="stage guide-stage">
      <div className="guide-visual">{drawing}{readings}</div>
      <SpecialMoments {...moment}/>
    </div> : <div className={`stage${finishOpening ? ' opening-film' : ''}${reference ? ' has-pin' : ''}`}>
      {drawing}{readings}
    </div>}
    {!finishOpening && <EventDetails {...details} pinned={!!pinned} data={data} particle={particle} rootPage={detailRoot}
      playback={details.page === 'settings' && <>
        <div className="transport">{reduced ? <span className="motion-note">Reduced motion · still view</span> : <>
          <button disabled={sequence && !advance} onClick={toggle} aria-label={running ? 'Pause' : 'Play'}>
            <PlayerIcon mark={running ? 'pause' : 'play'}/>
          </button>
          <label className="scrubber"><span className="sr-only">Replay position</span>
            <input type="range" min="0" max="100" step="1" value={Math.round(progress * 100)}
              aria-valuetext={`${phase}, ${Math.round(progress * 100)} percent of replay`}
              onChange={e => { setSequence(false); setSingle(null); seek(Number(e.target.value) / 100); }} />
          </label>
        </>}</div>
        <div className="plot-foot">
          {!reduced && <div className="toolbar">
            <button onClick={() => { setSequence(false); selectParticle(null); seek(0); setSingle('full'); }}>Restart</button>
            <label className="speed"><span className="sr-only">Playback speed</span><span className="select-wrap">
              <select value={speed} onChange={e => setSpeed(Number(e.target.value))}>
                {[0.5, 1, 2].map(n => <option key={n} value={n}>{n}×</option>)}</select></span></label>
          </div>}
        </div></>} camera={details.page === 'settings' && <>
        <div className="legend" role="group" aria-label="Inspect a particle">{data.muons.map((m, i) =>
          <button key={i} className={`m${i + 1}`} aria-pressed={particle === i} onClick={() => choose(i)}>
            <i aria-hidden="true"/>Muon {i + 1} · {m.charge === '1' ? '+1' : '−1'}e
          </button>)}</div>
        <div className="toolbar view-tools" role="group" aria-label="Camera">
          <button onClick={() => zoom(-0.1)} disabled={camera.zoom <= 0.65} aria-label="Zoom out">−</button>
          <button onClick={() => zoom(0.1)} disabled={camera.zoom >= 1.35} aria-label="Zoom in">+</button>
          <button onClick={facePair}>Reset camera</button>
          <button className="layers-toggle" aria-pressed={shell} onClick={() => setShell(!shell)}>Schematic layers</button>
          <div className="plane-switch" role="group" aria-label="Projection">
            <button aria-pressed={!flat} onClick={() => setFlat(false)}>3D</button>
            <button aria-pressed={flat} onClick={() => { stopFlight(); setFlat(true); }}>2D</button>
          </div>
        </div>
        <p className="caption">{flat ? 'XY plane · looking along the beam.' : 'Drag or use arrows to turn. + / − to zoom, Home to reset.'}</p>
        </>}/>}
  </section>;
}
