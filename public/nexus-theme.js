// Light/dark theme for the migrated sites: keep the copies identical.
// Load in <head> without defer, so the theme is set before first paint.
// Follows the system setting until the visitor picks; the pick is kept in localStorage.
// With data-auto on the script tag, adds a toggle to the page's nav, or a floating one if it has no nav.
(function () {
  var KEY = 'theme', root = document.documentElement, script = document.currentScript;
  var system = window.matchMedia('(prefers-color-scheme: dark)');
  var ICONS = '<svg class="nx-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>' +
    '<svg class="nx-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>';

  function stored() {
    try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch (e) { return null; }
  }
  function tint() { // browser chrome colour
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', root.getAttribute('data-theme') === 'dark' ? '#0B1F44' : '#F8F7F2');
  }
  function set(theme) {
    if (root.getAttribute('data-theme') === theme) return;
    root.setAttribute('data-theme', theme);
    tint();
    document.dispatchEvent(new CustomEvent('nx-theme', { detail: theme }));
  }
  function apply() { set(stored() || (system.matches ? 'dark' : 'light')); }
  apply();
  system.addEventListener('change', apply);
  window.addEventListener('storage', apply);
  document.addEventListener('DOMContentLoaded', tint); // the meta tag can come after this script

  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-theme-toggle]')) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (err) { /* private mode: this page only */ }
    set(next);
  });

  if (script && script.hasAttribute('data-auto')) document.addEventListener('DOMContentLoaded', function () {
    if (document.querySelector('[data-theme-toggle]') || window.top !== window) return;
    var b = document.createElement('button'), nav = document.querySelector('.nav__inner');
    b.type = 'button'; b.className = 'nx-toggle'; b.innerHTML = ICONS;
    b.setAttribute('data-theme-toggle', ''); b.setAttribute('aria-label', 'Switch between light and dark');
    if (nav) nav.appendChild(b); else { b.className += ' nx-toggle--float'; document.body.appendChild(b); }
  });
})();
