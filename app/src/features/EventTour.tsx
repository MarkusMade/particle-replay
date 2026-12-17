import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Collision } from '../data/events';
import { PlayerIcon } from './Player';

export const massExample = { run: '146436', event: '91168213' };

export const tour = [
  { view: 'Replay', run: '146436', event: '91129167', topic: 'Directions', title: 'One event, two muons',
    question: 'How do I control Replay?',
    answer: 'Play runs a sequence. Step with the side buttons. For speed, zoom or 2D, open Details → Settings.' },
  { view: 'Replay', run: '146436', event: '90916331', topic: 'Angle', title: 'Turn the view',
    question: 'How do I compare my own pairs?',
    answer: 'Details → Pin & compare holds one pair on the left. Step through others on the right. End with Clear pin.' },
  { view: 'Replay', ...massExample, topic: 'Energy', title: 'Which carries more energy?',
    question: 'What do +1e and −1e mean?',
    answer: 'e is a unit of electric charge. These muons have opposite charges: +1e and −1e.' },
  { view: 'Replay', ...massExample, topic: 'Momentum', title: 'Try another axis',
    question: 'Why measure it in GeV/c?',
    answer: 'Divide the energy unit GeV by c, the speed of light in vacuum, to get a unit of momentum.' },
  { view: 'Replay', ...massExample, topic: 'Pair mass', title: 'One mass for the pair',
    question: 'What does GeV/c² mean?',
    answer: 'GeV/c² is a unit of mass. E = mc² links mass to energy at rest. Here c is the speed of light.' },
  { view: 'Compare', topic: 'Prediction', title: 'Which pair is heavier?',
    question: 'Is the angle enough?',
    answer: 'At the same energies, a wider angle means more pair mass. Change the energies and that can reverse.' },
  { view: 'Discover', topic: 'Spectrum', title: 'Find the pair',
    question: 'What makes a peak?',
    answer: 'Many particles of one kind can split into muon pairs and leave a peak near their mass. One pair can’t tell us which kind.' },
  { view: 'Tracks', topic: 'Tracks', title: 'Look inside CMS',
    question: 'How can I explore the layers?',
    answer: 'Open Details → Tracks → Layers & measurements. Raise the minimum energy to highlight stronger signals.' },
] as const;

export interface TourControls {
  step: number;
  go: (step: number, focus?: 'back' | 'next') => void;
  focus?: 'back' | 'next';
  end: () => void;
  moments: () => void;
}

// Each view supplies the observation and the real control that changes it.
export function EventTour({ guide, children, action, preview = false, title, pause, finish }: {
  guide: TourControls; children: string; action?: ReactNode; preview?: boolean; title?: string;
  pause?: () => void; finish?: () => void;
}) {
  const { step, go, end, focus } = guide;
  const heading = useRef<HTMLHeadingElement>(null);
  const nav = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLButtonElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const lesson = tour[step];
  // A new observation (e.g. choosing another axis) replaces the optional answer.
  const [observation, setObservation] = useState(children);
  if (observation !== children) {
    setObservation(children);
    setExplaining(false);
  }
  useLayoutEffect(() => {
    // Keep repeated Enter presses on the same action, even after a view loads.
    const key = focus && nav.current?.querySelector<HTMLButtonElement>(`.tour-${focus}`);
    const target = key || heading.current;
    target?.focus({ preventScroll: true });
    // Keep the explanation and its controls together when enlarged type needs more room.
    const card = target?.closest('.tour-strip');
    if (card && card.getBoundingClientRect().height <= innerHeight) {
      card.scrollIntoView({ block: 'nearest' });
    } else target?.scrollIntoView({ block: 'nearest' });
  }, [step, focus]);
  const next = tour[step + 1];
  function closePicker() {
    setChoosing(false);
    picker.current?.focus({ preventScroll: true });
  }
  return <section className="tour-strip" aria-label="Beginner guide" onKeyDown={e => {
    if (e.key !== 'Escape' || (!choosing && !explaining)) return;
    e.stopPropagation();
    if (choosing) closePicker();
    else {
      setExplaining(false);
      question.current?.focus();
    }
  }}>
    <div className="tour-top">
      <button className="tour-picker" ref={picker} id="guide-position" aria-expanded={choosing}
        aria-controls="guide-topics" aria-description="Choose a topic" onClick={e => {
          e.currentTarget.focus({ preventScroll: true });
          if (!choosing) pause?.();
          setChoosing(!choosing);
        }}>
        {lesson.topic} · {step + 1} of {tour.length}
      </button>
      {next && <button onClick={end}>Leave tour</button>}
    </div>
    <div className="tour-topics" id="guide-topics" hidden={!choosing} role="group" aria-label="Go to a step">
      {tour.map(({ topic }, i) => <button key={topic} aria-current={i === step ? 'step' : undefined}
        onClick={() => { if (i === step && !preview) closePicker(); else { setChoosing(false); go(i); } }}>
        <span>{i + 1} </span>{topic}
      </button>)}
    </div>
    <div className="tour-page" inert={choosing}>
      <h2 id="guide-stop" ref={heading} tabIndex={-1} aria-describedby="guide-position guide-hint">
        {explaining ? lesson.question : preview ? 'One pair from the chart' : title ?? lesson.title}
      </h2>
      <p id="guide-hint" aria-live="polite" aria-atomic="true">{explaining ? lesson.answer : children}</p>
      <button className="tour-question" ref={question} aria-controls="guide-hint" aria-expanded={explaining}
        onClick={e => {
          e.currentTarget.focus({ preventScroll: true });
          if (!explaining) pause?.();
          setExplaining(!explaining);
        }}>{explaining ? 'Back to lesson' : lesson.question}</button>
      <div className="toolbar" ref={nav}>
        {step > 0 && <button className="tour-back" aria-describedby="guide-position guide-stop guide-hint"
          onClick={e => go(preview ? step : step - 1, e.detail === 0 && e.currentTarget === document.activeElement ? 'back' : undefined)}>
          {preview ? 'Back to spectrum' : 'Back'}
        </button>}
        {action}
        <button className="tour-next" aria-describedby="guide-position guide-stop guide-hint"
          onClick={e => next ? go(step + 1, e.detail === 0 && e.currentTarget === document.activeElement ? 'next' : undefined) : (finish ?? end)()}>
          {!next ? 'Finish' : next.view === 'Discover' || next.view === 'Tracks' ? next.view : 'Next'}
        </button>
      </div>
    </div>
  </section>;
}

