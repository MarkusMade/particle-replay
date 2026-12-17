// Source identities keep the captions attached to the measured pairs, even after browsing.
export const moments = [
  { run: '146807', event: '362028183',
    title: 'Almost side by side',
    reading: 'These muons point almost the same way, closer than any other pair in 10,000. Yet the dashed one carried about 49 times as much energy.' },
  { run: '148058', event: '69914199',
    title: 'Almost back to back',
    reading: 'The widest angle rounds to 180°. The muons went opposite ways with similar momentum, so their momenta almost cancel.' },
  { run: '146807', event: '292790105',
    title: 'The largest pair mass',
    reading: 'The angle is smaller, but the energies changed too. One muon carried about 149 GeV, more than the previous pair combined.' },
  { run: '146436', event: '90862225',
    title: 'A clue in the crowd',
    reading: 'The J/ψ particle can decay into two muons. This is one of 942 pairs near its mass. Only the group reveals the peak.' },
] as const;

export interface MomentOptions {
  step: number; ready: boolean; error: string; retry?: () => void;
  skip: (direction: -1 | 1) => void; end: () => void; discover: () => void;
}

export function SpecialMoments({ step, ready, error, retry, end, discover, skip }: MomentOptions) {
  const last = step === moments.length - 1;
  return <section className="tour-strip moment-notes" aria-label="Special moments">
    <div className="tour-top"><span id="moment-title" tabIndex={-1}>{ready ? `Moment ${step + 1} of ${moments.length}` : 'Special moments'}</span>
      <button onClick={end}>Leave moments</button></div>
    {ready ? <>
      <div aria-live="polite" aria-atomic="true">
        <h2>{moments[step].title}</h2><p>{moments[step].reading}</p>
      </div>
      <div className="moment-actions">
        {step > 0 && <button id="previous-moment" onClick={() => skip(-1)}>Back</button>}
        <button id="next-moment" onClick={last ? discover : () => skip(1)}>{last ? 'Open spectrum' : 'Next moment'}</button>
      </div>
    </> : error ? <p role="alert">{error} {retry && <button onClick={retry}>Retry</button>}</p> :
      <p role="status">Loading the 10,000-event sample…</p>}
  </section>;
}
