import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { loadSample, loadStarter, nextIndex, type Collision } from './data/events';
import { JPSI_BIN } from './data/histogram';
import { DirectionView } from './features/DirectionView';
import { Discover, type BrowsePosition } from './features/Discover';
import type { DetailPage } from './features/EventDetails';
import { EventComparison, MassPrediction } from './features/EventComparison';
import { Method } from './features/Method';
import { tour, type TourControls } from './features/EventTour';
import { moments } from './features/SpecialMoments';
import { TrackExhibit } from './features/TrackExhibit';

type View = typeof tour[number]['view'] | 'About';

function App() {
  const [view, setView] = useState<View>('Replay');
  const [starter, setStarter] = useState<Collision[] | null>(null);
  const [sample, setSample] = useState<Collision[] | null>(null);
  const [starterError, setStarterError] = useState(false);
  const [sampleError, setSampleError] = useState(false);
  const [attempt, retry] = useState(0);
  const [sampleAttempt, retrySample] = useState(0);
  const [index, setIndex] = useState(0);
  const [sequence, setSequence] = useState(false);
  const [pendingStep, setPendingStep] = useState<-1 | 1 | null>(null);
  const [entry, setEntry] = useState<'title' | 'film' | 'exhibit'>('title');
  const [page, setPage] = useState<DetailPage | null>(null);
  const finishOpening = useCallback(() => setEntry('exhibit'), []);
  const filming = entry === 'film';
  const entered = entry !== 'title';
  // The guide, inspector and browser can open a fresh viewer. Player skips keep it mounted.
  const [viewerVersion, resetViewer] = useReducer((n: number) => n + 1, 0);
  const [pinned, pin] = useState<Collision | null>(null);
  const [particle, selectParticle] = useState<number | null>(null);
  const [stop, setStop] = useState<number | null>(null);
  const [guideFocus, setGuideFocus] = useState<TourControls['focus']>();
  const [guideBin, setGuideBin] = useState<number | null>(null);
  const [guideMuon, setGuideMuon] = useState<number | null>(null);
  const [moment, setMoment] = useState<number | null>(null);
  const inMoments = moment !== null;
  const [browse, setBrowse] = useState<BrowsePosition>({ bin: null, page: 0, expanded: false });
  const listReturn = useRef<{ index: number; scrollY: number } | null>(null);
  const main = useRef<HTMLElement>(null);
  const focusAfterSelection = useRef<string | null>(null);
  useLayoutEffect(() => {
    const target = focusAfterSelection.current ?? (document.activeElement?.id === 'moment-title' ? 'next-moment' : null);
    if (target) {
      const control = document.getElementById(target);
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: 'nearest' });
    }
    focusAfterSelection.current = null;
  }, [viewerVersion, stop, page, index, moment, sample]);
  useLayoutEffect(() => {
    // Only a direct return from a list row should bypass the spectrum at the top.
    if (view !== 'Replay') {
      const saved = listReturn.current;
      listReturn.current = null;
      if (view === 'Discover' && saved?.index === index) {
        const row = main.current?.querySelector<HTMLButtonElement>('.events button[aria-current]');
        if (row) {
          window.scrollTo(0, saved.scrollY);
          row.focus({ preventScroll: true });
          row.scrollIntoView({ block: 'nearest' });
          return;
        }
      }
    }
    // The guide scrolls its own focus target into view, including with larger type.
    if (document.getElementById('guide-stop') || document.activeElement?.matches('#guide-launch, #next-moment, #moment-title')) return;
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [entry, view]);
  const rows = sample ?? starter;
  const featured = moment === null ? undefined : moments[moment];
  const featuredIndex = featured && sample ? sample.findIndex(e => e.run === featured.run && e.event === featured.event) : -1;
  const selected = rows?.[featuredIndex >= 0 ? featuredIndex : index];
  const guideAvailable = starter && tour.every(s => s.view !== 'Replay' || starter.some(e => e.event === s.event && e.run === s.run));
  const topic = stop === null ? null : tour[stop].topic;
  const firstExample = (topic === 'Angle' || topic === 'Prediction') && starter?.find(e => e.run === tour[0].run && e.event === tour[0].event);
  const secondExample = topic === 'Prediction' && starter?.find(e => e.run === tour[1].run && e.event === tour[1].event);
  const guide = stop === null ? undefined : { step: stop, go: showStop, end: endGuide, moments: startMoments, focus: guideFocus };
  function showStop(step: number, focus?: TourControls['focus']) {
    const target = tour[step];
    if (target.view === 'Replay') {
      const i = rows?.findIndex(e => e.run === target.run && e.event === target.event);
      if (i === undefined || i < 0) return;
      setIndex(i);
      // Energy, momentum and mass describe the same pair. Keep the reader's view of it.
      if (stop === null || tour[stop].view !== 'Replay' || i !== index) resetViewer();
    }
    if (stop === null) {
      setGuideBin(null);
      setGuideMuon(null);
    }
    setGuideFocus(focus);
    navigate(target.view, step);
  }
  const selectEvent = useCallback((i: number, focusId: string | null = null) => {
    focusAfterSelection.current = focusId;
    setPendingStep(null);
    setSequence(false);
    resetViewer();
    selectParticle(null);
    setStop(null);
    setMoment(null);
    setIndex(i);
  }, []);
  const stepTo = useCallback((direction: -1 | 1, length: number) => {
    focusAfterSelection.current = direction === 1 ? 'next-collision' : 'previous-collision';
    setPendingStep(null);
    setPage(null);
    selectParticle(null);
    setIndex(i => nextIndex(i, direction, length));
  }, []);
  function stepCollision(direction: -1 | 1) {
    if (!rows) return;
    // The local starter is a prefix, not a separate playlist.
    if (!sample && (index + direction < 0 || index + direction >= rows.length)) {
      setSampleError(false);
      setPendingStep(direction);
    } else {
      stepTo(direction, rows.length);
    }
  }
  const advance = useCallback(() => {
    if (!sample) return;
    setIndex(i => nextIndex(i, 1, sample.length));
    selectParticle(null);
  }, [sample]);
  const needSample = view === 'Discover' || sequence || pendingStep !== null || inMoments;
  const toggleSequence = useCallback((enabled: boolean) => {
    setSequence(enabled);
    setPendingStep(null);
    if (enabled) {
      setSampleError(false);
      setStop(null);
    }
  }, []);
  useEffect(() => {
    if (!entered) return;
    const request = new AbortController();
    loadStarter(request.signal)
      .then(rows => { if (!request.signal.aborted) setStarter(rows); })
      .catch(() => { if (!request.signal.aborted) setStarterError(true); });
    return () => request.abort();
  }, [attempt, entered]);
  useEffect(() => {
    if (!needSample || !starter?.length || sample) return;
    const request = new AbortController();
    loadSample(starter, request.signal)
      .then(rows => {
        if (request.signal.aborted) return;
        setSample(rows);
        if (pendingStep) stepTo(pendingStep, rows.length);
      })
      .catch(() => { if (!request.signal.aborted) setSampleError(true); });
    return () => request.abort();
  }, [needSample, starter, sample, sampleAttempt, pendingStep, stepTo]);
  function navigate(to: View, guideStep: number | null = null) {
    if (featuredIndex >= 0) setIndex(featuredIndex);
    setMoment(null);
    setSequence(false);
    setPendingStep(null);
    selectParticle(null);
    setPage(null);
    setStop(guideStep);
    if (to === 'Discover' && sampleError) {
      setSampleError(false);
      retrySample(n => n + 1);
    }
    setView(to);
  }
  const error = starterError || (view === 'Discover' && sampleError);
  function tryAgain() {
    if (inMoments) document.getElementById('moment-title')?.focus({ preventScroll: true });
    if (!starter?.length) {
      setStarter(null);
      setStarterError(false);
      retry(n => n + 1);
    } else {
      setSampleError(false);
      retrySample(n => n + 1);
    }
  }
  function closeDetails() {
    focusAfterSelection.current = stop === null ? 'details-toggle' : 'guide-stop';
    setPage(null);
  }
  function togglePin() {
    setPage(null);
    if (pinned) {
      pin(null);
      if (page) focusAfterSelection.current = 'next-collision';
      else document.getElementById('next-collision')?.focus({ preventScroll: true });
    } else if (selected) {
      pin(selected);
      stepCollision(1);
    }
  }
  function endGuide() {
    selectEvent(index, 'guide-launch');
    setView('Replay');
    setPage(null);
  }
  function startMoments() {
    setView('Replay');
    resetViewer();
    focusAfterSelection.current = sample ? 'next-moment' : 'moment-title';
    setStop(null);
    setPage(null);
    selectParticle(null);
    setPendingStep(null);
    if (sampleError && !sample) retrySample(n => n + 1);
    setSampleError(false);
    setMoment(0);
    setSequence(false);
  }
  function leaveMoments() {
    selectEvent(featuredIndex >= 0 ? featuredIndex : index, 'moments-launch');
  }
  function openPeak() {
    setBrowse({ bin: JPSI_BIN, page: 0, expanded: false });
    navigate('Discover');
  }
  if (entry === 'title') return <main className="opening-title" aria-label="ParticleReplay"
    data-reveal={document.visibilityState === 'visible' ? '' : undefined}>
    <h1><button onClick={() => setEntry(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'exhibit' : 'film')}>
      Watch a proton collision
    </button></h1>
  </main>;
  return <main id="main" ref={main} tabIndex={-1} className={view === 'Replay' ? 'collision' : 'collection'}
       aria-label={filming ? 'Opening collision' : view === 'Replay' ? 'Muon pair' : view}
       onKeyDown={e => { if (e.key === 'Escape') { if (page) closeDetails(); else if (inMoments) leaveMoments(); else if (guide) endGuide(); } }}>
       {view !== 'Replay' && !guide && <button className="back-link" onClick={() => navigate('Replay')}>Back to collision</button>}
       {view === 'About' ? <Method /> : view === 'Tracks' ? <TrackExhibit guide={guide}/> :
        error || starter?.length === 0 ? <section role="alert">
          <h1>{error ? 'Could not load events' : 'No events available'}</h1>
          <button onClick={tryAgain}>Retry</button>
          {guide && <button onClick={endGuide}>Leave tour</button>}
        </section>
        : !starter ? <p role="status">Loading collision data…</p>
          : view === 'Compare' && guide && firstExample && secondExample ? <MassPrediction guide={guide} first={firstExample} second={secondExample}/>
          : view === 'Discover' ? sample ? <Discover guide={guide} rows={sample} current={index}
            position={guide ? { bin: guideBin, page: 0, expanded: false } : browse}
            onPosition={guide ? position => setGuideBin(position.bin) : setBrowse}
            open={(event, fromList) => {
              const i = sample.indexOf(event);
              listReturn.current = fromList ? { index: i, scrollY: window.scrollY } : null;
              setIndex(i);
              setGuideFocus(undefined);
              navigate('Replay', stop);
            }} />
           : <><p className="spectrum-loading" role="status">Loading the sample and calculating pair masses…</p>{guide && <button onClick={endGuide}>Leave tour</button>}</>
         : selected && rows && <DirectionView key={viewerVersion} data={selected} finishOpening={filming ? finishOpening : undefined}
            stepCollision={stepCollision} loadingStep={pendingStep !== null} discover={() => navigate('Discover')}
              particle={topic === 'Energy' ? guideMuon : particle} selectParticle={topic === 'Energy' ? setGuideMuon : selectParticle}
             sequence={sequence} advance={sample ? advance : undefined}
             loadError={sampleError} retry={tryAgain} setSequence={toggleSequence}
             pinned={pinned}
             startGuide={guideAvailable ? () => showStop(0) : undefined}
             startMoments={startMoments}
             moment={moment === null ? undefined : {
               step: moment, ready: featuredIndex >= 0, end: leaveMoments, discover: openPeak,
               error: sample && featuredIndex < 0 ? 'Featured pair missing from this sample.' : sampleError ? 'Could not load events.' : '',
               retry: sample ? undefined : tryAgain, skip: direction => {
                 const step = moment + direction;
                 focusAfterSelection.current = direction < 0 && step > 0 ? 'previous-moment' : 'next-moment';
                 setMoment(step);
                 selectParticle(null);
               }
             }}
             guide={guide}
             details={{ page, show: setPage, close: closeDetails, togglePin,
               tracks: () => navigate('Tracks'), about: () => navigate('About'),
               compare: firstExample && <EventComparison data={selected} firstExample={firstExample}/> }}
           />}
       {view !== 'Replay' && !guide && <nav className="further" aria-label="Explore more">
         {(['Discover', 'Tracks', 'About'] as const).filter(v => v !== view).map(v =>
           <button key={v} onClick={() => navigate(v)}>{v}</button>)}
       </nav>}
    </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
