// WKWebView.callAsyncJavaScript body, with no startup script or clock override.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
const button = name => [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent) === name);
const deadline = performance.now() + 5000;
while (!button('Watch a proton collision') && performance.now() < deadline) await wait(25);
button('Watch a proton collision').click();
while (!document.querySelector('#plot-desc') && performance.now() < deadline) await wait(25);
const event = document.querySelector('.identity')?.innerText ?? document.querySelector('#plot-desc')?.textContent;
if (!event?.includes('90830792')) throw Error('Production starter event did not load');
if (!onScreen || document.hidden || !document.hasFocus()) {
  let callbacks = 0;
  let pending;
  function observe() { callbacks++; pending = requestAnimationFrame(observe); }
  const start = performance.now();
  pending = requestAnimationFrame(observe);
  await wait(1500);
  cancelAnimationFrame(pending);
  return 'BLOCKED: ' + JSON.stringify({ event, screens: screenCount, onScreen,
    visibility: document.visibilityState, nativeCallbacks: callbacks, probeMs: Math.round(performance.now() - start) });
}
if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'BLOCKED: reduced motion is enabled';

// Keep the plot in view; sample the native frame clock without taking snapshots.
const openingDeadline = performance.now() + 5000;
while (!button('Details') && performance.now() < openingDeadline) await nextFrame();
if (!button('Details')) throw Error('Opening collision did not settle');
const plot = document.querySelector('.stage > svg');
plot.scrollIntoView({ block: 'center' });
plot.focus({ preventScroll: true });
let interrupted = false;
window.addEventListener('blur', () => { interrupted = true; }, { once: true });
document.addEventListener('visibilitychange', () => { interrupted = true; }, { once: true });
const bounds = plot.getBoundingClientRect();
const x = bounds.left + bounds.width * .4, y = bounds.top + bounds.height * .45;
const mouse = (name, dx) => window.webkit.messageHandlers[name].postMessage({ x: x + dx, y });
const durations = {};
let last = await nextFrame();
async function sample(phase, ms, input) {
  const start = last;
  const intervals = durations[phase] ??= [];
  do {
    if (interrupted || document.hidden) throw Error('Window lost foreground; discard timing');
    input?.(Math.min(1, (last - start) / ms));
    const now = await nextFrame();
    intervals.push(now - last);
    last = now;
  } while (last - start < ms);
}
await sample('idle', 1000);
button('Play sequence').click();
const events = new Set();
await sample('sequence', 6100, () => events.add(document.querySelector('.identity').textContent.split('Event ')[1]));
if (events.size < 3 || !button('Pause sequence')) throw Error('Sequence did not reach three events');
button('Pause sequence').click();
await nextFrame();
button('Details').click();
await nextFrame();
button('Replay settings').click();
await nextFrame();
plot.focus({ preventScroll: true });
const axis = plot.querySelector('.axis line');
for (let run = 0; run < 3; run++) {
  plot.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  const before = axis.getAttribute('x2');
  mouse('press', 0);
  await sample('orbitAndReplay', 900, t => mouse('move', 120 * Math.sin(t * Math.PI / 2)));
  mouse('release', 120);
  if (axis.getAttribute('x2') === before || !plot.querySelector('.beam-approach') || !button('Pause replay')) {
    throw Error('Orbit and replay did not overlap');
  }
  const face = button('Reset camera');
  face.click();
  await sample('faceAndReplay', 400);
  if (!button('Pause replay')) throw Error('Camera reset interrupted collision playback');
  await sample('replay', 2450);
  if (!plot.querySelector('.muon-label') || !plot.querySelector('.angle-note') || !button('Next collision')) throw Error('Replay did not finish facing the pair');
  button('Reset camera').click();
  await sample('reset', 400);
}
if (interrupted) throw Error('Window lost foreground; discard timing');
const summary = {};
for (const [phase, intervals] of Object.entries(durations)) {
  const ordered = [...intervals].sort((a, b) => a - b);
  const quantile = p => ordered[Math.ceil(ordered.length * p) - 1];
  summary[phase] = { n: ordered.length, medianMs: quantile(.5), p95Ms: quantile(.95),
    maxMs: quantile(1), gapsOver50Ms: ordered.filter(n => n > 50).length };
}
return JSON.stringify({ event, sequence: [...events], viewport: [innerWidth, innerHeight], clock: 'native rAF', summary });
