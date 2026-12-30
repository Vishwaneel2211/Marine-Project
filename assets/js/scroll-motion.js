/* Home page: motion that follows the scroll position. Nothing here runs on a timer, so it all plays backward too.
   - Leaving the dark part (the first screen and the night ship), the background goes from dark to light.
   - The ship film moves slower than the page and the text moves with it.
   - "What we do, and why" stays in place for one screen of scrolling while its cards arrive.
   Only transform and opacity change. Normal scrolling is never touched.
   With reduced motion, or without this script, every section simply shows. */
(function () {
  'use strict';
  var root = document.documentElement;
  var hero = document.querySelector('.hero--home');
  var next = document.querySelector('.explore');
  var tell = next && next.querySelector('.tell');
  var stage = tell && tell.querySelector('.tell__stage');
  if (!hero || !stage) return;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var ask = window.siteFrame || window.requestAnimationFrame.bind(window);
  var film = hero.querySelector('.hero__media');
  var cards = Array.prototype.slice.call(tell.querySelectorAll('.tell__card'));
  var note = tell.querySelector('.tell__note');
  var on = false, tone, size = {}, shown = [], lastTone = '';

  function between(v, a, b) { return Math.min(1, Math.max(0, (v - a) / (b - a))); }
  function put(el, y, opacity) {
    el.style.transform = y ? 'translate3d(0,' + y.toFixed(1) + 'px,0)' : '';
    if (opacity !== undefined) el.style.opacity = opacity.toFixed(3);
  }

  function roomy() {
    var box = getComputedStyle(stage), last = stage.lastElementChild;
    return last.offsetTop + last.offsetHeight - stage.firstElementChild.offsetTop <= stage.clientHeight - parseFloat(box.paddingTop) - parseFloat(box.paddingBottom);
  }

  /* Read sizes only when the layout changes, never while scrolling */
  function measure() {
    if (!on) return;
    tell.classList.add('is-pinned');
    tell.classList.remove('is-compact');
    var fits = roomy();
    /* Short screen: use tighter spacing. Still too tall: show the section as normal, without the pin. */
    if (!fits) { tell.classList.add('is-compact'); fits = roomy(); }
    if (!fits) tell.classList.remove('is-pinned', 'is-compact');
    size = {
      hero: hero.offsetHeight,
      start: Math.max(0, next.getBoundingClientRect().top + window.scrollY - hero.offsetHeight),   /* the colour change begins one screen before the next section */
      pinned: fits,
      top: tell.getBoundingClientRect().top + window.scrollY,
      run: tell.offsetHeight - stage.offsetHeight,
      stacked: fits && cards.length > 1 && cards[0].offsetTop === cards[1].offsetTop && cards[0].offsetLeft === cards[1].offsetLeft
    };
    ask(update);
  }

  /* When each card arrives and leaves, as a share of the pinned scroll. Side by side they stay; on phones each takes the last one's place. */
  function times(i) {
    if (size.stacked) return [[-1, -1, 0.26, 0.31], [0.32, 0.4, 0.58, 0.63], [0.64, 0.72, 2, 3]][i];
    return [[-1, -1, 2, 3], [0.05, 0.22, 2, 3], [0.34, 0.52, 2, 3]][i];
  }

  function update() {
    if (!on) return;
    var y = Math.max(0, window.scrollY), p = y / size.hero, d = (y - size.start) / size.hero;

    /* 1. Dark to light. Between 37% and 49% light, neither text colour is clear enough, so those shades are skipped. */
    var q = between(d, 0.12, 0.88);
    var light = q < 0.5 ? q / 0.5 * 0.37 : 0.49 + (q - 0.5) / 0.5 * 0.51;
    if (d <= 1.1 || lastTone !== 'light') {
      tone.style.opacity = (1 - light).toFixed(3);
      var name = light < 0.45 ? 'dark' : light < 0.86 ? 'mid' : 'light';
      if (name !== lastTone) { tell.setAttribute('data-tone', name); lastTone = name; }
    }

    /* 2. The film moves slower than the page */
    if (p <= 1.1) {
      put(film, Math.min(y, size.hero) * 0.35);
    }

    /* 3. The pinned section */
    var t = size.pinned ? between(y, size.top, size.top + size.run) : 1;
    cards.forEach(function (card, i) {
      var k = size.pinned ? times(i) : [-1, -1, 2, 3];
      var come = between(t, k[0], k[1]), go = between(t, k[2], k[3]);
      if (k[0] < 0) come = 1;
      put(card, (1 - come) * 48 - go * 32, come * (1 - go));
      shown[i] = come * (1 - go) > 0.5;
      card.style.pointerEvents = shown[i] ? '' : 'none';
    });
    var last = size.pinned ? between(t, 0.74, 0.88) : 1;
    put(note, (1 - last) * 24, last);
  }
  function onScroll() { ask(update); }

  /* Reaching a hidden card with the keyboard scrolls to the point where it shows */
  function onFocus(e) {
    var i = cards.findIndex(function (c) { return c.contains(e.target); });
    if (i < 0 || !size.pinned || shown[i]) return;
    var k = times(i);
    window.scrollTo({ top: size.top + size.run * (k[1] < 0 ? 0 : k[1] + 0.01), behavior: 'instant' });
  }

  function start() {
    if (on || calm.matches) return;
    on = true;
    tone = document.createElement('div');
    tone.className = 'explore__tone';
    tone.setAttribute('aria-hidden', 'true');
    next.prepend(tone);
    root.classList.add('scroll-motion');
    lastTone = '';
    measure();
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure);
    tell.addEventListener('focusin', onFocus);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }
  function stop() {
    if (!on) return;
    on = false;
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', measure);
    tell.removeEventListener('focusin', onFocus);
    root.classList.remove('scroll-motion');
    tell.classList.remove('is-pinned', 'is-compact');
    tell.removeAttribute('data-tone');
    tone.remove();
    [film, note].concat(cards).forEach(function (el) { el.style.transform = el.style.opacity = el.style.pointerEvents = ''; });
  }
  calm.addEventListener('change', function () { if (calm.matches) stop(); else start(); });
  try { start(); } catch (e) { stop(); throw e; }
})();
