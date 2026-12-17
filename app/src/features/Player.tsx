const marks = {
  previous: 'M4 5h2.5v14H4z M19 5v14L8 12z',
  play: 'M6 3.5v17L20 12z',
  pause: 'M5.5 4h4.5v16H5.5z M14 4h4.5v16H14z',
  next: 'M17.5 5H20v14h-2.5z M5 5v14l11-7z',
};

export function PlayerIcon({ mark }: { mark: keyof typeof marks }) {
  return <svg className="player-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d={marks[mark]} fill="currentColor"/>
  </svg>;
}

export function Player({ playing, toggle, step, pending, single }: {
  playing: boolean; toggle: () => void;
  step: (direction: -1 | 1) => void; pending: boolean; single: boolean;
}) {
  const action = single ? 'Pause replay' : playing ? 'Pause sequence' : 'Play sequence';
  return <div className="player" role="group" aria-label="Collision playback">
    <button id="previous-collision" aria-label="Previous collision" disabled={pending} onClick={() => step(-1)}>
      <PlayerIcon mark="previous"/>
    </button>
    <button id="collision-toggle" className="player-toggle" aria-label={action} disabled={pending && !playing} onClick={toggle}>
      <PlayerIcon mark={playing || single ? 'pause' : 'play'}/>
    </button>
    <button id="next-collision" aria-label="Next collision" disabled={pending} onClick={() => step(1)}>
      <PlayerIcon mark="next"/>
    </button>
  </div>;
}
