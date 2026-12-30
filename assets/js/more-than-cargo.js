/* "More than cargo": used on the home page and on more-than-cargo.html.
   1. Take one team away: each switch shows the same ship at night without that team.
      A still picture changes first; a short moving loop then starts on top of it when the connection allows.
   2. Match: the visitor picks what they like and sees the team that fits. Nothing is saved or sent.
   3. Short videos open in a tall pop-up. 4. Share buttons.
   Without this script all the text shows, and the videos can be saved with their links. */
(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var tall = window.matchMedia('(max-width: 900px)');
  var net = navigator.connection || {};
  var light = net.saveData || /2g|3g/.test(net.effectiveType || '');

  /* ---------- 1. Take one team away ---------- */
  $$('[data-away-box]').forEach(function (box) {
    var switches = $$('[data-away]', box), looks = $$('[data-look]', box), results = $$('[data-result]', box);
    var now = 'all', near = false, seen = false, folder = $('img', looks[0]).getAttribute('src').split('assets/img/')[0] + 'assets/video/away/';
    function look(name) { return looks.filter(function (l) { return l.getAttribute('data-look') === name; })[0]; }
    function still(name) { $('img', look(name)).loading = 'eager'; }

    function roll() {
      looks.forEach(function (l) {
        var v = $('video', l), mine = l.getAttribute('data-look') === now;
        if (!mine || !seen || calm.matches || light || document.hidden) { v.pause(); return; }
        var src = folder + (tall.matches ? 'tall-' : 'wide-') + now + '.mp4';
        if (v.getAttribute('src') !== src) { l.classList.remove('is-moving'); v.src = src; }
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      });
    }
    looks.forEach(function (l) { $('video', l).addEventListener('playing', function () { l.classList.add('is-moving'); }); });

    var timer;
    function show(name) {
      now = name;
      switches.forEach(function (s) { s.setAttribute('aria-checked', String(s.getAttribute('data-away') !== name)); });
      results.forEach(function (r) { r.hidden = r.getAttribute('data-result') !== name; });
      box.setAttribute('data-now', name);
      var next = look(name), pic = $('img', next);
      still(name);
      // The new picture fades in over the old one, so the sea never goes blank between them
      function swap() {
        if (now !== name) return;
        looks.forEach(function (l) { l.classList.toggle('is-under', l !== next && l.classList.contains('is-on')); l.classList.toggle('is-on', l === next); });
        clearTimeout(timer);
        timer = setTimeout(function () { looks.forEach(function (l) { l.classList.remove('is-under'); }); }, 900);
        roll();
      }
      if (pic.complete) swap(); else { pic.addEventListener('load', swap, { once: true }); pic.addEventListener('error', swap, { once: true }); }
    }
    switches.forEach(function (s) {
      s.addEventListener('click', function () { var name = s.getAttribute('data-away'); show(now === name ? 'all' : name); });
    });
    results.forEach(function (r) { r.hidden = r.getAttribute('data-result') !== 'all'; });
    box.classList.add('is-ready');

    if ('IntersectionObserver' in window) {
      // Close by: get the other pictures ready, so a switch answers at once
      var ready = new IntersectionObserver(function (en) {
        if (near || !en[en.length - 1].isIntersecting) return;
        near = true; ready.disconnect();
        looks.forEach(function (l) { still(l.getAttribute('data-look')); });
      }, { rootMargin: '600px 0px' });
      ready.observe(box);
      new IntersectionObserver(function (en) { seen = en[en.length - 1].isIntersecting; roll(); }, { threshold: 0.15 }).observe(box);
    }
    document.addEventListener('visibilitychange', roll);
    calm.addEventListener('change', roll);
    tall.addEventListener('change', roll);
  });

  /* ---------- 2. Match ---------- */
  var FITS = {
    lead: { deck: 2 }, maps: { deck: 2 }, calm: { deck: 1, engine: 1 }, physics: { engine: 1, deck: 1, electrical: 1 },
    fix: { engine: 2 }, hands: { engine: 1, electrical: 1, catering: 1 }, power: { electrical: 2 }, faults: { electrical: 1, engine: 1 },
    cook: { catering: 2 }, care: { catering: 1, deck: 1 }
  };
  $$('[data-match]').forEach(function (box) {
    var likes = $$('[data-like]', box), teams = $$('[data-team]', box), wait = $('[data-match-wait]', box), jump = $('[data-match-jump]', box);
    function update() {
      var picked = likes.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }), score = {}, why = {};
      picked.forEach(function (b) {
        var fits = FITS[b.getAttribute('data-like')];
        Object.keys(fits).forEach(function (t) { score[t] = (score[t] || 0) + fits[t]; (why[t] = why[t] || []).push(b.textContent.trim()); });
      });
      var top = Math.max.apply(null, [0].concat(Object.keys(score).map(function (t) { return score[t]; })));
      // Two teams can fit equally well: show both. More than two means there is no clear answer yet.
      var best = teams.filter(function (t) { return top && score[t.getAttribute('data-team')] === top; });
      var clear = best.length && best.length <= 2;
      teams.forEach(function (t) {
        var on = clear && best.indexOf(t) >= 0, p = $('[data-why]', t), list = why[t.getAttribute('data-team')];
        t.hidden = !on;
        p.hidden = !on;
        if (on) p.textContent = 'Because you picked: ' + list.map(function (w, i) { return i ? w.charAt(0).toLowerCase() + w.slice(1) : w; }).join(', ') + '.';
      });
      box.classList.toggle('is-pair', best.length === 2);
      wait.hidden = !!clear;
      // On a phone the answer is further down, so a small link to it stays in view
      jump.hidden = !clear;
      jump.textContent = clear ? 'Best match: ' + best.map(function (t) { return $('h3', t).textContent; }).join(' or ') : '';
      $('h3', wait).textContent = picked.length ? 'You could fit in many teams' : 'Your team shows here';
      $('p', wait).textContent = picked.length ? 'Pick one or two more things to see the best match.' : 'Pick at least one thing you like.';
    }
    likes.forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); update(); }); });
    update();
  });

  /* ---------- 3. Short videos ---------- */
  var pop;
  $$('[data-short]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!pop) {
        pop = document.createElement('dialog');
        pop.className = 'video-pop video-pop--tall';
        pop.innerHTML = '<div class="video-pop__frame"><button class="video-pop__close" type="button" aria-label="Close video"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button><video controls playsinline muted></video></div>';
        document.body.appendChild(pop);
        $('.video-pop__close', pop).addEventListener('click', function () { pop.close(); });
        pop.addEventListener('click', function (e) { if (e.target === pop) pop.close(); });
        pop.addEventListener('close', function () { var v = $('video', pop); v.pause(); v.removeAttribute('src'); v.load(); document.body.classList.remove('video-open'); });
      }
      var v = $('video', pop), name = $('.sr-only', b).textContent.replace(/^Play video: /, '');
      v.poster = $('img', b).currentSrc || $('img', b).src;
      v.src = b.getAttribute('data-short');
      v.setAttribute('aria-label', name); pop.setAttribute('aria-label', name);
      document.body.classList.add('video-open');
      pop.showModal();
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    });
  });

  /* ---------- 4. Share: the phone's own share sheet, or WhatsApp with the link filled in ---------- */
  $$('[data-share]').forEach(function (a) {
    var url = location.href.split('#')[0], words = 'More than cargo: what the Merchant Navy really is';
    a.href = 'https://wa.me/?text=' + encodeURIComponent(words + '\n' + url);
    a.addEventListener('click', function (e) {
      if (!navigator.share || !window.matchMedia('(pointer: coarse)').matches) return;
      e.preventDefault();
      navigator.share({ title: words, url: url }).catch(function () {});
    });
  });
})();
