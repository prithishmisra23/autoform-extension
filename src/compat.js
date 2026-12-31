/* FormPilot — cross-browser shim (no-op in Chrome, Edge, Brave, Opera, Vivaldi).

   Chromium browsers expose the promise-based extension API as `chrome.*`.
   Firefox exposes the same promise API as `browser.*`; its `chrome.*` namespace
   is callback-based, so the code in this extension would break there.
   On Firefox we point `chrome` at `browser`, and everything else just works. */
(function (g) {
  'use strict';
  var isFirefox = typeof g.browser !== 'undefined' && g.browser && g.browser.runtime &&
    typeof g.browser.runtime.getBrowserInfo === 'function';
  if (!isFirefox) return;
  try {
    Object.defineProperty(g, 'chrome', { value: g.browser, configurable: true, writable: true });
  } catch (e) {
    try { g.chrome = g.browser; } catch (e2) {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