export function ReplayGuide({ guide, data, particle, choose, tilted, reset, playing, paused, toggle, reduced, inspect, axis }: {
  guide: TourControls; data: Collision; particle: number | null; choose: (i: number) => void;
  tilted: boolean; reset: () => void; playing: boolean; paused: boolean; toggle: () => void; reduced: boolean;
  inspect: (page: 'compare' | 'values' | 'mass' | 'source') => void;
  axis: Axis;
}) {
  const selected = particle === null ? null : data.muons[particle];
  const { topic } = tour[guide.step];
  if (topic === 'Directions') {
    const action = reduced
      ? <button onClick={() => choose(particle === 0 ? 1 : 0)}>Highlight muon {particle === 0 ? 2 : 1}</button>
      : <button onClick={toggle}><PlayerIcon mark={playing ? 'pause' : 'play'}/>{playing ? 'Pause' : paused ? 'Resume' : 'Replay'}</button>;
    return <EventTour guide={guide} action={action} pause={playing ? toggle : undefined}>
      {playing || paused ? 'The flash illustrates the collision. The lines show the muons’ measured directions, not their speed.' :
        selected ? `The ${particle === 0 ? 'solid line shows muon 1' : 'dashed line shows muon 2'}. Both went almost the same way.` :
        'Each line shows a muon’s direction after the collision. A muon (μ) is like a heavier electron.'}
    </EventTour>;
  }
  if (topic === 'Angle') return <EventTour guide={guide} action={tilted
    ? <button onClick={reset}>Reset view</button>
    : <button onClick={() => inspect('compare')}>Compare events</button>}>
    {tilted ? 'The gap on screen changes. The true 3D angle in the corner stays the same.' :
      'Drag or use the arrow keys. Read the angle in degrees: 0° is the same way, 180° is opposite.'}
  </EventTour>;
  if (topic === 'Energy') {
    const ratio = Math.round(data.muons[0].vector[0] / data.muons[1].vector[0]);
    return <EventTour guide={guide} title={selected ? 'Length doesn’t show energy' : undefined}
      action={<button onClick={() => inspect('values')}>Measurements</button>}>
      {selected ? `Muon ${Number(particle) + 1} carried ${selected.printed[0]} GeV. ${particle === 0 ? `That’s about ${ratio} times the energy of muon 2.` : `Muon 1 carried about ${ratio} times as much.`}` :
        'Select each muon to read its energy in gigaelectronvolts (GeV). In Replay, tap its line.'}
    </EventTour>;
  }
  if (topic === 'Momentum') return <EventTour guide={guide} action={<button onClick={() => inspect('source')}>Source values</button>}>
    {axis === 3 ? 'Momentum tells how much motion and which way. Both point the same way along the beam (z). Try x.' :
      axis === 1 ? 'Along x, the signs differ. The arrows point opposite ways along this axis, so the numbers partly cancel.' :
      'Both y values are negative. That means the same way along y. The sign tells direction, not charge.'}
  </EventTour>;
  if (topic === 'Spectrum') return <EventTour guide={guide} preview>
    This pair counts once in its bar. In Discover, select a bar → Browse events to see all its pairs.
  </EventTour>;
  return <EventTour guide={guide} action={<button onClick={() => inspect('mass')}>Check mass</button>}>
    Pair mass includes the energy of the muons’ relative motion. In Replay, open Details → Pair mass.
  </EventTour>;
}

export type Axis = 1 | 2 | 3;
const axes = ['x', 'y', 'z'] as const;

export function MomentumReading({ data, axis, onAxis }: {
  data: Collision; axis: Axis; onAxis: (axis: Axis) => void;
}) {
  const [a, b] = data.muons.map(m => m.vector[axis]);
  // Keep the published digits in the two terms, and round only the displayed sum.
  const digits = Math.max(...data.muons.map(m => m.printed[axis].split('.')[1]?.length ?? 0));
  return <div className="momentum-reading">
    <div role="group" aria-label="Momentum axis" className="plane-switch">
      {([1, 2, 3] as const).map(i => <button key={i} aria-pressed={axis === i} onClick={() => onAxis(i)}>{axes[i - 1]}</button>)}
    </div>
    <p aria-live="polite"><span className="m1">{data.muons[0].printed[axis].replace('-', '−')}</span>
      {b < 0 ? ' − ' : ' + '}<span className="m2">{data.muons[1].printed[axis].replace('-', '')}</span> = {(a + b).toFixed(digits).replace('-', '−')} GeV/c</p>
  </div>;
}
