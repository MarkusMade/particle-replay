// Loaded only in the isolated test WebView, before the actual production entry.
window.testErrors = [];
window.testRequests = [];
window.testLoadingSeen = false;
let frames = 0;
const pendingFrames = new Map();
let sequence = 0;
const nativeFrame = window.requestAnimationFrame.bind(window);
const nativeCancel = window.cancelAnimationFrame.bind(window);
// A headless macOS session can mark ordered windows as hidden and never issue
// a display frame. In that case explicitly drive the app's callbacks in tests.
window.requestAnimationFrame = callback => {
  if (!document.hidden) return nativeFrame(time => { frames++; callback(time); });
  const id = --sequence;
  window.frameRequestedAt = performance.now();
  pendingFrames.set(id, callback);
  return id;
};
window.cancelAnimationFrame = id => {
  if (id < 0) pendingFrames.delete(id);
  else nativeCancel(id);
};
window.stepHiddenFrame = time => {
  const queue = [...pendingFrames.values()];
  pendingFrames.clear();
  for (const callback of queue) { frames++; callback(time); }
  return queue.length;
};
window.frameCount = () => frames;
window.pendingHiddenFrames = () => pendingFrames.size;
new MutationObserver(() => {
  if (document.querySelector('[role=status]')?.textContent.includes('Loading')) {
    window.testLoadingSeen = true;
  }
}).observe(document, { childList: true, subtree: true });
addEventListener('error', event => {
  const resource = event.target?.getAttribute?.('href') ?? event.target?.getAttribute?.('src');
  testErrors.push(event.message || `Resource error: ${resource ?? event.target?.nodeName}`);
}, true);
addEventListener('unhandledrejection', event => testErrors.push(String(event.reason)));
addEventListener('securitypolicyviolation', event => testErrors.push(`Blocked by CSP: ${event.effectiveDirective}`));
const reportError = console.error.bind(console);
console.error = (...args) => { testErrors.push(args.join(' ')); reportError(...args); };
const localFetch = window.fetch.bind(window);
let failedOnce = false;
let delayedManifest = false;
window.fetch = async (input, init) => {
  const url = new URL(input, location.href);
  testRequests.push(url.href);
  if (url.origin !== location.origin) throw Error('External data request');
  if (init?.mode !== 'same-origin' || init.credentials !== 'omit' || init.redirect !== 'error') {
    throw Error('Unexpected data request policy');
  }
  if (testScenario === 'first-play' && url.pathname.endsWith('/manifest.json')) {
    // Hold the first load long enough to inspect the transient player state.
    await new Promise(resolve => { window.releaseManifest = resolve; });
  }
  if (testScenario === 'moments-still' && url.pathname.endsWith('/manifest.json') && !delayedManifest) {
    delayedManifest = true;
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  if (['sequence', 'sequence-phone', 'continue', 'continue-still', 'moments', 'moments-still', 'guide-phone'].includes(testScenario) &&
      url.pathname.endsWith('/events-03.json') && !failedOnce) {
    failedOnce = true;
    return new Response(null, { status: 503 });
  }
  if (['tracks-retry', 'guide-narrow'].includes(testScenario) && url.pathname.endsWith('/four-muon.json') && !failedOnce) {
    failedOnce = true;
    return new Response(null, { status: 503 });
  }
  if (url.pathname.endsWith('/starter.json')) {
    // Controlled failure/empty tests; no synthetic event enters the UI.
    if (testScenario === 'empty' && !failedOnce) {
      failedOnce = true;
      return new Response('[]');
    }
    if (testScenario === 'retry' && !failedOnce) {
      failedOnce = true;
      return new Response(null, { status: 503 });
    }
    if (testScenario === 'retry') await new Promise(resolve => setTimeout(resolve, 120));
  }
  return localFetch(input, init);
};
if (['mobile', 'tracks-phone', 'sequence-phone', 'continue-still', 'moments-still', 'large-text-still'].includes(testScenario)) {
  const original = window.matchMedia.bind(window);
  window.matchMedia = query => original(query === '(prefers-reduced-motion: reduce)' ? 'all' : query);
}
