import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Collision } from '../data/events';
import { Inspect } from './Inspect';

const titles = {
  summary: 'Event details', settings: 'Replay settings', values: 'Measurements', compare: 'Compare events',
  mass: 'Pair mass', source: 'Source values', calculation: 'Calculation',
};
export type DetailPage = keyof typeof titles;

export interface DetailOptions {
  page: DetailPage | null; show: (page: DetailPage) => void; close: () => void;
  tracks: () => void; about: () => void;
  compare: ReactNode; togglePin: () => void;
}

export function EventDetails({ page, show, close, data, particle, rootPage, tracks, about, togglePin, pinned, playback, camera, compare }: DetailOptions & {
  data: Collision; pinned: boolean; particle: number | null; rootPage: DetailPage; playback: ReactNode; camera: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  const returnTo = useRef<DetailPage | null>(null);
  useLayoutEffect(() => {
    if (page) {
      panel.current?.scrollTo(0, 0);
      const previous = panel.current?.querySelector<HTMLButtonElement>(`[data-page="${returnTo.current}"]`);
      if (previous) previous.focus();
      else heading.current?.focus({ preventScroll: true });
      returnTo.current = null;
    }
  }, [page]);
  const parent = page === 'calculation' ? 'mass' : rootPage;
  const overview = page === 'summary' || page === 'values';
  return <section ref={panel} id="event-details" role="dialog" className="event-details" hidden={!page}
    aria-labelledby="details-title">
    {page && <>
      <header className="detail-heading">{page !== rootPage &&
        <button className="detail-back" aria-label={`Back to ${titles[parent]}`}
          onClick={() => { returnTo.current = page; show(parent); }}>←</button>}
        <h2 ref={heading} id="details-title" tabIndex={-1}>{titles[page]}</h2>
        {page === 'summary' && <button className="settings-button" data-page="settings" aria-label="Replay settings"
          onClick={() => show('settings')}>Settings</button>}
        <button onClick={close}>Close</button></header>
      {overview && <>
        <Inspect page="values" data={data} particle={particle}/>
        <div className="detail-menu">
          <button data-page="mass" onClick={() => show('mass')}>Pair mass</button>
          <button data-page="source" onClick={() => show('source')}>Source values</button>
        </div>
      </>}
      {page === 'summary' && <nav className="further" aria-label="Explore further">
        <button className="pin-action" aria-description={pinned ? undefined : 'See this pair beside the next one.'} onClick={togglePin}>
          {pinned ? 'Clear pin' : 'Pin & compare'}
        </button>
        <button onClick={tracks}>Tracks</button><button onClick={about}>About</button>
      </nav>}
      {page === 'settings' && <div id="view-options">{playback}{camera}</div>}
      {(page === 'mass' || page === 'source' || page === 'calculation') &&
        <Inspect page={page} data={data} particle={particle}/>}
      {page === 'mass' && <button className="calculation-link" data-page="calculation"
        onClick={() => show('calculation')}>Follow the calculation</button>}
      {page === 'compare' && compare}
    </>}
  </section>;
}
