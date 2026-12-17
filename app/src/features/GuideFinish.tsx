import { useLayoutEffect, useRef } from 'react';

export function GuideFinish({ back, replay, moments }: {
  back: () => void; replay: () => void; moments: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const card = heading.current?.closest('section');
    if (card && card.offsetHeight <= innerHeight) card.scrollIntoView({ block: 'nearest' });
    else heading.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  return <section className="tour-strip guide-finish" aria-labelledby="guide-stop">
    <div className="tour-top">
      <h2 id="guide-stop" ref={heading} tabIndex={-1}>Guide complete</h2>
      <button onClick={back} aria-label="Back to Tracks">Back</button>
    </div>
    <p>To compare two collisions, return to Replay and choose <strong>Details → Pin &amp; compare</strong>.</p>
    <div className="finish-actions">
      <button onClick={replay}>Back to Replay</button>
      <button onClick={moments}>Special moments</button>
    </div>
  </section>;
}
