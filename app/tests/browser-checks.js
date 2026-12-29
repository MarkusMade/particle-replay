// Function body for WKWebView.callAsyncJavaScript (supports await).
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const text = () => document.body.innerText;
const button = name => [...document.querySelectorAll('button')].find(b =>
  (b.getAttribute('aria-label') ?? b.textContent) === name && !b.closest('[hidden], details:not([open])') &&
  b.getBoundingClientRect().width && getComputedStyle(b).visibility === 'visible');
const assert = (ok, why) => { if (!ok) throw Error(why); };
const until = async (predicate, label) => {
  const deadline = performance.now() + 5500;
  while (performance.now() < deadline) {
    if (predicate()) return;
    await wait(20);
  }
  throw Error(`Timed out: ${label}, visibility=${document.visibilityState}, frames=${frameCount()}`);
};
const click = async name => {
  const b = button(name);
  assert(b && !b.disabled && !b.closest('[hidden]') && b.getBoundingClientRect().width, `Missing/hidden/disabled: ${name}`);
  b.click();
  if (name === 'Reset camera') {
    if (document.hidden) stepHiddenFrame(performance.now() + 350);
    else await wait(310);
  }
  await wait(30);
};
const tap = async element => {
  const r = element.getBoundingClientRect();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  assert(element.contains(document.elementFromPoint(x, y)), `Tap target obscured: ${element.textContent} at ${x}, ${y}`);
  // WebKit can throttle each polling timer to a second in a hidden window.
  // Resume on the task after the actual click has bubbled and React has handled it.
  const clicked = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(`No native click on ${element.textContent} at ${x}, ${y}`)), 5500);
    document.addEventListener('click', event => {
      clearTimeout(timer);
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => { port1.close(); port2.close(); resolve(event); };
      port2.postMessage(null);
    }, { capture: true, once: true });
    window.webkit.messageHandlers.testTap.postMessage({ x, y });
  });
  assert(clicked.isTrusted && element.contains(clicked.target), `Tap hit ${clicked.target.tagName} instead of ${element.textContent}`);
};
const checkWidth = () => assert(document.documentElement.scrollWidth <= innerWidth, 'Horizontal overflow');
const offline = location.protocol === 'file:';
const clean = () => {
  assert(!testErrors.length, testErrors.join('; '));
  const resources = performance.getEntriesByType('resource').map(e => e.name);
  if (offline) {
    assert(!testRequests.length && resources.every(s => s.startsWith('data:')), 'Offline file requested a resource');
    return;
  }
  assert(['/', '/particle-replay/'].includes(location.pathname), 'Unexpected site path');
  const base = location.origin + location.pathname;
  assert([...resources, ...testRequests].every(s => s.startsWith(base) || s.startsWith('data:')), 'Unexpected request');
};
const invitation = 'Watch a proton collision';
const discover = 'Discover';
await until(() => button(invitation), 'opening invitation');
const invitationMs = Math.round(performance.now());
assert(text().trim() === invitation && document.querySelectorAll('button, a, input, select, summary').length === 1,
  'Opening must contain only one text action');
const openingColor = getComputedStyle(document.documentElement).backgroundColor;
assert(openingColor === 'rgb(0, 0, 0)', `Opening background: ${openingColor}; stylesheets: ${document.styleSheets.length}; ${testErrors.join('; ')}`);
const earlyUI = document.querySelector('.opening-film, .viewer, nav, .tour-launch');
assert(!earlyUI, `Unexpected element before invitation: ${earlyUI?.tagName}.${earlyUI?.className}`);
assert(frameCount() === 0 && !testRequests.length, `Before invitation: ${frameCount()} frames and ${testRequests.length} data requests`);
checkWidth();
if (testScenario === 'invitation') {
  const heading = document.querySelector('.opening-title h1');
  await until(() => Number(getComputedStyle(heading).opacity) >= .99 && heading.getBoundingClientRect().width > 0,
    'invitation readable without interaction');
  clean();
  return 'black viewport, one text action; no playback, guide or navigation';
}
if (testScenario === 'first' || testScenario === 'contact') await tap(button(invitation));
else await click(invitation);
if (testScenario === 'empty' || testScenario === 'retry') {
  const reason = testScenario === 'empty' ? 'No events available' : 'Could not load events';
  await until(() => text().includes(reason) && button('Retry'), reason);
  assert(!/\.json|\.csv|local files|rebuild/i.test(text()), 'Technical setup instructions in the visitor alert');
  await click('Retry');
}
const eased = travel => 1 - (1 - travel) ** 3;
// Fractions of the final projected length at two scrubber positions on the long replay.
const afterHandover = percent => {
  const t = (percent / 100 - .45) / .55;
  return 1 - (1 - t) ** 3 * (1 + 3 * t);
};
let captionShiftPx;
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  await until(() => document.querySelector('.identity'), 'still event after invitation');
  assert(!button('Pause') && document.querySelector('.muon-label'), 'Reduced motion should open on the complete event');
  assert(!document.querySelector('.opening-film') && frameCount() === 0, 'Reduced motion started the film');
} else {
  await until(() => document.querySelector('.opening-film .beam-approach'), 'invitation starts the collision');
  assert(!document.querySelector('.room-reading, .event-details, nav, header, footer, button, a, input, select, summary'),
    'Only the drawing should be available during the film');
  const filmPlot = document.querySelector('.opening-film svg');
  const field = filmPlot.getBoundingClientRect();
  const heads = [...document.querySelectorAll('.beam-approach circle')].map(e => e.getBoundingClientRect());
  assert(heads.length === 2 && heads.every(r => r.width > 0 && r.left >= field.left && r.right <= field.right &&
    r.top >= field.top && r.bottom <= field.bottom), 'Both incoming beams must be in frame');
  if (document.hidden) await until(() => Number.isFinite(window.frameRequestedAt), 'opening frame requested');
  const start = window.frameRequestedAt;
  if (document.hidden) stepHiddenFrame(start);
  if (testScenario === 'contact' || testScenario === 'first') {
    if (document.hidden) {
      const bearing = () => {
        const head = filmPlot.querySelector('.beam-approach circle');
        return Math.atan2(Number(head.getAttribute('cy')), Number(head.getAttribute('cx')));
      };
      const initial = bearing();
      for (const ms of [600, 1000, 1150, 1285]) {
        const prev = filmPlot.querySelector('.beam-approach circle').cx.baseVal.value;
        stepHiddenFrame(start + ms);
        await until(() => filmPlot.querySelector('.beam-approach circle').cx.baseVal.value !== prev, 'beam travels');
        assert(Math.abs(bearing() - initial) < 1e-8, `Opening bearing changed at ${ms} ms: ${initial} → ${bearing()}`);
      }
    }
    if (document.hidden) stepHiddenFrame(start + 1430);
    await until(() => document.querySelector('.opening-film .focus-ring') && !document.querySelector('.beam-approach'), 'opening contact');
    assert(!button('Beginner guide') && !document.querySelector('.muon-label'), 'Readout appeared at contact');
    if (testScenario === 'contact') {
      clean();
      return 'Fixed beam bearing through approach and contact; no exhibit controls';
    }
    if (document.hidden) stepHiddenFrame(start + 3740);
    await until(() => document.querySelector('.opening-film .muon-label'), 'real muon pair before handover');
    assert(!button('Beginner guide'), 'Guide appeared before the pair settled');
  }
  if (testScenario === 'laptop') {
    if (document.hidden) {
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(30);
      assert(!stepHiddenFrame(start + 6000) && filmPlot.closest('.opening-film'), 'A hidden film advanced into the exhibit');
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      await until(() => pendingHiddenFrames() > 0, 'film resumes after a tab switch');
      stepHiddenFrame(window.frameRequestedAt);
    }
  } else if (testScenario === 'method') {
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(30);
    assert(filmPlot.closest('.opening-film') && !button(discover), 'Escape skipped the opening collision');
  }
  let finalFilmY;
  if (document.hidden && ['first', 'first-phone', 'narrow'].includes(testScenario)) {
    const previousY = filmPlot.getScreenCTM().f;
    const plotHeight = getComputedStyle(filmPlot).height;
    stepHiddenFrame(start + 4247); // Last millisecond before the caption, on the film clock.
    await until(() => filmPlot.getScreenCTM().f !== previousY && filmPlot.querySelector('.muon-label'), 'last framed muon pair');
    assert(getComputedStyle(filmPlot).height === plotHeight, 'Framing resized the layout during the opening');
    finalFilmY = filmPlot.getScreenCTM().f; // Screen y of the SVG origin.
  }
  if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 4300);
  await until(() => button('Next collision') && document.querySelector('.muon-label'), 'opening replay completes');
  assert(stepHiddenFrame(performance.now()) === 0 && document.querySelector('.stage > svg') === filmPlot,
    'Opening must settle on the same drawing and stop requesting frames');
  if (finalFilmY !== undefined) {
    captionShiftPx = Math.abs(filmPlot.getScreenCTM().f - finalFilmY);
    assert(captionShiftPx < 1, `Caption moved the collision origin by ${captionShiftPx} px`);
  }
}
await until(() => {
  const style = getComputedStyle(document.querySelector('.room-reading'));
  return style.visibility === 'visible' && Number(style.opacity) >= .99;
}, 'readings and controls visible after the opening');
if (testScenario === 'retry') assert(testLoadingSeen, 'No loading status observed on delayed retry');
assert(text().includes('90830792') && document.querySelector('.opening-angle dd').textContent === '15.3°' &&
  document.querySelector('.particle-readout dd').textContent === '2.732 GeV/c²', 'Wrong first event, angle or calculated pair mass');
assert(document.querySelector('#event-details').hidden && !document.querySelector('header, footer, .appearance') &&
  !text().includes('Pair measurements') && !document.querySelector('.tour-strip'), 'The result should have no chrome or open tools');
const actions = [...document.querySelectorAll('button, a, input, select, summary')].filter(e => e.getBoundingClientRect().width);
assert(actions.length === 7 && button('Previous collision') && button('Next collision') && button('Play sequence') && button('Details') && button(discover) &&
  button('Beginner guide') && button('Special moments'),
  'Unexpected actions in the collision room');
assert(!document.querySelector('.detector-shell path, .metal-facet, .glass-facet'), 'Detector shell competes with the pair by default');
assert(document.activeElement === document.querySelector('main') && scrollY === 0, 'Initial focus or scroll position');
const black = () => getComputedStyle(document.documentElement).backgroundColor === 'rgb(0, 0, 0)';
assert(black() && document.documentElement.scrollHeight <= innerHeight + 1 &&
  [...document.querySelectorAll('.pair-summary dd, .room-actions button, .player button')].every(e => {
    const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight;
  }), 'The black room, units and navigation must fit in the viewport without scrolling');
assert(!testRequests.some(s => s.includes('events-')), 'Eager full-sample fetch');
assert(!testRequests.some(s => s.includes('four-muon.json')), 'Eager track-display fetch');
checkWidth();
if (testScenario === 'empty') {
  assert(testRequests.length === 2, 'Expected one retry after an empty starter');
  clean();
  return 'Empty dataset → Retry → first CMS event 90830792';
}
function checkPlayer(labels) {
  const keys = [...document.querySelectorAll('.player button')];
  assert(keys.length === 3 && keys.every((key, i) => {
    const r = key.getBoundingClientRect();
    return key.getAttribute('aria-label') === labels[i] && !key.closest('[title]') && !key.querySelector('title, [title]') &&
      key.querySelector('svg[aria-hidden=true] path') && !key.innerText.trim() &&
      r.width >= 44 && r.height >= 44 && r.bottom <= innerHeight;
  }), 'Expected three labelled icon targets, at least 44px each: ' + labels);
  const [a, b, c] = keys.map(k => k.getBoundingClientRect());
  const reading = document.querySelector('.room-reading').getBoundingClientRect();
  assert(a.right < b.left && b.right < c.left && a.top === b.top && b.top === c.top &&
    Math.abs(b.left + b.width / 2 - (reading.left + reading.width / 2)) <= 1, 'Player is not centred under the readings');
}
checkPlayer(['Previous collision', 'Play sequence', 'Next collision']);
const box = element => Math.round(element.getBoundingClientRect().top + scrollY);
const sceneTop = box(document.querySelector('.stage > svg'));
const labelledPlot = document.querySelector('.stage > svg');
assert(!labelledPlot.querySelector('title, [title]') && !labelledPlot.closest('[title]') &&
  labelledPlot.getAttribute('aria-label') && document.getElementById(labelledPlot.getAttribute('aria-describedby')),
  'Replay must have an accessible name and description without a native hover title');
