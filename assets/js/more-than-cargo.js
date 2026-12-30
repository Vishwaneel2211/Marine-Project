/* "More than cargo" (more-than-cargo.html)
   1. Match: the visitor picks what they like and sees the team that fits. Nothing is saved or sent.
   2. Short videos open in a tall pop-up. 3. Share buttons.
   Without this script all the text shows, and the videos can be saved with their links. */
(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ---------- 1. Match ---------- */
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

  /* ---------- 2. Short videos ---------- */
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

  /* ---------- 3. Share: the phone's own share sheet, or WhatsApp with the link filled in ---------- */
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
