/* Development only. site.js loads this file on localhost and nowhere else.
   Press G to show or hide the layout grid. It reads the same CSS variables as the site. */
(function () {
  'use strict';
  var overlay;

  function draw() {
    var cols = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--grid-cols'), 10) || 12;
    var inner = overlay.firstChild;
    if (inner.childNodes.length === cols) return;
    inner.textContent = '';
    for (var i = 0; i < cols; i++) {
      var col = document.createElement('div');
      col.style.cssText = 'grid-column:auto;height:100%;background:rgba(255,0,90,.13);box-shadow:inset 1px 0 rgba(255,0,90,.55),inset -1px 0 rgba(255,0,90,.55)';
      inner.appendChild(col);
    }
  }

  function toggle() {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'dev-grid';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none';
      var inner = document.createElement('div');
      inner.className = 'container';
      inner.style.height = '100%';
      overlay.appendChild(inner);
      document.body.appendChild(overlay);
      window.addEventListener('resize', draw);
    } else {
      overlay.hidden = !overlay.hidden;
    }
    draw();
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'g' && e.key !== 'G') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    toggle();
  });
})();