function drawnAngle() {
  const [a, b] = [...document.querySelectorAll('.stage .muon line')].map(line => [line.x2.baseVal.value, line.y2.baseVal.value]);
  return (Math.atan2(Math.abs(a[0] * b[1] - a[1] * b[0]), a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI).toFixed(1) + '°';
}
assert(drawnAngle() === '15.3°' && document.querySelector('.angle-note text')?.textContent.trim() === drawnAngle(),
  'Initial pair did not show the actual spatial angle by default');
function checkSource(record) {
  const link = document.querySelector('.section-head .record-link, .event-details .record-link, .scan-inspector .record-link');
  assert(link?.href === `https://opendata.cern.ch/record/${record}` && link.getBoundingClientRect().width > 0,
    `Missing visible CERN record ${record}`);
}
const openDetails = async () => {
  if (document.querySelector('#event-details').hidden) await click('Details');
  if (button('Back to Event details')) await click('Back to Event details');
};
const openTools = async () => {
  await openDetails();
  await click('Replay settings');
};
const startGuide = async () => {
  if (button('Close')) await click('Close');
  await click('Beginner guide');
};
async function switchTabs() {
  for (const hidden of [true, false]) {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await wait(30);
  }
  delete document.hidden;
}
const pinAndCompare = async () => {
  await openDetails();
  await tap(button('Pin & compare'));
  await until(() => document.querySelectorAll('.live-comparison .pair-profile').length === 2, 'pin immediately shows both pairs');
};
async function reachStarterRow(n) {
  for (let i = 1; i < n; i++) {
    const identity = document.querySelector('.identity');
    const before = identity.textContent;
    button('Next collision').click();
    await until(() => identity.textContent !== before, `skip to starter row ${i + 1}`);
  }
}
// Each drag is one fast native move between its press and release (not a synthetic DOM event).
async function checkCrossEdgeDrag(plot, label, cameraValue, copyFrom) {
  const selection = getSelection();
  async function drag(from, to) {
    let up;
    document.addEventListener('pointerup', e => { up = e; }, { capture: true, once: true });
    window.webkit.messageHandlers.testDrag.postMessage({ x: from.x, y: from.y, toX: to.x, toY: to.y });
    await until(() => up?.isTrusted, 'native drag released');
    assert(Math.abs(up.clientX - to.x) < 2 && Math.abs(up.clientY - to.y) < 2, 'Drag missed its destination');
  }
  const title = document.querySelector('.stage .identity, .scan-viewhead .identity').getBoundingClientRect();
  const dest = { x: title.left + 5, y: title.top + title.height / 2 };
  const field = plot.getBoundingClientRect();
  assert(dest.x < field.left || dest.y < field.top || dest.x > field.right || dest.y > field.bottom, 'Drag destination must be outside plot');
  for (const element of [label, plot]) {
    const r = element.getBoundingClientRect();
    const cameraBefore = cameraValue();
    selection.removeAllRanges();
    await drag({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, dest);
    await until(() => cameraValue() !== cameraBefore, 'cross-edge drag orbits the camera');
    assert(!selection.toString(), `Dragging the drawing selected text: “${String(selection).slice(0, 40)}”`);
  }
  const oldY = scrollY;
  copyFrom.scrollIntoView({ block: 'center' });
  const range = document.createRange();
  range.selectNodeContents(copyFrom);
  const r = range.getBoundingClientRect(), y = r.top + r.height / 2;
  await drag({ x: r.left + 1, y }, { x: r.right - 1, y });
  await until(() => selection.toString().length >= 2, 'ordinary page text remains selectable');
  const copied = selection.toString();
  assert(copyFrom.textContent.includes(copied), 'Wrong text selected outside the plot');
  selection.removeAllRanges();
  window.scrollTo(0, oldY);
  return { crossEdgeOrbits: 2, selectedByOrbit: 0, selectedOutside: copied };
}
// Sample the rendered heads, warm light and muon lines on the short film's clock.
async function checkShortImpact(start) {
  const plot = document.querySelector('.stage > svg');
  const heads = () => [...plot.querySelectorAll('.beam-approach circle')];
  const gap = () => {
    const [a, b] = heads();
    return Math.hypot(a.cx.baseVal.value - b.cx.baseVal.value, a.cy.baseVal.value - b.cy.baseVal.value);
  };
  const bearing = () => Math.atan2(Number(heads()[0].getAttribute('cy')), Number(heads()[0].getAttribute('cx')));
  const visibleMuons = () => plot.querySelector('.muon:not([visibility="hidden"])');
  const flash = () => +plot.querySelector('circle[fill="url(#contact-light)"]').getAttribute('opacity');
  const initialBearing = bearing();
  const gaps = [];
  for (const ms of [280, 480, 528, 560, 600]) {
    const previous = plot.querySelector('.beam-approach path').getAttribute('d');
    stepHiddenFrame(start + ms);
    await until(() => plot.querySelector('.beam-approach path')?.getAttribute('d') !== previous, 'beam heads move or trails contract');
    assert(heads().length === 2 && !flash() && !plot.querySelector('.impact-core, .focus-ring') && !visibleMuons(), `Early flash or muon at ${ms} ms`);
    const separation = gap();
    if (ms < 540) {
      assert(separation > 0 && (!gaps.length || separation < gaps.at(-1)) && Math.abs(bearing() - initialBearing) < 1e-8,
        `Unexpected approach at ${ms} ms: separation ${separation}, bearing ${bearing()} (initial ${initialBearing})`);
    } else assert(heads().every(h => h.cx.baseVal.value === 0 && h.cy.baseVal.value === 0), `Contact not at the origin at ${ms} ms`);
    gaps.push(Number(separation.toFixed(2)));
  }
  stepHiddenFrame(start + 680);
  await until(() => plot.querySelector('.impact-core') && plot.querySelector('.focus-ring') && !heads().length, 'flash after contact');
  assert(flash() > 0 && !visibleMuons(), 'Flash needs its own beat before the directions');
  stepHiddenFrame(start + 900);
  await until(() => visibleMuons(), 'muons open after the flash');
  return gaps;
}
if (testScenario === 'moments' || testScenario === 'moments-still') {
  const still = testScenario === 'moments-still';
  const ids = ['362028183', '69914199', '292790105', '90862225'];
  const reading = () => document.querySelector('.moment-notes[aria-label="Special moments"]');
  const current = () => document.querySelector('.identity').textContent;
  function checkMoment(i) {
    const r = reading().getBoundingClientRect();
    assert(current().includes(ids[i]) && reading().innerText.includes(`${i + 1} of 4`) &&
      reading().innerText.includes(['49 times', 'almost cancel', '149 GeV', '942 pairs'][i]) &&
      document.querySelector('.opening-angle dd').textContent === drawnAngle() &&
      document.querySelector('.particle-readout dd').textContent.includes('GeV/c²'), 'Wrong moment, measurement or reason');
    assert(!document.querySelector('.player') && !button('Play moments') && !pendingHiddenFrames() &&
      !!button('Back') === (i > 0) && button(i === 3 ? 'Open spectrum' : 'Next moment'), 'Unexpected moment controls');
    assert(r.bottom <= innerHeight && r.top >= 0 && !scrollY, `Moment card outside viewport: ${JSON.stringify(r)}`);
    checkWidth();
  }
  await pinAndCompare();
  await tap(button('Special moments'));
  if (still) {
    await until(() => reading().querySelector('[role=status]'), 'delayed full sample');
    await tap(button('Leave moments'));
    assert(!reading() && current().includes('90862225') && document.activeElement === button('Special moments'),
      'Cancelling the pending load must keep the original pair and focus');
    await tap(button('Special moments'));
  }
  await until(() => reading().querySelector('[role=alert]') && button('Retry'), 'failed moment request');
  assert(current().includes('90862225') && !button('Next moment'), 'Failed load labelled an unrelated pair');
  await click('Retry');
  await until(() => current().includes(ids[0]) && button('Next moment'), 'first featured pair after retry');
  checkMoment(0);
  const firstMass = document.querySelector('.particle-readout dd').innerText;
  assert(document.activeElement === button('Next moment'), 'Retry must focus Next moment');
  document.querySelector('.guide-visual svg').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  delete document.hidden;
  await wait(50);
  assert(current().includes(ids[0]) && document.querySelector('.particle-readout dd').innerText === firstMass &&
    document.activeElement === button('Next moment') && !pendingHiddenFrames() && document.querySelector('.muon-label'),
    'Returning must keep the same complete pair and keyboard focus without resuming');
  for (let i = 1; i < ids.length; i++) {
    if (i === 1) {
      window.webkit.messageHandlers.testReturn.postMessage({});
      await until(() => current().includes(ids[i]), 'advance via Return');
    } else await tap(button('Next moment'));
    checkMoment(i);
    assert(document.activeElement === button(i === 3 ? 'Open spectrum' : 'Next moment'), 'Lost moment focus');
  }
  await tap(button('Back'));
  checkMoment(2);
  if (!still) {
    await tap(button('Next moment'));
    await tap(button('Open spectrum'));
    await until(() => document.querySelector('.peak-note')?.textContent.includes('942 pairs'), 'featured cluster');
    const note = document.querySelector('.peak-note').innerText;
    assert(note.includes('below and above hold 342 and 200') &&
      note.includes('which pairs') && document.querySelector('#matching-events').hidden, 'Peak context or collapsed list missing');
    assert(document.querySelector('.bin-detail').getBoundingClientRect().bottom <= innerHeight && !scrollY,
      'The selected window and the peak explanation should fit together');
    await click('Back to collision');
  } else {
    await click('Back');
    checkMoment(1);
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await until(() => document.activeElement === button('Special moments'), 'leave moments focus');
  }
  assert(current().includes(ids[still ? 1 : 3]) && document.querySelector('.live-comparison')?.innerText.includes('90830792'),
    'Moment exit lost the current or pinned pair');
  const requests = testRequests.length;
  await click('Special moments');
  checkMoment(0);
  await click('Next moment');
  await click('Back');
  assert(current().includes(ids[0]) && testRequests.length === requests, 'Back or cached restart failed');
  clean();
  return JSON.stringify({ ids, reduced: still, retry: true, navigation: 'manual with Back, no player', interruption: 'same pair and focus' });
}
if (testScenario === 'first-play') {
  const player = button('Play sequence');
  const initial = player.getBoundingClientRect();
  const panel = document.querySelector('.room-reading');
  const height = panel.offsetHeight;
  await tap(player);
  await until(() => window.releaseManifest && button('Pause sequence'), 'first Play waiting for local data');
  const status = panel.querySelector('[role=status]');
  assert(status?.textContent.includes('Loading') && status.getBoundingClientRect().height <= 1 &&
    panel.offsetHeight === height && player.getBoundingClientRect().top === initial.top,
    `First Play flashed a loading line or moved controls: ${status?.textContent}, panel ${height} → ${panel.offsetHeight}`);
  window.releaseManifest();
  await until(() => document.querySelector('.sequence-indicator') && !panel.querySelector('[role=status]'), 'first playback');
  const requests = testRequests.length;
  await tap(button('Pause sequence'));
  await openTools();
  await click('Schematic layers');
  await click('Close');
  const mesh = document.querySelector('.detector-shell');
  assert(mesh.querySelector('.shell-wire'), 'Missing optional detector');
  let meshWrites = 0;
  const observer = new MutationObserver(records => meshWrites += records.length);
  observer.observe(mesh, { attributes: true, childList: true, subtree: true });
  await tap(button('Play sequence'));
  assert(document.querySelector('.sequence-indicator') && !panel.querySelector('[role=status]') &&
    testRequests.length === requests, 'Second Play did not reuse the loaded events');
  if (document.hidden) {
    await until(() => pendingHiddenFrames(), 'sequence clock');
    const start = window.frameRequestedAt;
    const scene = document.querySelector('.collision-scene');
    const brightness = () => +scene.getAttribute('opacity');
    stepHiddenFrame(start);
    stepHiddenFrame(start + 48);
    await until(() => brightness() > 0 && brightness() < 1, 'beams fade in');
    stepHiddenFrame(start + 700);
    await until(() => document.querySelector('.focus-ring'), 'camera turn under the flash');
    stepHiddenFrame(start + 1201);
    await until(() => document.querySelector('.muon-label') && brightness() === 1, 'complete first pair');
    assert(meshWrites === 0, `Hidden detector changed ${meshWrites} times during the camera turn`);
    observer.disconnect();
    assert(!pendingHiddenFrames(), 'Animation clock kept ticking through the still hold');
    await until(() => pendingHiddenFrames() === 1, 'wake for fade');
    stepHiddenFrame(start + 2460);
    await until(() => brightness() > 0 && brightness() < 1, 'fade before automatic advance');
    assert(text().includes('90830792') && drawnAngle() === '15.3°', 'Fade mixed two events');
    stepHiddenFrame(start + 2560);
    await until(() => text().includes('90862225') && pendingHiddenFrames(), 'second pair');
    stepHiddenFrame(start + 2580);
    stepHiddenFrame(start + 3800);
    await until(() => drawnAngle() === '14.3°' && !pendingHiddenFrames(), 'second hold');
  }
  observer.disconnect();
  await tap(button('Pause sequence'));
  if (document.hidden) {
    await wait(1250);
    assert(!pendingHiddenFrames() && text().includes('90862225'), 'Pause left a scheduled advance');
  }
  await click('Play sequence');
  const drawing = document.querySelector('.stage > svg');
  drawing.focus();
  drawing.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  await until(() => text().includes('Sequence paused') && button('Play sequence') && !pendingHiddenFrames(),
    'Space on the drawing should pause the sequence like the player button');
  clean();
  return 'First Play: no visible loading line or layout shift; second Play reused the sample';
}
if (testScenario === 'sequence' || testScenario === 'sequence-phone') {
  await openDetails();
  await click('Tracks');
  await until(() => document.querySelector('.event-scan'), 'track view in dark appearance');
  await click('About');
  assert(black() && !document.querySelector('.mast, .appearance'), 'Navigation left the black room');
  await click('Back to collision');
  await reachStarterRow(31);
  const pinned = document.querySelector('.identity').textContent.split('Event ')[1];
  await pinAndCompare();
  assert(text().includes('91348868'), 'Expected last starter event');
  await tap(button('Play sequence'));
  await until(() => document.querySelector('.sequence-status[role=alert]') && button('Retry'), 'failed sequence chunk');
  assert(!document.querySelector('.sequence-indicator'), 'Failed load displayed a playing indicator');
  assert(text().includes('91348868') && !button('Pause'), 'Failed load started or discarded current event');
  if (testScenario === 'sequence') {
    await click('Retry');
  } else {
    await click(discover);
    await until(() => document.querySelector('.events button'), 'Discover can load after sequence failure');
    await click('Back to collision');
    await tap(button('Play sequence'));
  }
  // Retry clears the alert before the new data arrive. The pending button still says Pause.
  await until(() => !document.querySelector('.sequence-status, .room-reading [role=status]') && button('Pause sequence'),
    'complete sequence loaded');
  assert(document.querySelector('.sequence-indicator')?.innerText === 'Playing sequence', 'Active playback is not labelled');
  checkPlayer(['Previous collision', 'Pause sequence', 'Next collision']);
  async function nextFrame(id, time) {
    if (document.hidden && testScenario === 'sequence') stepHiddenFrame(time);
    await until(() => document.querySelector('.identity').textContent.includes(id), `source event ${id}`);
  }
  const start = window.frameRequestedAt;
  let approachGaps;
  if (document.hidden && testScenario === 'sequence') {
    stepHiddenFrame(start);
    approachGaps = await checkShortImpact(start);
  }
  await nextFrame('91438924', start + 2600);
  if (document.hidden && testScenario === 'sequence') {
    stepHiddenFrame(start + 2600);
    await checkShortImpact(start + 2600);
    stepHiddenFrame(start + 3900);
    await until(() => document.querySelector('.angle-note text')?.textContent.trim() === drawnAngle(), 'automatic row shows true angle');
    document.querySelector('.stage > svg').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await until(() => document.querySelector('.angle-reference'), 'orbit during sequence');
    await until(() => pendingHiddenFrames() === 1, 'wake after inspecting the pair');
  }
  await nextFrame('91304253', start + 5200);
  assert(document.querySelector('.live-comparison')?.innerText.includes('91304253') &&
    document.querySelector('.live-comparison')?.innerText.includes(pinned), 'Comparison did not follow sequence');
  await tap(button('Previous collision'));
  assert(button('Pause sequence') && text().includes('91438924'), 'Previous must keep playing');
  await tap(button('Next collision'));
  assert(button('Pause sequence') && text().includes('91304253'), 'Next must keep playing');
  await tap(button('Pause sequence'));
  assert(!document.querySelector('.sequence-indicator') && text().includes('Sequence paused'), 'Unclear playback state after stop');
  assert(document.querySelector('.angle-note text')?.textContent.trim() === drawnAngle(), 'Following row must face its own pair');
  assert(button('Play sequence') && stepHiddenFrame(performance.now()) === 0, 'Sequence did not stop');
  const playerTop = button('Play sequence').getBoundingClientRect().top;
  await tap(button('Play sequence'));
  await until(() => document.querySelector('.sequence-indicator'), 'restart before tab switch');
  await switchTabs();
  assert(document.querySelector('.identity').innerText === 'Sequence paused · Event 91304253' &&
    document.querySelector('.muon-label') && !pendingHiddenFrames() &&
    button('Play sequence').getBoundingClientRect().top === playerTop, 'Tab switch lost the pair or moved the player');
  await click('Clear pin');
  if (testScenario === 'sequence') {
    // On the complete split, Previous on the first row reaches the last real row.
    const fetches = testRequests.length;
    await click(discover);
    await until(() => document.querySelector('.events button'), 'loaded spectrum');
    await click('Browse events');
    document.querySelector('.events button').click();
    await until(() => text().includes('90830792'), 'first row');
    await click('Previous collision');
    assert(text().includes('146364433'), 'Expected last data row');
    await tap(button('Play sequence'));
    const rollover = window.frameRequestedAt;
    if (document.hidden) stepHiddenFrame(rollover);
    await nextFrame('90830792', rollover + 2600);
    await click('Pause sequence');
    await openTools();
    assert(document.querySelector('.angle-note') && !document.querySelector('.angle-reference'), 'Sequence did not adopt the new pair plane');
    scrub(85);
    await until(() => {
      const arc = document.querySelector('.angle-note path');
      return arc && +arc.getAttribute('stroke-dashoffset') > 0 && +arc.getAttribute('stroke-dashoffset') < 1;
    }, 'angle traced during final reveal');
    scrub(100);
    await until(() => document.querySelector('.angle-note text')?.textContent.trim() === '15.3°', 'complete face-on angle');
    assert(button('Play') && !button('Pause') && testRequests.length === fetches, 'Rollover fetched data or pause left playback active');
    await click('Close');
    assert(button('Play sequence'), 'Rollover left sequence active');
    await click('Play sequence');
    await click(discover);
    await click('About');
    await click('Back to collision');
    await openTools();
    assert(!document.querySelector('.sequence-indicator') && stepHiddenFrame(performance.now()) === 0, 'Sequence resumed after navigation');
    await click('Restart');
    if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 1400);
    await until(() => document.querySelector('.focus-ring') && document.querySelector('.impact-core') && !document.querySelector('.beam-approach'), 'origin emphasis at handover');
    assert(document.querySelector('.scrubber input').getAttribute('aria-valuetext').startsWith('Collision,') &&
      !document.querySelector('.muon-label'), 'Contact should be a distinct illustrated beat');
    await click('Pause');
  } else {
    await openTools();
    assert(!button('Play') && text().includes('Reduced motion'), 'Still sequence animated');
    await startGuide();
    assert(text().includes('electron') && document.querySelector('#event-details').hidden, 'First guide stop is not in the scene');
    await click('Highlight muon 1');
    assert(document.querySelector('.m1 .pick-ring') && !button('Replay') && text().includes('solid line'), 'Still guide did not identify muon 1');
    await click('Highlight muon 2');
    assert(document.querySelector('.m2 .pick-ring') && text().includes('dashed line'), 'Still guide did not identify muon 2');
    await click('Next');
    assert(text().includes('145.3°'), 'Missing wide opening');
    await click('Next');
    await click('Measurements');
    assert(text().includes('167.782') && text().includes('3.14872') && text().includes('98.2%'), 'Missing measured energies or share');
    await click('Close');
    await click('Next');
    await click('x');
    assert(text().includes('38.582261 GeV/c'), 'Missing static momentum example');
    await click('Next');
    await click('Next');
    await tap(document.querySelectorAll('.prediction button')[1]);
    assert(text().includes('11.290 GeV/c²'), 'Missing still comparison');
    await click('Discover');
    await until(() => button('Tracks'), 'guided spectrum');
    await click('Tracks');
    await until(() => button('Show hits'), 'still guide alternative');
    await tap(button('Show hits'));
    assert(document.querySelector('.scan-hits')?.getAttribute('d').split('M').length === 2104 &&
      !document.querySelector('.scan-tracks g, .scan-muons[data-entrance]') &&
      !button('Play layer scan') && text().includes('Gold dots'), 'Static tracker did not show the actual measured positions');
    await tap(button('Show energy'));
    assert(document.querySelector('.scan-cells').getAttribute('opacity') === '1' && text().includes('Blue cells'), 'Still cells missing');
    await tap(button('Muon paths'));
    assert(!document.querySelector('.scan-tracks, .scan-cells') && document.querySelectorAll('.fit-label').length === 4, 'Still view not restored');
    await click('Finish');
    assert(button('Back to Replay') && !frameCount(), 'Still tour played motion or lost the return action');
    await click('Special moments');
    await until(() => document.activeElement === button('Next moment'), 'Direct handoff to moments');
    assert(text().includes('362028183') && !frameCount(), 'First moment did not open on the still event');
  }
  checkWidth(); clean();
  return JSON.stringify({ rows: '32 → 33 → 34', rolloverTested: testScenario === 'sequence', approachGaps, reducedMotion: testScenario === 'sequence-phone' });
}
if (['track-display', 'tracks-phone', 'tracks-retry'].includes(testScenario)) {
  await openDetails();
  if (testScenario === 'track-display' && document.hidden)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  await click('Tracks');
  if (testScenario === 'tracks-retry') {
    await until(() => text().includes('Could not load track display'), 'track-display 503');
    assert(!text().includes('four-muon.json'), 'Track failure exposed the internal file path');
    await click('Retry');
  }
  await until(() => document.querySelector('.event-scan'), 'real event geometry');
  const layersPanel = document.querySelector('.scan-inspector');
  assert(!layersPanel.open && black() && !document.querySelector('.scan-tracks, .scan-cells') &&
    document.querySelectorAll('.muon-fit').length === 4 && !button('XY'), 'Tracks should open on just four fitted paths');
  if (testScenario === 'track-display') {
    const fit = document.querySelector('.muon-fit');
    const trace = fit.getAnimations().find(a => a.animationName === 'trace-fit');
    assert(trace, 'Missing track entrance animation');
    trace.pause(); trace.currentTime = 320;
    const offset = parseFloat(getComputedStyle(fit).strokeDashoffset);
    assert(offset > 0 && offset < 1, 'Expected a partly drawn fitted path');
    for (const anim of document.getAnimations()) anim.finish();
    delete document.visibilityState;
  } else if (testScenario === 'tracks-phone') {
    assert(!document.querySelector('.scan-muons[data-entrance]'), 'Unexpected track trace in reduced motion');
  }
  assert(text().includes('fitted to detector signals') && text().includes('2011 · a separate CMS collision'),
    'Track origin and path meaning must be readable before opening the inspector');
  layersPanel.querySelector('summary').click();
  checkSource(300);
  const plot = document.querySelector('.event-scan');
  const tracks = () => plot.querySelectorAll('.scan-tracks g path');
  const muons = () => plot.querySelectorAll('.muon-fit');
  const layers = [...document.querySelectorAll('.scan-keys button')];
  for (const layer of layers.slice(0, 2)) { layer.click(); await wait(25); }
  assert(text().includes('666626491') && text().includes('178424') && !text().includes('90830792'), 'Mixed event identities');
  assert(tracks().length === 163 && muons().length === 4 && text().includes('2,103') && text().includes('2,398') && text().includes('546'), 'Incomplete evidence');
  assert(plot.querySelectorAll('.scan-cells path').length === 4 && !text().includes('25.0167 GeV/c'), 'Wrong cell bins or unrelated measurements');
  async function inspectTool(value) {
    const select = document.querySelector('.track-tool-select select');
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(25);
  }
  await click('≥3 GeV');
  assert(text().includes('48 of 2,398') && [...plot.querySelectorAll('.scan-cells path')].filter(p => p.getAttribute('fill') !== 'none').length === 1, 'High-energy selection mismatch');
  await click('≥1 GeV');
  assert(text().includes('288 of 2,398'), '1 GeV selection mismatch');
  await click('≥0.5 GeV');
  await click('Hits only');
  assert(!tracks().length && plot.querySelector('.scan-hits')?.getAttribute('d').split('M').length === 2104, 'Hit-only view lost source positions');
  await click('Hits only');
  for (const [i, selector] of ['.scan-tracks', '.scan-cells', '.scan-muons'].entries()) {
    layers[i].click();
    await until(() => !plot.querySelector(selector), `hide ${selector}`);
    layers[i].click();
    await until(() => plot.querySelector(selector), `restore ${selector}`);
  }
  const homeLine = tracks()[0].getAttribute('d');
  let dragCheck;
  if (testScenario === 'track-display') {
    dragCheck = await checkCrossEdgeDrag(plot, plot.querySelector('.scan-scale text'),
      () => tracks()[0].getAttribute('d'), document.querySelector('.scan-viewhead .identity'));
    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await until(() => tracks()[0].getAttribute('d') === homeLine, 'restore track camera after drag');
  }
  plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await until(() => tracks()[0].getAttribute('d') !== homeLine, 'orbit measured geometry');
   await inspectTool('view');
   await click('XY');
  const xyLine = tracks()[0].getAttribute('d');
  assert(xyLine.startsWith('M-1.83,0.46L'), 'XY first hit does not match published metres');
  plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
  await until(() => tracks()[0].getAttribute('d') === homeLine, 'reset projection');
  await inspectTool('muons');
  assert(text().includes('25.0167 GeV/c'), 'Missing measured transverse momentum');
  const fits = document.querySelectorAll('.scan-muon-list button');
  fits[1].click();
  await until(() => fits[1].getAttribute('aria-pressed') === 'true' && plot.querySelectorAll('.fit-label').length === 4, 'frame selected global muon');
  assert(muons()[1].parentNode.getAttribute('opacity') === '1' && muons()[2].parentNode.getAttribute('opacity') === '0.15', 'Muon spotlight mismatch');
  fits[1].click();
  if (testScenario === 'track-display') {
    // Deselecting restores the longer introductory caption. Read screen coordinates
    // only after WebKit has laid out that state, as a second real click would.
    await until(() => fits[1].getAttribute('aria-pressed') === 'false', 'deselected track layout');
    const line = muons()[2];
    const target = line.getPointAtLength(.8 * line.getTotalLength()).matrixTransform(line.getScreenCTM());
    assert(document.elementFromPoint(target.x, target.y)?.closest('[data-fit]')?.getAttribute('data-fit') === '2',
      'Third reconstructed path must receive the native tap');
    window.webkit.messageHandlers.testTap.postMessage({ x: target.x, y: target.y });
    await until(() => fits[2].getAttribute('aria-pressed') === 'true', 'native tap on a reconstructed muon');
    fits[2].click();
  }
  await inspectTool('view');
  await click('Inner detector');
  const orbitCommitMs = [];
  if (testScenario === 'track-display') {
    for (let i = 0; i < 10; i++) {
      const line = tracks()[0];
      const updated = new Promise(resolve => {
        const observer = new MutationObserver(() => { observer.disconnect(); resolve(); });
        observer.observe(line, { attributes: true, attributeFilter: ['d'] });
      });
      const started = performance.now();
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await updated;
      orbitCommitMs.push(Math.round(performance.now() - started));
    }
    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await until(() => tracks()[0].getAttribute('d') === homeLine, 'restore benchmark pose');
  }
  let geometryWrites = 0;
  let closeUpMagnification;
  if (testScenario === 'tracks-phone') {
    assert(!button('Play layer scan') && text().includes('Reduced motion'), 'Unexpected layer animation under reduced motion');
  } else {
    const observer = new MutationObserver(records => geometryWrites += records.length);
    observer.observe(plot, { attributes: true, attributeFilter: ['d'], subtree: true });
    await click('Play layer scan');
    const fullScale = plot.querySelector('.scan-framing').transform.baseVal.getItem(0).matrix.a;
    if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 12000);
    await until(() => button('Show hits'), 'first chapter stops on the fitted paths');
    assert(text().includes('1 · Muon paths') && !pendingHiddenFrames() && !plot.querySelector('.scan-tracks, .scan-cells'),
      'Scan advanced without a reader action');
    await click('Show hits');
    if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 1000);
    await until(() => text().includes('2 · Tracker hits') && plot.querySelector('.scan-hits')?.getAttribute('opacity') > 0, 'reveal associated tracker hits');
    assert(getComputedStyle(tracks()[0]).vectorEffect === 'none', 'Normalized dash lengths must follow the projected path');
    assert(plot.querySelector('.scan-framing').transform.baseVal.getItem(0).matrix.a > fullScale &&
      document.querySelector('.track-reading').textContent.startsWith('Gold dots'), 'Tracker did not move into a labelled close-up');
    assert(tracks()[0].parentNode.getAttribute('stroke-dashoffset') !== '1' && muons()[0].parentNode.getAttribute('opacity') === '1' &&
      !plot.querySelector('.scan-cells'), 'Muon → tracker → calorimeter scan order');
    await click('Pause layer scan');
    assert(button('Resume layer scan') && stepHiddenFrame(performance.now()) === 0, 'Scan did not pause');
    await click('Resume layer scan');
    if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 7300);
    await until(() => button('Show energy') && !pendingHiddenFrames(), 'hold completed tracker view');
    assert(!plot.querySelector('.scan-cells'), 'Cell layer appeared early');
    await click('Show energy');
    if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 7300);
    await until(() => button('Play again') && muons()[0].parentNode.getAttribute('opacity') === '1', 'complete scan');
    const framingScale = () => plot.querySelector('.scan-framing').transform.baseVal.getItem(0).matrix.a;
    closeUpMagnification = Number((framingScale() / fullScale).toFixed(2));
    assert(closeUpMagnification > 1 && text().includes('Blue cells') && !button('Show full paths'), 'Scan should end on the cell detail without a framing shortcut');
    await click('Full paths');
    assert(Math.abs(framingScale() - fullScale) < 1e-6 && plot.querySelectorAll('.fit-label').length === 4,
      'Full path framing or labels not restored');
    observer.disconnect();
    assert(!geometryWrites && stepHiddenFrame(performance.now()) === 0, 'Idle scan or geometry still updating');
  }
  const expectedRequests = offline ? 0 : testScenario === 'tracks-retry' ? 3 : 2;
  const measuredTracks = tracks().length;
  assert(testRequests.length === expectedRequests, 'Unexpected data download in track display');
  await click('Back to collision');
  assert(text().includes('90830792') && !document.querySelector('.event-scan'), 'Replay did not restore dimuon');
  await openDetails();
  await click('Tracks');
  await until(() => document.querySelector('.event-scan'), 'reopen exhibit');
  const pathsBox = document.querySelector('.scan-muons').getBoundingClientRect();
  const plotBox = document.querySelector('.event-scan').getBoundingClientRect();
  const notesBox = document.querySelector('.track-notes').getBoundingClientRect();
  assert(innerWidth > 736 ? plotBox.right <= notesBox.left && plotBox.width > innerWidth * .5 :
    plotBox.bottom <= notesBox.top + 1, 'Tracks does not use a wide stage on desktop and a stack on phones');
  assert(!document.querySelector('.event-scan title') && plot.getAttribute('aria-label'), 'Track plot has a native title or no accessible name');
  assert(pathsBox.height > .75 * Math.min(plotBox.height, plotBox.width * 276 / 360) &&
    document.querySelector('.track-reading').textContent.includes('particle detector at CERN'), 'Small or unexplained initial tracks');
  window.scrollTo(0, 0); checkWidth(); clean();
  return JSON.stringify({ event: '178424:666626491', initialFits: 4, optionalTracks: measuredTracks, hits: 2103,
    cellsAboveThreshold: 546, muons: muons().length, geometryWrites, orbitCommitMs, dragCheck, requestsToFirstScan: expectedRequests,
    fitWidthPx: Math.round(pathsBox.width), fitHeightPx: Math.round(pathsBox.height), layout: innerWidth > 736 ? 'side by side' : 'stacked',
    closeUpMagnification, width: innerWidth });
}
function scrub(percent) {
  const input = document.querySelector('.scrubber input');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(percent));
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
if (testScenario === 'angles' || testScenario === 'angles-phone') {
  const expected = ['14.3°', '54.4°', '34.8°', '82.5°'];
  if (testScenario === 'angles-phone') expected.pop();
  let approachGaps;
  for (const angle of expected) {
    await tap(button('Next collision'));
    await until(() => document.querySelector('.stage .beam-approach'), 'next film');
    let start;
    if (document.hidden) {
      await until(() => pendingHiddenFrames() > 0, 'next requested frame');
      start = window.frameRequestedAt;
      stepHiddenFrame(start);
      if (angle === expected[0]) approachGaps = await checkShortImpact(start);
      stepHiddenFrame(start + 1040);
    }
    await until(() => document.querySelector('.angle-note text')?.textContent.trim() === angle, 'angle on revealing directions');
    assert(drawnAngle() === angle, 'Projected angle differs during the reveal');
    if (document.hidden) stepHiddenFrame(start + 1201);
    await until(() => document.querySelector('.muon-label'), 'settled pair');
    assert(drawnAngle() === angle && document.querySelector('.opening-angle dd').textContent === angle, 'Wrong resting angle');
  }
  checkWidth(); clean();
  return JSON.stringify({ angles: expected, approachGaps });
}
if (testScenario === 'large-text' || testScenario === 'large-text-still') {
  // Change inherited text size, not page scale. Long detail tables may scroll.
  const scale = innerWidth <= 390 ? 125 : 200;
  document.documentElement.style.fontSize = scale + '%';
  const panel = document.querySelector('#event-details');
  const checked = [];
  function inView(element, name) {
    const r = element.getBoundingClientRect();
    assert(r.height && r.top >= 0 && r.bottom <= innerHeight,
      `${name} outside the viewport: ${r.top}–${r.bottom} of ${innerHeight}`);
  }
  function checkReading(name) {
    checkWidth();
    const region = panel.hidden ? document.querySelector('.guide-stage, .room-reading') : panel;
    assert(region.scrollWidth <= region.clientWidth, `Clipped ${name}: ${region.scrollWidth} > ${region.clientWidth}`);
    for (const el of region.querySelectorAll('button:not(.bar),h2,dd,td,th')) {
      assert(el.scrollWidth <= el.clientWidth + 1, `Text overflow in ${name}: ${el.textContent}`);
    }
    // The card should fit alongside the readings even after an answer reflows.
    for (const el of region.querySelectorAll('.tour-strip, .guide-visual .room-reading, .guide-visual > svg, .pair-profiles, .spectrum-plot')) {
      inView(el, `${name}: ${el.className}`);
    }
    for (const el of region.querySelectorAll('.tour-strip button')) {
      if (!el.getBoundingClientRect().width || getComputedStyle(el).visibility !== 'visible') continue;
      inView(el, `${name}: ${el.textContent}`);
      assert(el.getBoundingClientRect().height >= 44, `Small action in ${name}: ${el.textContent}`);
    }
    checked.push(name);
  }
  checkReading('Replay');
  await openDetails();
  checkReading('Details with both energies');
  const heading = panel.querySelector('h2');
  assert(heading.clientHeight < 2 * parseFloat(getComputedStyle(heading).lineHeight), 'Details heading split in two');
  assert(panel.scrollHeight <= panel.clientHeight, 'First detail card requires scrolling');
  await click('Pair mass');
  checkReading('Pair mass');
  await click('Follow the calculation');
  checkReading('Calculation');
  await click('Back to Pair mass');
  await click('Back to Event details');
  await click('Source values');
  checkReading('Source values');
  panel.querySelector('a').focus();
  await until(() => {
    const link = panel.querySelector('a').getBoundingClientRect();
    return link.top >= panel.querySelector('header').getBoundingClientRect().bottom && link.bottom <= panel.getBoundingClientRect().bottom;
  }, 'source link visible after the browser scrolls it into focus');
  assert([...panel.querySelectorAll('td')].every(cell => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    return range.getClientRects().length === 1;
  }), 'Source number split across lines');
  await tap(button('Close'));
  await tap(button('Beginner guide'));
  checkReading('Guide: replay');
  await tap(button('Directions · 1 of 8'));
  checkReading('Guide: topics');
  await tap(button('Directions · 1 of 8'));
  for (const step of ['viewpoint', 'energy', 'momentum', 'mass', 'prediction']) {
    await tap(button('Next'));
    checkReading('Guide: ' + step);
    await tap(document.querySelector('.tour-question'));
    checkReading(`Guide: ${step} answer`);
    await tap(button('Back to lesson'));
    if (step === 'momentum') {
      await tap(button('y'));
      checkReading('Guide: y axis');
    }
    if (step === 'prediction') {
      const options = document.querySelectorAll('.prediction button');
      await tap(options[0]);
      await until(() => button('Try again'), 'prediction with enlarged text');
      checkReading('Guide: result');
      await tap(options[1]);
      checkReading('Guide: second choice');
    }
  }
  button('Discover').focus();
  window.webkit.messageHandlers.testReturn.postMessage({});
  await until(() => button('Find our pair'), 'enlarged spectrum guide');
  assert(document.activeElement === button('Tracks'), 'Lost forward focus on the enlarged spectrum');
  checkReading('Guide: spectrum');
  await tap(button('Find our pair'));
  checkReading('Guide: selected range');
  await tap(button('Tracks'));
  await until(() => button('Finish'), 'enlarged track guide');
  checkReading('Guide: tracks');
  await tap(button('Finish'));
  checkReading('Guide: completion');
  inView(button('Special moments'), 'Guide handoff');
  await tap(button('Back to Replay'));
  inView(button('Beginner guide'), 'Guide exit');
  await tap(button('Special moments'));
  await until(() => button('Next moment'), 'loaded moment with enlarged text');
  for (let n = 1; n <= 4; n++) {
    if (n > 1) await tap(button('Next moment'));
    checkReading('Moment ' + n);
    assert(document.activeElement === button(n === 4 ? 'Open spectrum' : 'Next moment'), `Lost focus on moment ${n}`);
  }
  if (testScenario === 'large-text-still') assert(!frameCount(), 'Large-text walkthrough animated with reduced motion');
  clean();
  return JSON.stringify({ textPercent: scale, checked });
}
if (testScenario === 'card' || testScenario === 'spectrum') {
  // Sample the visible-tab CSS treatment even when the runner has no physical display.
  if (document.hidden) Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  if (testScenario === 'card') {
    await tap(button('Details'));
    const panel = document.querySelector('#event-details');
    assert(!panel.getAnimations().length, 'Detail card should stay still');
    assert(!panel.hidden && panel.getBoundingClientRect().bottom <= innerHeight && scrollY === 0 &&
      panel.scrollHeight <= panel.clientHeight && !panel.querySelector('table,a,.scrubber') && !button('Measurements') &&
      button('Pin & compare') && !button('Event controls') && !button('Play sequence') && !button('Random') &&
      button('Pair mass') && button('Source values') && button('Replay settings').innerText === 'Settings',
      'Details should give direct access to measurements and comparison');
    const reading = panel.innerText;
    const sizes = [panel.clientHeight];
    const enter = async (label, heading) => {
      button(label).focus();
      window.webkit.messageHandlers.testReturn.postMessage({});
      await until(() => panel.querySelector('h2').textContent === heading, label);
      assert(!scrollY && panel.scrollWidth <= panel.clientWidth, 'Card scroll or horizontal clipping: ' + heading);
    };
    assert(panel.scrollHeight <= panel.clientHeight && !panel.querySelector('.mass-readout,table') &&
      panel.querySelectorAll('dd').length === 2 && panel.innerText.includes('77.9%') && panel.innerText.includes('energy') &&
      panel.querySelector('.energy-share span').clientWidth > .77 * panel.querySelector('.energy-share').clientWidth, 'Wrong initial energy split');
    await enter('Pair mass', 'Pair mass');
    sizes.push(panel.clientHeight);
    assert(panel.scrollHeight <= panel.clientHeight && panel.innerText.includes('2.73234') && panel.innerText.includes('2.73205')
      && panel.innerText.includes('Calculated − published') && !panel.querySelector('table'), 'Missing mass comparison');
    await enter('Back to Event details', 'Event details');
    assert(document.activeElement === button('Pair mass'), 'Lost place after mass check');
    await enter('Source values', 'Source values');
    checkSource(700);
    assert(panel.scrollHeight <= panel.clientHeight && panel.innerText.includes('Run 146436') &&
      panel.innerText.includes('90830792') && panel.innerText.includes('line 2') &&
      panel.innerText.includes('-0.362592') && panel.innerText.includes('beam') && panel.innerText.includes('minus sign') &&
      !panel.querySelector('.mass-readout'), 'Source identity or momentum not shown');
    await enter('Back to Event details', 'Event details');
    assert(document.activeElement === button('Source values'), 'Lost place after source check');
    await enter('Replay settings', 'Replay settings');
    await enter('Back to Event details', 'Event details');
    assert(document.activeElement === button('Replay settings') && panel.innerText === reading, 'Lost place after settings');
    await tap(button('Close'));
    assert(button('Details') === document.activeElement, 'Did not return to Details');
    await tap(button('Details'));
    clean();
    return JSON.stringify({ heights: sizes, energyValues: 2, checked: 'mass and source via Return; back focus restored', scrollY });
  }
  await tap(button(discover));
  await until(() => document.querySelector('.spectrum-formation path'), 'mass grouping animation');
  const marks = [...document.querySelectorAll('.spectrum-formation path')];
  const bars = [...document.querySelectorAll('.bar')];
  const counts = bars.map(() => 0);
  for (const path of marks) {
    for (const match of path.getAttribute('d').matchAll(/M([\d.]+),/g)) counts[Math.floor(Number(match[1]) / 10)]++;
  }
  assert(counts.reduce((sum, n) => sum + n, 0) === 10000 &&
    counts.every((n, i) => bars[i].getAttribute('aria-label').endsWith(`: ${n.toLocaleString('en')} ${n === 1 ? 'event' : 'events'}`)),
    'Animated marks must account for every event in the correct bin');
  const field = marks[0].ownerSVGElement;
  field.pauseAnimations();
  field.setCurrentTime(.465);
  const contactX = marks[0].getPointAtLength(0).x;
  assert(field.querySelector('ellipse').rx.animVal.value > 0, 'No contact ripple when the streams meet');
  field.setCurrentTime(1.46);
  assert(Math.abs(marks[0].getPointAtLength(0).x - contactX) > 100, 'Mass grouping did not move');
  await tap(bars[1]);
  assert(!document.querySelector('.spectrum-formation') && text().includes('3,404 pairs') &&
    document.querySelector('#matching-events').hidden, 'Expected compact bar details during the transition');
  const singleton = counts.lastIndexOf(1);
  const heights = bars.map(b => b.firstElementChild.getBoundingClientRect().height);
  assert(singleton > 0 && counts.every((n, i) => n ? heights[i] >= 2 : heights[i] === 0),
    'Empty and one-event bins must be visually distinct');
  await tap(bars[singleton]);
  assert(document.querySelector('.bin-detail strong').textContent.endsWith('1 pair') &&
    !button('Next page'), 'Single pair did not get its own compact summary');
  await click('Browse events');
  assert(document.querySelectorAll('.events li').length === 1 && text().includes('1 matching event'), 'Small tail bin did not open its own event');
  await tap(bars[0]);
  assert(button('View one pair at 1.99998 GeV/c²') && document.querySelector('.events button').innerText.includes('1.99998'),
    'The single pair below 2 GeV/c² rounded into the next bin');
  await click('Clear filter');
  await click('Hide event list');
  assert(!text().includes('Next page'), 'List must close');
  clean();
  return JSON.stringify({ marks: 10000, bins: counts.length, contactRipple: true, tappedOneEventBin: singleton,
    singletonHeightPx: heights[singleton], emptyHeightPx: heights[counts.indexOf(0)] });
}
if (testScenario === 'first' || testScenario === 'first-phone') {
  const plot = document.querySelector('.stage > svg');
  const bounds = plot.getBoundingClientRect();
  for (const label of plot.querySelectorAll('.axis text, .muon-label')) {
    const r = label.getBoundingClientRect();
    assert(r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom,
      `Cropped plot label: ${label.textContent}`);
  }
  await tap(button('Details'));
  await until(() => document.activeElement.id === 'details-title' && button('Close'), 'Details focus');
  const panel = document.querySelector('.event-details');
  assert(getComputedStyle(panel).position === 'fixed' && scrollY === 0 && plot.getBoundingClientRect().top === bounds.top &&
    document.documentElement.scrollHeight === innerHeight, 'Details moved the page or the plot');
  assert(panel.querySelectorAll('.detail-menu button').length === 2 &&
    button('Pin & compare').getAttribute('aria-description').includes('next one'), 'Missing direct detail actions or pin description');
  assert(!button('Measurements') && !document.querySelector('.scrubber'), 'Unnecessary menu or open settings');
  assert(panel.innerText.includes('19.1712') && panel.innerText.includes('5.43984') &&
    !panel.querySelector('.mass-readout,table'), 'Expected the energy split alone');
  await tap(button('Pair mass'));
  assert(panel.innerText.includes('2.73234') && panel.innerText.includes('2.73205'), 'Mass check unavailable');
  await tap(button('Back to Event details'));
  await tap(button('Source values'));
  assert(panel.innerText.includes('Energy (GeV)') && panel.innerText.includes('3.81713'), 'Exact measurements unavailable');
  checkSource(700);
  if (testScenario === 'first') document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  else await tap(button('Close'));
  await until(() => document.querySelector('#event-details').hidden && document.activeElement === button('Details'), 'close measurements');
  clean();
  return JSON.stringify({ firstEvent: '146436:90830792', angle: '15.3°', mass: '2.732 GeV/c²',
    visibleActions: actions.map(e => e.getAttribute('aria-label') ?? e.textContent), scrollHeight: document.documentElement.scrollHeight, viewportHeight: innerHeight, captionShiftPx, sceneTop, invitationMs });
}
if (testScenario === 'continue' || testScenario === 'continue-still') {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let player = document.querySelector('.player');
  async function checkStep(expected, control = 'Next collision') {
    if (!still) {
      // At a chunk boundary the previous row can still be drawing while the next loads.
      await until(() => document.querySelector('.identity')?.textContent.includes(expected) &&
        document.querySelector('.stage .beam-approach'), `new collision ${expected} starts with beams`);
      assert(document.querySelector('.player') === player && button('Play sequence'), 'Lost player while stepping');
      if (document.hidden) {
        await until(() => pendingHiddenFrames() > 0, 'next collision frame requested');
        const start = window.frameRequestedAt;
        stepHiddenFrame(start);
        stepHiddenFrame(start + 900);
        await until(() => !document.querySelector('.beam-approach') && +document.querySelector('.muon line').getAttribute('x2') !== 0, 'quick direction reveal');
        stepHiddenFrame(start + 1201);
      }
    }
    await until(() => document.querySelector('.identity')?.textContent.includes(expected) && document.querySelector('.muon-label'), 'source row: ' + expected);
    assert(document.activeElement === button(control) && !pendingHiddenFrames(), 'Single step lost focus or kept playing');
    if (still) assert(!frameCount(), 'Still navigation animated');
  }
  await tap(button('Next collision'));
  await checkStep('90862225');
  await tap(button('Previous collision'));
  await checkStep('90830792', 'Previous collision');
  assert(testRequests.length === 1, 'Two-way step within starter fetched more events');
  if (still) {
    await tap(button('Previous collision'));
    await until(() => button('Retry'), 'reverse boundary failure');
    await click('Retry');
    await checkStep('146364433', 'Previous collision');
    await tap(button('Next collision'));
    await checkStep('90830792');
    clean();
    return 'Native step controls: 1 → 2 → 1 → 10,000 (retry) → 1; reduced-motion stills';
  }
  // A second key press must be accepted during the short reveal.
  button('Next collision').focus();
  window.webkit.messageHandlers.testReturn.postMessage({});
  await until(() => document.querySelector('.identity')?.textContent.includes('90862225') &&
    document.querySelector('.beam-approach'), 'keyboard step forward');
  await tap(button('Previous collision'));
  await checkStep('90830792', 'Previous collision');
  await reachStarterRow(32);
  player = document.querySelector('.player');
  await tap(button('Next collision'));
  await until(() => document.querySelector('.sequence-status[role=alert]') && button('Retry'), 'failed boundary load');
  assert(text().includes('91348868'), 'Lost row 32 while loading');
  await click('Retry');
  await checkStep('91438924');
  await openDetails();
  await click('Source values');
  assert(document.querySelector('.published').innerText.includes('line 34'), 'Wrong CSV line beyond starter');
  await click('Close');
  clean();
  return 'Native step controls: 1 → 2 → 1, 32 → 33 with retry; settled at 1.2 s';
}
if (testScenario === 'method') {
  await tap(button('Details'));
  await until(() => button('About'), 'Details offers the method');
  button('About').scrollIntoView({ block: 'center' });
  await tap(button('About'));
  await until(() => document.querySelector('.method'), 'tap opens About');
  const credits = document.querySelector('.source-list').closest('details');
  assert(!credits.open && !document.querySelector('.method details[open]'), 'Long method sections open by default');
  await tap(credits.querySelector('summary'));
  if (offline) {
    const notices = credits.querySelector('a[download="THIRD_PARTY_NOTICES.md"]');
    assert(notices?.href.startsWith('data:text/plain') && decodeURIComponent(notices.href).includes('Copyright (c) 2026 MarkusMade'),
      'Missing offline notices');
  } else {
    const notices = credits.querySelector('a[href$="THIRD_PARTY_NOTICES.md"]');
    assert(notices?.href === new URL('THIRD_PARTY_NOTICES.md', location.href).href, 'Incorrect notice path');
  }
  const source = document.querySelector('.method a[href="https://github.com/markusmade/particle-replay"]');
  assert(source?.getBoundingClientRect().width, 'Missing project link from the demo');
  for (const [record, doi] of [[700, '10.7483/OPENDATA.CMS.CB8H.MFFA'], [300, '10.7483/OPENDATA.CMS.N9MJ.QEEC']]) {
    assert(document.querySelector(`.source-list a[href="https://opendata.cern.ch/record/${record}"]`)?.getBoundingClientRect().width &&
      document.querySelector(`a[href="https://doi.org/${doi}"]`)?.getBoundingClientRect().width, `Missing citation for record ${record}`);
  }
  await tap(credits.querySelector('summary'));
  assert(black() && scrollY < 2 && button('Back to collision'), 'Method navigation or scroll position');
  const massMethod = [...document.querySelectorAll('.method details')].find(d => d.querySelector('summary').textContent.includes('pair mass'));
  assert(!massMethod.open, 'Method should disclose long explanations on request');
  await tap(massMethod.querySelector('summary'));
  await until(() => massMethod.open && massMethod.getBoundingClientRect().bottom <= innerHeight + 1 &&
    massMethod.getBoundingClientRect().top >= 0, 'whole opened topic visible');
  assert(document.querySelector('.formula').getBoundingClientRect().width > 0, 'Mass formula unavailable');
  await tap(massMethod.querySelector('summary'));
  await tap(button('Expand all'));
  await until(() => button('Collapse all') && !document.querySelector('.method details:not([open])'), 'expand all method topics');
  assert(text().includes('Compact Muon Solenoid') && text().includes('Data and software notices') && text().includes('100,000'), 'Missing detector or source context');
  await tap(button('Collapse all'));
  await until(() => button('Expand all') && !document.querySelector('.method details[open]'), 'collapse all method topics');
  checkWidth();
  clean();
  return 'Citations and mass method available on demand';
}
if (testScenario === 'beams' || testScenario === 'reveal') {
  await openTools();
  const plot = document.querySelector('.stage > svg');
  const marker = () => plot.querySelector('.beam-approach circle');
  const tip = () => plot.querySelector('.muon line').x2.baseVal.value;
  const finalTip = tip();
  let meshWrites = 0;
  const observer = new MutationObserver(records => meshWrites += records.length);
  observer.observe(plot.querySelector('.detector-shell'), { subtree: true, childList: true, attributes: true });
  await click('Restart');
  await until(() => marker() && button('Pause'), 'schematic incoming beams');
  const start = window.frameRequestedAt;
  const far = Math.abs(marker().cx.baseVal.value);
  if (document.hidden) stepHiddenFrame(start + 300);
  await until(() => marker() && Math.abs(marker().cx.baseVal.value) < far, 'beams approach origin');
  assert(tip() === 0 && plot.querySelectorAll('.beam-approach circle').length === 2, 'Beam stage confused with muons');
  if (document.hidden) stepHiddenFrame(start + 1430);
  await until(() => !marker() && tip() === 0 && plot.querySelector('.focus-ring') && plot.querySelector('.impact-core'), 'beams meet before direction reveal');
  if (document.hidden) stepHiddenFrame(start + 2000);
  await until(() => !marker() && Math.abs(tip()) > 0 && Math.abs(tip()) < Math.abs(finalTip), 'handover to measured directions');
  if (document.hidden) stepHiddenFrame(start + 3700);
  await until(() => button('Play') && tip() === finalTip, 'finished event');
  observer.disconnect();
  assert(meshWrites === 0, 'Unchanged camera rebuilt the detector during playback');
  await click('2D');
  const flatX = tip();
  scrub(12);
  await until(() => !marker() && Math.abs(tip() - eased(.12) * flatX) < 1e-4, 'transverse reveal skips z approach');
  await click('3D');
  const percent = testScenario === 'beams' ? 12 : 64;
  scrub(percent);
  await until(() => testScenario === 'beams' ? marker() && tip() === 0 : !marker() && Math.abs(tip() - afterHandover(64) * finalTip) < 1e-4, 'snapshot phase');
  assert(button('Play') && stepHiddenFrame(performance.now()) === 0, 'paused scene scheduled a frame');
  const stage = document.querySelector('.scrubber input').getAttribute('aria-valuetext');
  await switchTabs();
  assert(document.querySelector('.scrubber input').getAttribute('aria-valuetext') === stage &&
    Number(document.querySelector('.scrubber input').value) === percent && !pendingHiddenFrames(),
    'Tab switch changed the chosen replay frame');
  await click('Close');
  checkWidth(); clean();
  return JSON.stringify({ event: '146436:90830792', percent, stage,
    meshWrites, localRequests: testRequests.length });
}
if (testScenario === 'compare' || testScenario === 'compare-phone') {
  const profiles = () => [...document.querySelectorAll('.pair-profile')];
  await pinAndCompare();
  assert(document.activeElement === button('Next collision'), 'Pin must focus Next for further comparisons');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && document.hidden) {
    await until(() => pendingHiddenFrames() > 0, 'next pinned frame');
    const t = window.frameRequestedAt;
    stepHiddenFrame(t); stepHiddenFrame(t + 1201);
  }
  await until(() => profiles().length === 2, 'Pinned/current comparison directly in Replay');
  const [first, second] = profiles();
  assert(first.innerText.includes('90830792') && second.innerText.includes('90862225') &&
    second.innerText.includes('14.3°') && document.querySelector('#event-details').hidden &&
    document.querySelector('.live-comparison').closest('.stage'), 'Comparison required reopening Details or missed the new pair');
  for (const e of [...profiles(), button('Next collision'), button('Clear pin'), button('Special moments')]) {
    const r = e.getBoundingClientRect(); assert(r.top >= 0 && r.bottom <= innerHeight && r.width, 'Pinned readings or actions outside viewport');
  }
  await tap(button('Previous collision'));
  assert(!profiles().length && text().includes('Pinned 90830792') && button('Clear pin'), 'Comparing the pinned event with itself');
  await tap(button('Next collision'));
  assert(profiles()[1]?.innerText.includes('90862225'), 'Next did not restore comparison');
  await tap(button('Next collision'));
  assert(profiles()[0].innerText.includes('90830792') && profiles()[1] !== undefined &&
    !profiles()[1].innerText.includes('90862225'), 'Next changed the reference instead of the current pair');
  await startGuide();
  await click('Next');
  await click('Compare events');
  assert(profiles()[0].innerText.includes('91129167') && profiles()[1].innerText.includes('90916331'), 'Guide used a personal pin instead of the two examples');
  await click('Close');
  await click('Leave tour');
  let [reference, current] = profiles();
  assert(reference.innerText.includes('90830792') && reference.innerText.includes('15.3°') && reference.innerText.includes('2.73234'), 'Incorrect reference');
  assert(current.innerText.includes('90916331') && current.innerText.includes('145.3°') && current.innerText.includes('11.29018'), 'Incorrect current event');
  assert(testRequests.length === 1, 'Pin needed another data file');
  await click(discover);
  await until(() => document.querySelector('.events button'), 'full sample for comparison');
  await click('Browse events');
  document.querySelectorAll('.events button')[1].click();
  await until(() => button('Details'), 'selected event in collision room');
  await until(() => profiles()[1]?.innerText.includes('90862225'), 'compare browse result');
  assert(profiles()[0].innerText.includes('90830792'), 'Reference lost when opening Discover result');
  await click('Clear pin');
  assert(!profiles().length && !document.querySelector('.live-comparison') && button('Next collision'), 'Could not clear comparison from Replay');
  await startGuide();
  await click('Leave tour');
  await pinAndCompare();
  await startGuide();
  await click('Next');
  await click('Leave tour');
  await openTools();
  document.querySelector('.legend button').click();
  await openDetails();
  await click('Source values');
  await until(() => document.querySelector('table[data-active-muon="0"]'), 'selected particle linked to source table');
  await click('Close');
  const subject = profiles()[1];
  assert(profiles()[0].innerText.includes('9.5°') && subject.innerText.includes('145.3°'), 'Comparison after repinning');
  window.scrollTo(0, 0);
  checkWidth(); clean();
  return JSON.stringify({ width: innerWidth, pinned: '146436:91129167', current: '146436:90916331',
    degrees: profiles().map(p => p.querySelector('strong').textContent), localRequests: testRequests.length });
}
if (testScenario === 'guide-nav') {
  // Keep the reader's own Discover filter separate from the tour.
  await click('Discover');
  await until(() => document.querySelectorAll('.bar').length === 55, 'personal spectrum');
  await tap(document.querySelectorAll('.bar')[2]);
  assert(document.querySelector('.bin-detail strong')?.innerText.includes('975 pairs'), 'Unexpanded filter not applied');
  await click('Browse events');
  await until(() => text().includes('975 matching events'), 'personal filter');
  await click('Next page');
  await click('Back to collision');
  await startGuide();
  const picker = () => document.querySelector('.tour-picker');
  const topics = () => [...document.querySelectorAll('.tour-topics button')];
  const at = n => picker()?.textContent.includes(`${n} of 8`) && picker().getAttribute('aria-expanded') === 'false';
  async function jump(n) {
    const top = picker().getBoundingClientRect().top;
    await tap(picker());
    assert(Math.abs(picker().getBoundingClientRect().top - top) <= 1 && topics().length === 8 && !button('Next') && !button('Back') &&
      topics().every(t => t.getBoundingClientRect().height >= 44 && t.getBoundingClientRect().bottom <= innerHeight),
      'Topics should replace the lesson with eight reachable buttons');
    await tap(topics()[n - 1]);
    await until(() => at(n) && document.activeElement.id === 'guide-stop', `jump to step ${n}`);
  }
  await jump(3);
  await tap(button('Muon 2'));
  await jump(7);
  assert(!document.querySelector('.bar[aria-pressed=true], #matching-events'), 'Personal filter leaked into guide');
  await click('Find our pair');
  await jump(2);
  assert(picker().innerText.includes('Angle'), 'Progress label does not identify the topic');
  await tap(button('How do I compare my own pairs?'));
  await tap(picker());
  assert(topics()[1].getAttribute('aria-current') === 'step' && document.activeElement === picker(), 'Topic selection lost its place');
  picker().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  topics()[3].focus();
  topics()[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await until(() => at(2) && document.activeElement === picker(), 'Escape closes only the topic list');
  assert(button('Back to lesson'), 'Closing topics lost the open answer');
  picker().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await until(() => at(2) && document.activeElement === button('How do I compare my own pairs?'), 'Escape returns to the same lesson');
  assert(!document.querySelector('.angle-reference') && drawnAngle() === '145.3°', 'Topic navigation rotated the view');
  await jump(1);
  for (const [direction, steps] of [['.tour-next', [2, 3, 4, 5, 6, 7, 8]], ['.tour-back', [7, 6, 5, 4, 3, 2, 1]]]) {
    document.querySelector(direction).focus();
    for (const n of steps) {
      window.webkit.messageHandlers.testReturn.postMessage({});
      await until(() => at(n), `Return navigates to ${n}`);
      const target = n === 1 ? '#guide-stop' : direction;
      assert(document.activeElement === document.querySelector(target), `Lost focus at step ${n}, expected ${target}`);
      if (n === 3) assert(button('Muon 2').getAttribute('aria-pressed') === 'true' &&
        text().includes('3.14872 GeV'), 'Lost energy selection when revisiting');
      if (n === 7) assert(text().includes('1,046 pairs') && text().includes('9.296') && !button('Next page'), 'Lost guided pair or bar');
    }
  }
  await click('Leave tour');
  await click('Discover');
  assert(text().includes('975 matching events') && text().includes('showing 11–20'), 'Guide replaced personal browsing position');
  checkWidth(); clean();
  return JSON.stringify({ topicJumps: [3, 7, 2, 1], returnKeys: 14, restored: 'muon, guided range and personal filter/page' });
}
if (['guided', 'guide-phone', 'guide-narrow'].includes(testScenario)) {
  await startGuide();
  const strip = () => document.querySelector('.tour-strip');
  const hint = () => document.getElementById('guide-hint').innerText;
  const forward = () => strip().querySelector('.tour-next').getBoundingClientRect();
  const initial = forward();
  function checkGuide() {
    const r = strip().getBoundingClientRect();
    const plot = document.querySelector('.guide-visual > svg, .chart-body, .prediction .pair-profiles').getBoundingClientRect();
    if (strip().closest('.stage')) assert(document.querySelector('#event-details').hidden &&
      !button('Next collision') && !button('Playback') && !document.querySelector('.published'), 'Guide must replace the controls in the scene');
    assert((r.top >= plot.bottom - 1 || r.left >= plot.right) && r.bottom <= innerHeight && r.top >= 0 && plot.height > 100 && !scrollY,
      `Guide or drawing is outside the viewport: card ${JSON.stringify(r)}, plot ${JSON.stringify(plot)}, scroll ${scrollY}`);
    const next = forward();
    assert(next.width >= 72 && next.height >= 44 && Math.abs(next.x - initial.x) <= 1 && Math.abs(next.y - initial.y) <= 1,
      `Forward target moved at ${document.getElementById('guide-position').textContent}: ${JSON.stringify(initial)} → ${JSON.stringify(next)}`);
    checkWidth();
  }
  async function checkExplanation(phrase) {
    const before = hint();
    const toggle = document.querySelector('.tour-question');
    await tap(toggle);
    assert(toggle.getAttribute('aria-expanded') === 'true' && hint().includes(phrase), `Missing explanation: ${phrase}`);
    checkGuide();
    await tap(button('Back to lesson'));
    assert(hint() === before && toggle.getAttribute('aria-expanded') === 'false', 'Explanation lost the lesson');
  }
  checkGuide();
  assert(!strip().innerText.includes('9.5°') && text().includes('91129167') && !button('Back'), 'First real event and guide hint');
  assert(document.querySelector('.guide-origin') && hint().includes('electron'), 'Missing visual starting point or muon introduction');
  await checkExplanation('Details → Settings');
  const narrowTips = [...document.querySelectorAll('.muon-label')].map(e => e.getBoundingClientRect());
  assert(narrowTips[0].top > narrowTips[1].bottom, 'Narrow pair labels crossed');
  await tap(button('Replay'));
  await until(() => button('Pause') && document.querySelector('.beam-approach'), 'guide replay starts on request');
  await click('Pause');
  assert(button('Resume') && hint().includes('not their speed') && !document.querySelector('.guide-origin'), 'Paused guide misrepresents the film');
  await click('Resume');
  await click('How do I control Replay?');
  assert(button('Resume') && !pendingHiddenFrames() && hint().includes('Details → Settings'), 'Reading should pause the guide replay');
  await switchTabs();
  assert(button('Back to lesson') && hint().includes('Details → Settings'), 'Tab switch dismissed the answer');
  await click('Back to lesson');
  await click('Resume');
  if (document.hidden) stepHiddenFrame(performance.now() + 3700);
  await until(() => button('Replay') && document.querySelector('.guide-origin'), 'same guided collision settled');
  await click('Next');
  assert(hint().includes('arrow keys') && hint().includes('180°') && text().includes('90916331'), 'Incorrect second stop');
  assert(document.activeElement.id === 'guide-stop', 'Focus lost on guide change');
  await checkExplanation('Pin & compare');
  await tap(button('Compare events'));
  const examples = [...document.querySelectorAll('.pair-profile')].map(p => p.innerText);
  assert(examples[0].includes('9.5°') && examples[0].includes('91129167') && examples[1].includes('145.3°') &&
    examples[1].includes('90916331') && document.activeElement.id === 'details-title', 'Guide did not compare the two examples');
  await click('Close');
  assert(document.activeElement.id === 'guide-stop' && strip().innerText.includes('2 of 8'), 'Comparison lost the guide step');
  const guidePlot = document.querySelector('.guide-visual > svg');
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await until(() => guidePlot.querySelector('.angle-reference text')?.textContent.includes('145.3°'), 'Orbit from inside the guided scene');
  assert(document.activeElement === guidePlot && hint().includes('stays the same') && button('Reset view'), 'Guide did not respond to orbit');
  checkGuide();
  await tap(button('Reset view'));
  if (document.hidden) stepHiddenFrame(performance.now() + 350);
  await until(() => button('Compare events') && drawnAngle() === '145.3°', 'restore actual opening');
  await click('Back');
  await click('Leave tour');
  assert(!strip() && document.activeElement === button('Beginner guide'), 'Guide exit focus');
  await startGuide();
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await until(() => !strip() && document.activeElement === button('Beginner guide'), 'Escape returns to the drawing');
  await startGuide();
  await click('Next');
  await click('Next');
  assert(!document.querySelector('.selected') && text().includes('91168213'), 'Incorrect third example');
  assert(hint().includes('gigaelectronvolt') && text().includes('+1e') && text().includes('−1e'), 'Missing energy unit or measured charges');
  await checkExplanation('electric charge');
  await tap(button('Muon 1'));
  assert(hint().includes('167.782 GeV') && document.querySelector('.m1 .pick-ring'), 'Wrong energy for solid line');
  await tap(button('Muon 2'));
  assert(hint().includes('3.14872 GeV') && hint().includes('53 times') && document.querySelector('.m2 .pick-ring'), 'Incorrect energy contrast');
  checkGuide();
  await tap(button('Measurements'));
  assert(document.querySelector('.energy-readout')?.innerText.includes('167.782') &&
    document.activeElement.id === 'details-title' && !button('Muon 1'), 'Measurements should focus and replace the guide controls');
  await click('Source values');
  assert(document.querySelector('table[data-active-muon="1"]') && text().includes('line 24'), 'Guide selection lost in source values');
  await click('Back to Measurements');
  assert(document.activeElement === button('Source values') && !button('Back to Event details'), 'Back went past the guide entry point');
  await click('Close');
  assert(strip().innerText.includes('3 of 8') && document.activeElement.id === 'guide-stop' &&
    button('Muon 2').getAttribute('aria-pressed') === 'true', 'Lost guide position or highlighted direction');
  await click('Leave tour');
  await openTools();
  if (innerWidth <= 390) {
    const speed = document.querySelector('.speed select').getBoundingClientRect();
    assert(speed.width > 0 && speed.right <= innerWidth, 'Speed unavailable on phone');
  }
  const graphic = document.querySelector('.stage > svg');
  const labels = document.querySelectorAll('.legend button');
  const readout = document.querySelector('.particle-readout');
  labels[0].click();
  await until(() => readout.textContent.includes('167.782 GeV') && labels[0].getAttribute('aria-pressed') === 'true', 'particle selection');
  labels[1].click();
  await until(() => readout.textContent.includes('3.14872 GeV') && readout.textContent.includes('−1e') &&
    labels[1].getAttribute('aria-pressed') === 'true', 'second particle');
  labels[1].click();
  await until(() => !graphic.querySelector('.selected'), 'deselect particle');
  assert(!graphic.querySelector('.detector-shell path') && graphic.querySelectorAll('.muon').length === 2, 'Hide schematic only');
  await click('Schematic layers');
  const surfacePaths = graphic.querySelectorAll('.metal-facet, .glass-facet').length;
  assert(surfacePaths > 40 && surfacePaths < 750, 'Missing or unbatched sectional geometry');
  await click('2D');
  assert(graphic.querySelectorAll('.section-ring').length === 3 && !graphic.querySelector('.detector-shell path'), '2D reference rings missing');
  button('Reset camera').click();
  await wait(20);
  const tick = window.frameRequestedAt;
  if (document.hidden) {
    assert(stepHiddenFrame(tick + 125) > 0, 'No camera transition');
    await wait(20);
    assert(stepHiddenFrame(tick + 300) > 0, 'Camera did not interpolate');
  } else await wait(310);
  await until(() => graphic.querySelector('.angle-note') && Array.from(graphic.querySelectorAll('.muon line')).every(line =>
    Math.abs(Math.hypot(Number(line.getAttribute('x2')), Number(line.getAttribute('y2'))) - 100) < 1e-6), 'camera normal to measured pair');
  const [a, b] = Array.from(graphic.querySelectorAll('.muon line'), line => [Number(line.getAttribute('x2')), Number(line.getAttribute('y2'))]);
  const angle = Math.atan2(Math.abs(a[0]*b[1] - a[1]*b[0]), a[0]*b[0] + a[1]*b[1]) * 180 / Math.PI;
  assert(angle.toFixed(1) === '23.3', 'Face-on angle does not match data');
  assert(graphic.querySelector('.angle-note text')?.textContent.trim() === '23.3°', 'Missing angle annotation');
  graphic.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await until(() => graphic.querySelector('.angle-reference'), 'orbit away from the pair plane');
  assert(!graphic.querySelector('.angle-note') && graphic.querySelector('.angle-reference'), 'Orbit should keep a separate true-angle reference');
  await click('Reset camera');
  assert(graphic.querySelector('.angle-note') && !graphic.querySelector('.angle-reference'), 'Reset did not restore the pair plane');
  const tip = graphic.querySelector('.muon circle');
  await click('Close');
  tip.scrollIntoView({ block: 'center' });
  const rect = tip.getBoundingClientRect();
  window.webkit.messageHandlers.testTap.postMessage({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
  await until(() => readout.innerText.includes('167.782 GeV'), 'native endpoint hit testing');
  graphic.focus();
  const end = () => Number(tip.getAttribute('cx'));
  const beforeWheel = end();
  graphic.dispatchEvent(new WheelEvent('wheel', { deltaY: -55, cancelable: true, bubbles: true }));
  await until(() => Math.abs(end()) > Math.abs(beforeWheel), 'focused wheel zoom');
  await openTools();
  await click('Reset camera');
  await startGuide();
  await click('Next');
  assert(!document.querySelector('.selected, .guide-energy') && drawnAngle() === '145.3°', 'Guide selection not reset');
  await click('Next');
  const sharedPlot = document.querySelector('.guide-visual > svg');
  const plotTop = () => document.querySelector('.guide-visual > svg').getBoundingClientRect().top;
  const energyTop = plotTop();
  await click('Next');
  assert(text().includes('160.299 + 2.92331 = 163.22231 GeV/c') && button('z').getAttribute('aria-pressed') === 'true', 'Incorrect beam momentum');
  await checkExplanation('speed of light');
  await tap(button('x'));
  assert(text().includes('39.0091 − 0.426839 = 38.582261 GeV/c') && hint().includes('cancel'), 'Opposing x components');
  await tap(button('y'));
  assert(text().includes('−30.5509 − 1.08415 = −31.63505 GeV/c') && hint().includes('negative'), 'Negative y components');
  assert(sharedPlot.querySelector('.axis-y[data-active]') && Math.abs(plotTop() - energyTop) < 1, 'Momentum lost the axis or moved the same event');
  checkGuide();
  await tap(button('Source values'));
  assert(text().includes('line 24') && text().includes('-1.08415') && !button('Back to Measurements'), 'Incorrect momentum source');
  await click('Close');
  assert(button('y').getAttribute('aria-pressed') === 'true', 'Lost axis selection');
  await click('Next');
  assert(strip().innerText.includes('5 of 8') && hint().includes('relative') && sharedPlot.isConnected &&
    Math.abs(plotTop() - energyTop) < 1, 'Missing pair mass explanation or unstable framing');
  await checkExplanation('E = mc²');
  checkGuide();
  await tap(button('Check mass'));
  const masses = document.querySelector('.mass-readout').innerText;
  assert(masses.includes('9.29631') && masses.includes('9.29907'), 'Wrong mass check in guide');
  assert(!button('Back to Measurements'), 'A direct mass check should not lead back to a page the reader never opened');
  await tap(button('Follow the calculation'));
  const steps = document.querySelector('.mass-steps').innerText;
  assert(steps.includes('170.93072 GeV') && steps.includes('170.67774 GeV/c') && steps.includes('9.29631 GeV/c²'), 'Wrong energy or net momentum in worked example');
  await click('Back to Pair mass');
  assert(document.activeElement === button('Follow the calculation') && !button('Back to Measurements'), 'Calculation lost the direct guide entry');
  await click('Close');
  assert(testRequests.length === 1 && document.activeElement.id === 'guide-stop', 'Lost guide focus or loaded more than the starter');
  await click('Next');
  const options = [...document.querySelectorAll('.prediction button')];
  assert(options[0].innerText.includes('53.89 GeV') && options[1].innerText.includes('12.60 GeV') &&
    !text().includes('GeV/c²'), 'Prediction needs both real energy sums and no answer yet');
  await checkExplanation('same energies');
  await tap(options[0]);
  assert(options[0].innerText.includes('3.190 GeV/c²') && options[1].innerText.includes('11.290 GeV/c²') &&
    hint().includes('cancel') && options[0].getAttribute('aria-pressed') === 'true', 'Prediction did not explain the counterexample');
  checkGuide();
  await tap(button('Try again'));
  assert(document.activeElement === options[0], 'Repeat prediction lost keyboard focus');
  await tap(options[1]);
  assert(options[1].getAttribute('aria-pressed') === 'true' && text().includes('Yes, pair B'), 'Correct prediction not acknowledged');
  checkGuide();
  button('Discover').focus();
  window.webkit.messageHandlers.testReturn.postMessage({});
  if (testScenario === 'guide-phone') {
    await until(() => button('Leave tour') && button('Retry') && text().includes('Could not load events'), 'guide spectrum error with exit');
    await click('Retry');
  }
  await until(() => document.querySelectorAll('.bar').length === 55 && button('Find our pair'), 'Guide opens the real spectrum');
  assert(strip().innerText.includes('7 of 8') && document.activeElement === button('Tracks') && text().includes('10,000 CMS events') &&
    !testRequests.some(s => s.includes('four-muon')), 'Missing spectrum guide or early track request');
  checkGuide();
  const bars = [...document.querySelectorAll('.bar')];
  const checkBar = i => {
    checkGuide();
    assert(!document.querySelector('.events, .peak-note, .bin-select, .browse-events, .chart details') &&
      document.documentElement.scrollHeight <= innerHeight + 1 &&
      document.querySelector('.bar[aria-pressed=true]') === (bars[i] ?? null), 'Guided chart should fit and show just the chosen bar');
  };
  checkBar(null);
  await checkExplanation('One pair');
  await tap(bars[1]);
  checkBar(1);
  assert(hint().includes('942') && hint().includes('3,404') && strip().innerText.includes('2–<4 GeV/c²'), 'Wrong grouped counts');
  const example = button('View pair');
  if (testScenario === 'guide-narrow') {
    await tap(example);
  } else {
    example.focus();
    window.webkit.messageHandlers.testReturn.postMessage({});
  }
  await until(() => document.querySelector('.identity')?.textContent.includes('90862225') &&
    document.querySelector('.pair-summary')?.innerText.includes('3.102'), 'First real pair from the central window');
  assert(strip().innerText.includes('7 of 8') && document.activeElement.id === 'guide-stop', 'Example unexpectedly left the guide');
  checkGuide();
  await click('Back to spectrum');
  assert(hint().includes('942') && document.querySelector('.bar[aria-pressed=true]')?.getAttribute('aria-label') === '2–<4 GeV/c²: 3,404 events',
    'Example lost the spectrum position');
  await tap(document.querySelectorAll('.bar')[2]);
  assert(hint().includes('975') && strip().innerText.includes('4–<6 GeV/c²'), 'Guide did not follow bar selection');
  checkGuide();
  await tap(button('View pair'));
  await until(() => document.querySelector('.pair-summary'), 'Example from the selected bar');
  const mass = parseFloat(document.querySelector('.particle-readout dd').innerText);
  assert(mass >= 4 && mass < 6, 'Example outside selected bin');
  await click('Back to spectrum');
  await tap(document.querySelectorAll('.bar')[40]);
  assert(hint().includes('No pairs') && !button('View pair'), 'Empty bin suggested an unrelated example');
  await tap(button('Find our pair'));
  assert(hint().includes('9.296') && hint().includes('1,046') && strip().innerText.includes('8–<10 GeV/c²') &&
    !document.querySelector('.events'), 'Did not locate the earlier pair in its own bin');
  checkGuide();
  await tap(button('View pair'));
  assert(text().includes('91168213') && button('Back to spectrum'), 'Wrong spectrum example');
  await tap(button('Back to spectrum'));
  await tap(button('Tracks'));
  if (testScenario === 'guide-narrow') {
    await until(() => button('Leave tour') && button('Retry') && text().includes('Could not load track display'), 'guide tracks error with exit');
    await click('Retry');
  }
  await until(() => button('Play layer scan'), 'Tracks from guide');
  assert(strip().innerText.includes('8 of 8') && text().includes('2011 · a separate CMS collision') && hint().includes('particle detector at CERN') &&
    document.activeElement.id === 'guide-stop' && document.querySelectorAll('.muon-fit').length === 4, 'Missing track distinction or focus');
  checkGuide();
  await checkExplanation('Layers & measurements');
  await tap(button('Play layer scan'));
  // Hidden WebKit may deliver the tap a second before it resumes the test.
  if (document.hidden) {
    await until(() => pendingHiddenFrames() > 0, 'guided scan requested its first frame');
    stepHiddenFrame(window.frameRequestedAt + 12000);
  }
  await until(() => button('Show hits') && !pendingHiddenFrames(), 'hold paths indefinitely');
  assert(hint().includes('pink') && !document.querySelector('.scan-tracks, .scan-cells'), 'First chapter skipped or hidden layers built early');
  checkGuide();
  await tap(button('Show hits'));
  if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 1200);
  await until(() => hint().includes('tracker') && document.querySelector('.scan-hits')?.getAttribute('opacity') > 0,
    'Guide did not follow detector scan');
  await click('Pause layer scan');
  await click('Resume layer scan');
  await click('How can I explore the layers?');
  assert(button('Resume layer scan') && !pendingHiddenFrames(), 'Scan kept moving behind the explanation');
  await click('Back to lesson');
  await click('Resume layer scan');
  if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 7300);
  await until(() => button('Show energy') && !pendingHiddenFrames(), 'hold tracker hits indefinitely');
  assert(hint().includes('Gold dots') && !document.querySelector('.scan-cells'), 'Skipped tracker explanation');
  checkGuide();
  await tap(button('Show energy'));
  if (document.hidden) stepHiddenFrame(window.frameRequestedAt + 7300);
  await until(() => hint().includes('Blue cells') && button('Play again') && !pendingHiddenFrames(), 'Guide did not explain final cell view');
  checkGuide();
  await tap(button('Back'));
  assert(button('View pair') && hint().includes('1,046') &&
    document.activeElement.id === 'guide-stop', 'Returning from Tracks lost the spectrum filter or focus');
  await click('Tracks');
  await until(() => button('Finish'), 'Finish step');
  await tap(button('Play layer scan'));
  const requests = testRequests.length;
  await tap(button('Finish'));
  assert(document.activeElement.id === 'guide-stop' && text().includes('Pin & compare') &&
    !pendingHiddenFrames() && button('Back to Replay') && button('Special moments'),
    'Completion needs focus, a stopped scan and both ways to explore');
  await tap(button('Back to Tracks'));
  assert(button('Resume layer scan') && !pendingHiddenFrames(), 'Back from Finish lost the paused scan');
  button('Finish').focus();
  window.webkit.messageHandlers.testReturn.postMessage({});
  await until(() => button('Back to Replay'), 'finish with Return');
  assert(document.activeElement.id === 'guide-stop' && testRequests.length === requests,
    'Returning to Finish should restore focus without fetching anything');
  checkWidth();
  await tap(button('Back to Replay'));
  assert(!strip() && text().includes('91168213') && document.activeElement === button('Beginner guide'), 'Finishing lost the selected event or focus');
  clean();
  return JSON.stringify({ stops: 8, explanations: 8, axes: 'z, x, y', prediction: 'both choices', surfacePaths, pairAngle: angle.toFixed(1), found: '91168213 in 8–<10, 1046 pairs',
    scan: 'hits → cells', restored: 'filter and focus', localFetches: testRequests.length, width: innerWidth });
}
await click('Next collision');
assert(text().includes('90862225'), 'Next source identity');
assert(document.activeElement === button('Next collision'), 'Event browsing lost keyboard focus');
assert(document.querySelector('.identity[aria-live="polite"]')?.textContent.includes('90862225'), 'Event announcement did not update');
await click('Previous collision');
await openTools();
assert(!document.querySelector('#view-options [title], #view-options title') && !button('Previous') && !button('Next'), 'Duplicate controls or hover labels');
const graphic = document.querySelector('.stage > svg');
const axis = () => graphic.querySelector('.axis line').getAttribute('x2');
const before = axis();
let dragCheck;
assert(text().includes('Home to reset'), 'Viewer controls not disclosed');
if (testScenario === 'desktop') {
  const rect = graphic.getBoundingClientRect();
  const beamX = () => Number(graphic.querySelectorAll('.axis line')[2].getAttribute('x2'));
  const nearBeamX = beamX();
  window.webkit.messageHandlers.testDrag.postMessage({ x: rect.x + rect.width * .5, y: rect.y + rect.height * .5 });
  await until(() => axis() !== before && beamX() !== nearBeamX && graphic.querySelector('.angle-reference'), 'rightward drag orbits the pair');
  const once = Number(axis());
  await click('Reset camera');
  // Send several samples within the same native drag, before a new frame can render.
  let samples = 0;
  graphic.addEventListener('pointermove', e => {
    for (let i = 4; i > 0; i--) {
      samples++;
      graphic.dispatchEvent(new PointerEvent('pointermove', {
        pointerId: e.pointerId, bubbles: true, clientX: e.clientX - 10 * i, clientY: e.clientY,
      }));
    }
  }, { once: true });
  window.webkit.messageHandlers.testDrag.postMessage({ x: rect.x + rect.width * .5, y: rect.y + rect.height * .5 });
  await until(() => axis() !== before && samples === 4, 'burst of drag samples');
  assert(Math.abs(Number(axis()) - once) < 1e-8, `Burst lost camera movement: ${once} vs ${axis()}`);
  await click('Reset camera');
  dragCheck = await checkCrossEdgeDrag(graphic, graphic.querySelector('.muon-label'), axis,
     document.querySelector('.room-reading .identity'));
  await click('Reset camera');
}
const orbitCosts = [];
if (testScenario === 'desktop') {
  for (let i = 0; i < 10; i++) {
    const updated = new Promise(resolve => {
      const observer = new MutationObserver(() => { observer.disconnect(); resolve(); });
      observer.observe(graphic.querySelector('.axis line'), { attributes: true });
    });
    const started = performance.now();
    graphic.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await updated;
    orbitCosts.push(performance.now() - started);
  }
  await click('Reset camera');
}
graphic.focus();
graphic.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
await until(() => axis() !== before, 'keyboard camera rotation');
await click('Reset camera');
assert(axis() === before, 'Camera did not reset');
const length = () => {
  const line = graphic.querySelector('.muon line');
  return Math.hypot(line.x2.baseVal.value, line.y2.baseVal.value);
};
const homeLength = length();
document.querySelector('[aria-label="Zoom in"]').click();
await until(() => length() > homeLength, 'camera zoom');
await click('Zoom out');
assert(Math.abs(length() - homeLength) < 1e-6, 'Zoom buttons did not reverse one step');
const key = k => graphic.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
key('+');
await until(() => length() > homeLength, 'keyboard zoom');
key('-');
await until(() => Math.abs(length() - homeLength) < 1e-6, 'keyboard zoom out');
key('ArrowLeft');
await until(() => axis() !== before, 'keyboard orbit left');
const vertical = () => graphic.querySelectorAll('.axis line')[1].getAttribute('y2');
const originalY = vertical();
key('ArrowUp');
await until(() => vertical() !== originalY, 'keyboard orbit up');
key('ArrowDown');
await until(() => Math.abs(Number(vertical()) - Number(originalY)) < 1e-8, 'keyboard orbit down');
key('Home');
if (document.hidden) stepHiddenFrame(performance.now() + 350);
await until(() => axis() === before, 'Home key reset');
await click('Reset camera');
await click('2D');
assert(text().includes('XY plane'), '2D projection missing');
assert(button('2D').getAttribute('aria-pressed') === 'true', 'Projection selection not exposed');
await click('3D');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const scrubber = document.querySelector('.scrubber input');
  const tip = () => Number(graphic.querySelector('.muon circle').getAttribute('cx'));
  const full = tip();
  key(' ');
  await until(() => button('Pause'), 'space to play');
  key(' ');
  await until(() => button('Play'), 'space to pause');
  scrub(50);
  await until(() => scrubber.value === '50' && Math.abs(tip() - afterHandover(50) * full) < 1e-6, 'mid-replay direction reveal');
  assert(button('Play'), 'Scrubbing should pause the animation');
  const speed = document.querySelector('.viewer select');
  speed.value = '2';
  speed.dispatchEvent(new Event('change', { bubbles: true }));
  await click('Play');
  await click('Pause');
  await click('Restart');
  if (document.hidden) {
    const now = window.frameRequestedAt;
    assert(stepHiddenFrame(now + 600) > 0, 'No frame scheduled on restart');
    await wait(30);
    const middle = graphic.querySelector('.muon circle').getAttribute('cx');
    assert(stepHiddenFrame(now + 1250) > 0, 'Missing continuation frame');
    await wait(30);
    stepHiddenFrame(now + 1900);
    await until(() => graphic.querySelector('.muon circle').getAttribute('cx') !== middle, 'vector extension');
  }
  await until(() => button('Play'), 'playback finishes');
  const stopped = frameCount();
  await wait(120);
  assert(stepHiddenFrame(performance.now()) === 0 && frameCount() === stopped, 'Animation loop still scheduling frames when idle');
} else {
  assert(!button('Play') && !document.querySelector('.scrubber') && text().includes('Reduced motion'), 'Motion preference ignored');
  key('ArrowRight');
  await until(() => graphic.querySelector('.angle-reference'), 'true-angle reference for oblique view');
  await click('Reset camera');
  assert(graphic.querySelector('.angle-note') && stepHiddenFrame(performance.now()) === 0, 'Reduced-motion camera did not settle immediately');
  await click('Reset camera');
}
await openDetails();
assert(!document.querySelector('#view-options, .scrubber, .view-tools'), 'Secondary controls did not close');
await click('Pair mass');
assert(text().includes('Calculated − published') && text().includes('published inputs are rounded'), 'Mass check not disclosed');
await click('Back to Event details');
await click('Close');
const start = performance.now();
await tap(button(discover));
await until(() => text().includes('10,000 CMS events'), 'complete histogram');
checkSource(700);
const discoverMs = performance.now() - start;
const explanation = document.querySelector('.chart details');
explanation.querySelector('summary').click();
assert(explanation.open && text().includes('cannot identify'), 'Spectrum interpretation unavailable');
explanation.querySelector('summary').click();
const bars = [...document.querySelectorAll('.bar')];
assert(bars.length === 55 && !button('Explore the tallest bar'), 'Offer all bars without a tallest-bin shortcut');
assert(document.querySelector('#matching-events').hidden && !text().includes('Next page'), 'Event list should start folded');
if (matchMedia('(prefers-reduced-motion: reduce)').matches) assert(!document.querySelector('.spectrum-formation'), 'Unexpected grouping animation');
bars[40].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
await until(() => document.querySelector('.bin-info').textContent.includes('0 events'), 'empty-bin hover');
bars[0].focus();
bars[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
assert(document.activeElement === bars[1], 'Bin keyboard movement failed');
await until(() => document.querySelector('.bin-info').innerText === bars[1].getAttribute('aria-label'),
  'Keyboard reading should follow the focused bar even with the pointer on another bin');
bars[40].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
bars[40].click();
await until(() => text().includes('No events in this range') && button('Browse events'), 'empty mass bin');
assert(!document.querySelector('.peak-note'), 'Featured example appeared in an unrelated mass window');
assert(bars[40].firstElementChild.getBoundingClientRect().height === 0 && getComputedStyle(bars[40]).boxShadow === 'none', 'Selection looks like a nonzero count');
await click('Clear filter');
bars[1].focus();
window.webkit.messageHandlers.testReturn.postMessage({});
await until(() => text().includes('3,404 pairs') && button('Browse events'), '2–4 GeV/c² bin');
assert(document.activeElement === bars[1] && document.querySelector('.peak-note')?.textContent.includes('which pairs'), 'Peak interpretation or keyboard focus missing');
checkWidth();
await click('Browse events');
assert(text().includes('3,404 matching events'), 'List must match chosen bar');
await click('Random pair');
const randomMass = parseFloat(document.querySelector('.particle-readout dd').textContent);
assert(!text().includes('90830792') && randomMass >= 2 && randomMass < 4, 'Random pair repeated or outside active filter');
await click(discover);
await click('Next page');
await click('Previous page');
assert(text().includes('showing 1–10'), 'Previous page did not return to first ten events');
await click('Next page');
const result = document.querySelectorAll('.events button')[5];
const expected = result.querySelector('strong').textContent.split(' ')[1];
result.focus();
result.scrollIntoView({ block: 'center' });
const listY = scrollY;
window.webkit.messageHandlers.testReturn.postMessage({});
await until(() => document.querySelector('.identity')?.textContent.includes(expected), 'filtered event in Replay');
await click(discover);
assert(document.querySelector('.bin-select select').value === '1' && text().includes('showing 11–20'), 'Lost filter or list page');
const returned = document.querySelector('.events button[aria-current]');
assert(returned?.innerText.includes(expected) && document.activeElement === returned &&
  Math.abs(scrollY - listY) < 1 && returned.getBoundingClientRect().top >= 0 && returned.getBoundingClientRect().bottom <= innerHeight,
  'Discover did not return to the same visible row');
if (testScenario === 'narrow') {
  const select = document.querySelector('.bin-select select');
  select.value = '40';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => text().includes('0 matching events'), 'narrow mass-window control');
  checkWidth();
  window.scrollTo(0, 0);
  clean();
  return JSON.stringify({ width: innerWidth, sceneTop, emptyFilter: true });
}
await click('About');
document.querySelector('.source-list').closest('details').querySelector('summary').click();
assert(text().includes('10.7483/OPENDATA.CMS.CB8H.MFFA'), 'Missing citation');
await click('Back to collision');
if (testScenario === 'laptop' || testScenario === 'mobile') {
  await click(discover);
  await click('Clear filter');
  assert(text().includes('10,000 matching events') && text().includes('showing 1–10'), 'Unfiltered Discover count');
  await click('Hide event list');
}
window.scrollTo(0, 0);
checkWidth();
clean();
return JSON.stringify({ width: innerWidth, height: innerHeight, sceneTop, invitationMs, discoverMs: Math.round(discoverMs), localFetches: testRequests.length, frameClock: document.hidden ? 'test-driven' : 'display', dragCheck, orbitCommitMs: orbitCosts.map(n => Number(n.toFixed(1))) });
