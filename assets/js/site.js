/* Merchant Navy career consultancy — shared site behaviour */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var y = $('[data-year]');
  if (y) y.textContent = new Date().getFullYear();

  /* ---------- Development only: press G to show the layout grid ---------- */
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
    var gridTool = document.createElement('script');
    gridTool.src = './assets/js/dev-grid.js';
    document.head.appendChild(gridTool);
  }

  /* ---------- One animation loop for the whole page: every script asks for its next frame here ---------- */
  var frameTasks = [], frameAsked = false;
  function runFrame(now) {
    var tasks = frameTasks;
    frameTasks = []; frameAsked = false;
    tasks.forEach(function (fn) { try { fn(now); } catch (e) { setTimeout(function () { throw e; }); } });
  }
  function frame(fn) {
    if (frameTasks.indexOf(fn) < 0) frameTasks.push(fn);
    if (!frameAsked) { frameAsked = true; requestAnimationFrame(runFrame); }
  }
  window.siteFrame = frame;

  /* ---------- Header: transparent over the hero, solid once scrolled ---------- */
  var header = $('[data-header]');
  var voyage = $('[data-voyage]');
  function onScroll() {
    // Transparent at the top; frosted navy with a gold hairline once the page scrolls.
    header.classList.toggle('is-solid', window.scrollY > 40);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Mobile menu ---------- */
  var toggle = $('.menu-toggle');
  var nav = $('#main-nav');
  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    if (open) header.classList.add('is-solid'); else onScroll();
  }
  toggle.addEventListener('click', function () {
    var open = toggle.getAttribute('aria-expanded') !== 'true';
    setMenu(open);
    if (open) { var a = $('a', nav); if (a) a.focus(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
  });
  window.addEventListener('resize', function () { if (window.innerWidth > 1080) setMenu(false); });

  /* ---------- Hero image fade-in ---------- */
  // The headline animates in with CSS; the photo fades in once it has loaded.
  var heroImg = $('.hero__media img');
  function heroLoaded() { heroImg.classList.add('is-loaded'); }
  if (heroImg) {
    if (heroImg.complete) heroLoaded();
    else { heroImg.addEventListener('load', heroLoaded); heroImg.addEventListener('error', heroLoaded); setTimeout(heroLoaded, 3000); }
  }

  /* ---------- Subtle reveal on scroll ---------- */
  var revealEls = $$('[data-reveal]');
  if (!reduced && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Voyage tour: cards and rail ---------- */
  if (voyage) {
    var vSteps = $$('[data-step]', voyage);
    var rail = $('.voyage__rail', voyage);
    var railLinks = $$('[data-rail]', voyage);
    var vTick = false, vBoxes = [], vCards = vSteps.map(function (s) { return $('.voyage__card', s); });
    var vState = vSteps.map(function () { return null; }), vActive = null;
    // Step positions are measured once (and on resize/load), so scrolling never forces a layout.
    function voyageMeasure() {
      var y = window.scrollY;
      vBoxes = vSteps.map(function (s) { var r = s.getBoundingClientRect(); return { top: r.top + y, bottom: r.bottom + y }; });
    }
    function voyageUpdate() {
      vTick = false;
      var y = window.scrollY, vh = window.innerHeight, mid = vh / 2, active = -1;
      vBoxes.forEach(function (b, i) {
        var top = b.top - y, bottom = b.bottom - y;
        var on = top < vh * 0.72 && bottom > vh * 0.28;
        if (vCards[i] && vState[i] !== on) { vState[i] = on; vCards[i].classList.toggle('is-active', on); }
        if (top <= mid && bottom > mid) active = i;
      });
      if (active === vActive) return;
      vActive = active;
      if (rail) rail.classList.toggle('is-on', railLinks.some(function (a) { return +a.getAttribute('data-rail') === active; }));
      railLinks.forEach(function (a) { a.classList.toggle('is-active', +a.getAttribute('data-rail') === active); });
    }
    window.addEventListener('scroll', function () { if (!vTick) { vTick = true; frame(voyageUpdate); } }, { passive: true });
    window.addEventListener('resize', function () { voyageMeasure(); voyageUpdate(); });
    window.addEventListener('load', function () { voyageMeasure(); voyageUpdate(); });
    voyageMeasure();
    voyageUpdate();

    /* Bridge ring: the hero view is a porthole into the 3D scene. Scrolling to the
       first tour stop opens it out to full screen. Geometry is shared with the
       3D scene through data attributes on the stage. */
    var stage = $('[data-voyage-stage]', voyage);
    var view = $('[data-voyage-view]', voyage);
    var ring = $('[data-bridge-ring]', voyage);
    var dial = $('[data-dial]', voyage);
    var geo = { cx: 0, cy: 0, r: 0, W: 0, H: 0 };
    if (dial) {
      var NS = 'http://www.w3.org/2000/svg', out = '';
      for (var d = 0; d < 360; d += 2) {
        var major = d % 10 === 0, a1 = (d - 90) * Math.PI / 180, r1 = 104.5, r2 = major ? 111 : 107.5;
        out += '<line class="tick' + (major ? ' tick--major' : '') + '" x1="' + (Math.cos(a1) * r1).toFixed(2) + '" y1="' + (Math.sin(a1) * r1).toFixed(2) + '" x2="' + (Math.cos(a1) * r2).toFixed(2) + '" y2="' + (Math.sin(a1) * r2).toFixed(2) + '"/>';
        if (major && d % 90 !== 0) out += '<text x="' + (Math.cos(a1) * 117).toFixed(2) + '" y="' + (Math.sin(a1) * 117).toFixed(2) + '" transform="rotate(' + d + ' ' + (Math.cos(a1) * 117).toFixed(2) + ' ' + (Math.sin(a1) * 117).toFixed(2) + ')">' + d + '</text>';
      }
      function arc(from, to, r) {
        var p0 = (from - 90) * Math.PI / 180, p1 = (to - 90) * Math.PI / 180;
        var x1 = Math.cos(p1) * r, y1 = Math.sin(p1) * r, t = p1 + Math.PI / 2;
        return '<path class="arc" d="M' + (Math.cos(p0) * r).toFixed(2) + ' ' + (Math.sin(p0) * r).toFixed(2) + 'A' + r + ' ' + r + ' 0 0 1 ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + '"/>' +
          '<path class="arc-head" d="M' + (x1 + Math.cos(t) * 3.2).toFixed(2) + ' ' + (y1 + Math.sin(t) * 3.2).toFixed(2) + 'L' + (x1 + Math.cos(t - 2.6) * 3).toFixed(2) + ' ' + (y1 + Math.sin(t - 2.6) * 3).toFixed(2) + 'L' + (x1 + Math.cos(t + 2.6) * 3).toFixed(2) + ' ' + (y1 + Math.sin(t + 2.6) * 3).toFixed(2) + 'Z"/>';
      }
      dial.innerHTML = out + arc(292, 338, 123) + arc(112, 158, 123);
    }
    var vSmooth = function (t) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
    function irisLayout() {
      var W = stage.clientWidth, H = stage.clientHeight, hh = header ? header.offsetHeight : 84;
      if (W >= 900) { geo.r = Math.min(H * 0.33, W * 0.2); geo.cx = W * 0.705; geo.cy = H * 0.52 + 10; }
      else { geo.r = Math.min(W * 0.37, H * 0.21); geo.cx = W / 2; geo.cy = hh + 30 + geo.r * 1.05; }
      geo.W = W; geo.H = H;
      var size = geo.r * 2.64;
      ring.style.width = ring.style.height = size + 'px';
      ring.style.left = (geo.cx - size / 2) + 'px'; ring.style.top = (geo.cy - size / 2) + 'px';
      voyage.style.setProperty('--iris-bottom', (geo.cy + geo.r * 1.32 + 18) + 'px');
      stage.dataset.irisX = (geo.cx / W).toFixed(4); stage.dataset.irisY = (geo.cy / H).toFixed(4);
      var s1 = vSteps[1];
      if (s1) { var r1 = s1.getBoundingClientRect(); irisEnd = Math.max(1, r1.top + window.scrollY + r1.height / 2 - window.innerHeight / 2); }
      irisLast = -1;
      irisUpdate();
    }
    var irisEnd = 1, irisLast = -1;
    function irisUpdate() {
      var p = Math.min(1, Math.max(0, window.scrollY / irisEnd));
      var e = vSmooth(p);
      if (Math.abs(e - irisLast) < 0.0005) return;          // nothing changed: no style writes
      irisLast = e;
      if (e >= 0.999) view.style.clipPath = 'none';
      else {
        var R = geo.r + (Math.hypot(geo.W, geo.H) - geo.r) * e;
        var x = geo.cx + (geo.W / 2 - geo.cx) * e, y = geo.cy + (geo.H / 2 - geo.cy) * e;
        view.style.clipPath = 'circle(' + R.toFixed(1) + 'px at ' + x.toFixed(1) + 'px ' + y.toFixed(1) + 'px)';
      }
      ring.style.opacity = Math.max(0, 1 - e * 2.4).toFixed(3);
      ring.style.transform = 'scale(' + (1 + e * 0.7).toFixed(3) + ')';
      ring.style.visibility = e > 0.45 ? 'hidden' : '';
      voyage.style.setProperty('--tour', vSmooth((p - 0.35) / 0.65).toFixed(3));
    }
    if (stage && view && ring) {
      irisLayout();
      var iTick = false;
      window.addEventListener('scroll', function () { if (!iTick) { iTick = true; frame(function () { iTick = false; irisUpdate(); }); } }, { passive: true });
      window.addEventListener('resize', irisLayout);
      window.addEventListener('load', irisLayout);
    }
  }

  /* ---------- Radar timeline: trace in when it scrolls into view ---------- */
  var radar = $('[data-radar]');
  if (radar) {
    if ('IntersectionObserver' in window && !reduced) {
      var rio = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { radar.classList.add('is-drawn'); rio.disconnect(); }
      }, { threshold: 0.35 });
      rio.observe(radar);
    } else radar.classList.add('is-drawn');
  }

  /* ---------- Course console: sliding tab highlight and counters ---------- */
  var consoleEl = $('[data-console]');
  if (consoleEl) {
    var COURSES = {
      deck: { len: [3, ' yrs'], marks: [60, '% PCM'], entry: 'After 12th' },
      engine: { len: [4, ' yrs'], marks: null, entry: 'After 12th' },
      eto: { len: [85, ' days'], marks: null, entry: 'Diploma or degree' },
      gp: { len: [6, ' mos'], marks: [40, '% in 10th'], entry: 'After 10th' }
    };
    var tabs = $$('[role="tab"]', consoleEl), glider = $('.console__glider', consoleEl);
    var lenEl = $('[data-stat="len"]', consoleEl), marksEl = $('[data-stat="marks"]', consoleEl), entryEl = $('[data-stat="entry"] [data-text]', consoleEl);
    function countTo(el, target, unit) {
      var num = $('[data-num]', el), u = $('[data-unit]', el);
      var run = el._run = (el._run || 0) + 1; /* a newer choice cancels an older count */
      if (target == null) { num.textContent = 'Ask institute'; u.textContent = ''; return; }
      u.textContent = unit;
      if (reduced) { num.textContent = target; return; }
      var t0 = performance.now(), dur = 900;
      (function step(now) {
        if (el._run !== run) return;
        var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        num.textContent = Math.round(target * e);
        if (k < 1) frame(step);
      })(t0);
    }
    function moveGlider(tab) {
      glider.style.width = tab.offsetWidth + 'px';
      glider.style.height = tab.offsetHeight + 'px';
      glider.style.transform = 'translate(' + tab.offsetLeft + 'px,' + tab.offsetTop + 'px)';
    }
    function select(tab, focus) {
      tabs.forEach(function (t) { var on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
      if (focus) tab.focus();
      moveGlider(tab);
      var c = COURSES[tab.getAttribute('data-course')];
      countTo(lenEl, c.len[0], c.len[1]);
      countTo(marksEl, c.marks ? c.marks[0] : null, c.marks ? c.marks[1] : '');
      entryEl.textContent = c.entry;
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (n) { e.preventDefault(); select(tabs[(i + n + tabs.length) % tabs.length], true); }
      });
    });
    var first = tabs[0];
    moveGlider(first);
    window.addEventListener('resize', function () { moveGlider($('[aria-selected="true"]', consoleEl)); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveGlider($('[aria-selected="true"]', consoleEl)); });
    if ('IntersectionObserver' in window) {
      var cio = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { select($('[aria-selected="true"]', consoleEl)); cio.disconnect(); }
      }, { threshold: 0.5 });
      cio.observe(consoleEl);
    } else select(first);
  }

  /* ---------- Gentle hero photo drift on inner pages ---------- */
  var heroPhoto = $('.page-hero__media img');
  if (heroPhoto && !reduced) {
    var pTick = false;
    function parallax() {
      pTick = false;
      var y = window.scrollY;
      if (y > window.innerHeight * 1.2) return;
      heroPhoto.style.transform = 'translate3d(0,' + (y * 0.15).toFixed(1) + 'px,0) scale(' + (1.06 + y * 0.00008).toFixed(4) + ')';
    }
    window.addEventListener('scroll', function () { if (!pTick) { pTick = true; frame(parallax); } }, { passive: true });
    parallax();
  }

  /* ---------- Press effect on iPhones: they only show :active when the page listens for touch ---------- */
  document.addEventListener('touchstart', function () {}, { passive: true });

  /* ---------- A button that shows how its own task is going: loading, success or error ---------- */
  var STATE_ICONS = {
    loading: '<path d="M10 2.5a7.5 7.5 0 1 1-7.5 7.5"/>',
    success: '<path d="M4 10.5 8.5 15 16 5.5"/>',
    error: '<path d="M5 5l10 10M15 5 5 15"/>'
  };
  function stateButton(btn) {
    var label = btn.innerHTML, live = document.createElement('span');
    live.className = 'sr-only';
    live.setAttribute('role', 'status');
    btn.after(live);
    return function (state, text) {
      live.textContent = state ? text : '';
      if (!state) {
        btn.innerHTML = label; btn.style.minWidth = '';
        btn.removeAttribute('data-state'); btn.removeAttribute('aria-disabled');
        return;
      }
      btn.style.minWidth = btn.offsetWidth + 'px';   // so it never gets narrower while the words change
      btn.innerHTML = '<span class="btn__state" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + STATE_ICONS[state] + '</svg></span>' + esc(text);
      btn.setAttribute('data-state', state);
      // Not "disabled": that would throw keyboard users off the button
      if (state === 'error') btn.removeAttribute('aria-disabled'); else btn.setAttribute('aria-disabled', 'true');
    };
  }

  /* ---------- Shared form helpers ---------- */
  function setError(el, msg) {
    var err = document.getElementById(el.id + '-error');
    if (msg) {
      el.setAttribute('aria-invalid', 'true');
      if (err) { err.textContent = msg; err.hidden = false; }
    } else {
      el.removeAttribute('aria-invalid');
      if (err) { err.textContent = ''; err.hidden = true; }
    }
  }
  function validateAll(form, rules, summary) {
    var errors = [];
    Object.keys(rules).forEach(function (name) {
      var el = form.elements[name];
      if (!el || el.closest('[hidden]')) { if (el) setError(el, null); return; }
      var res = rules[name](el.type === 'checkbox' ? el.checked : el.value.trim(), el);
      setError(el, res === true ? null : res);
      if (res !== true) errors.push({ id: el.id, msg: res });
    });
    if (summary) {
      if (errors.length) {
        $('ul', summary).innerHTML = errors.map(function (e) { return '<li><a href="#' + e.id + '">' + esc(e.msg) + '</a></li>'; }).join('');
        summary.hidden = false;
        if (errors.length > 1) summary.focus(); else document.getElementById(errors[0].id).focus();
      } else summary.hidden = true;
    } else if (errors.length) document.getElementById(errors[0].id).focus();
    return errors.length === 0;
  }
  function liveValidate(form, rules) {
    form.addEventListener('focusout', function (e) {
      var el = e.target, r = rules[el.name];
      if (!r || el.type === 'checkbox') return;
      if (el.value.trim() !== '' || el.hasAttribute('aria-invalid')) {
        var res = r(el.value.trim(), el); setError(el, res === true ? null : res);
      }
    });
    form.addEventListener('input', function (e) {
      var el = e.target, r = rules[el.name];
      if (r && el.hasAttribute('aria-invalid')) { var res = r(el.type === 'checkbox' ? el.checked : el.value.trim(), el); setError(el, res === true ? null : res); }
    });
    form.addEventListener('change', function (e) {
      var el = e.target, r = rules[el.name];
      if (r && el.type === 'checkbox' && el.hasAttribute('aria-invalid')) { var res = r(el.checked, el); setError(el, res === true ? null : res); }
    });
    $$('[data-summary] a').forEach(function () {});
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('.error-summary a');
    if (!a) return;
    e.preventDefault();
    var t = document.getElementById(a.getAttribute('href').slice(1));
    if (t) t.focus();
  });
  var PHONE_RE = /^(\+?91)?[6-9]\d{9}$/;
  function phoneOk(v) { return PHONE_RE.test(v.replace(/[\s-]/g, '')); }
  var whatsapp = document.body.getAttribute('data-whatsapp') || '';

  /* ---------- WhatsApp buttons (only rendered once a number is configured) ---------- */
  $$('[data-whatsapp-link]').forEach(function (a) {
    if (!whatsapp) return;
    a.href = 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(a.getAttribute('data-whatsapp-link') || 'Hello, I would like Merchant Navy career guidance.');
    a.target = '_blank'; a.rel = 'noopener';
  });

  /* ---------- Enquiry forms ----------
     Every form with [data-enquiry-form] is validated here. Submissions are sent
     to window.SITE_FORMS.endpoint (see assets/js/form-config.js). While no
     endpoint is set, nothing is sent and the visitor is told so honestly. */
  var RULES = {
    name: function (v) { return v.length >= 2 || 'Enter your full name.'; },
    phone: function (v) { return phoneOk(v) || 'Enter a 10-digit mobile number, for example 98765 43210.'; },
    email: function (v, el) {
      if (v === '') return el.required ? 'Enter your email address.' : true;
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || 'Enter an email address like name@example.com.';
    },
    education: function (v) { return !!v || 'Choose your current education level.'; },
    course: function (v) { return !!v || 'Choose a course, or "Not sure yet".'; },
    city: function (v) { return v.length >= 2 || 'Enter your city or state.'; },
    year: function (v) {
      var n = +v, now = new Date().getFullYear();
      return (/^\d{4}$/.test(v) && n >= now - 15 && n <= now + 4) || 'Enter a 4-digit year, for example ' + now + '.';
    },
    consent: function (v) { return v === true || 'Tick the box so we can contact you.'; }
  };
  var cfg = window.SITE_FORMS || {};
  var params = new URLSearchParams(location.search);
  $$('[data-enquiry-form]').forEach(function (form) {
    var rules = {};
    Object.keys(RULES).forEach(function (k) {
      var el = form.elements[k];
      if (el && el.type !== 'hidden' && (el.required || k === 'email')) rules[k] = RULES[k];
    });
    var pre = params.get('course');
    if (pre && form.elements.course && form.elements.course.tagName === 'SELECT' && form.elements.course.querySelector('option[value="' + pre + '"]')) form.elements.course.value = pre;
    liveValidate(form, rules);
    var summary = $('.error-summary', form);
    var success = form.nextElementSibling && form.nextElementSibling.hasAttribute('data-form-success') ? form.nextElementSibling : null;
    var show = stateButton($('[type="submit"]', form)), busy = false;
    form.addEventListener('input', function () { if (!busy) show(null); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      show(null);
      if (!validateAll(form, rules, summary)) return;
      var data = { form: form.getAttribute('data-enquiry-form'), page: location.pathname, submitted: new Date().toISOString() };
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name) return;
        data[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
      });
      busy = true;
      show('loading', 'Sending…');
      // The button shows the result for a moment, then the full message opens
      function done(sent) {
        if (sent) show('success', 'Sent'); else show('error', 'Not sent');
        setTimeout(function () {
          busy = false;
          if (!success) return;
          show(null);
          $('[data-form-offline]', success).hidden = sent;
          $('[data-form-sent]', success).hidden = !sent;
          form.hidden = true; success.hidden = false; success.focus();
        }, 900);
      }
      if (!cfg.endpoint) { setTimeout(function () { done(false); }, reduced ? 50 : 500); return; }
      var headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
      Object.keys(cfg.headers || {}).forEach(function (h) { headers[h] = cfg.headers[h]; });
      fetch(cfg.endpoint, { method: 'POST', headers: headers, body: JSON.stringify(data) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); done(true); })
        .catch(function () {
          busy = false;
          show('error', 'Not sent. Try again');
          $('ul', summary).innerHTML = '<li>Sorry, your message could not be sent. Please try again, or contact us by phone or email.</li>';
          // Leave the button's error in view for a moment, unless they are already trying again
          setTimeout(function () { if (!busy) { summary.hidden = false; summary.focus(); } }, 900);
        });
    });
    if (success) {
      var again = $('[data-form-again]', success);
      if (again) again.addEventListener('click', function () {
        form.reset(); success.hidden = true; form.hidden = false;
        var first = form.querySelector('input:not([type=hidden]), select, textarea'); if (first) first.focus();
      });
    }
  });

  /* ---------- Navigation dropdowns ---------- */
  $$('.sub-toggle').forEach(function (t) {
    var li = t.parentElement;
    function set(open) { t.setAttribute('aria-expanded', String(open)); li.classList.toggle('is-open', open); }
    t.addEventListener('click', function (e) { e.stopPropagation(); set(t.getAttribute('aria-expanded') !== 'true'); });
    li.addEventListener('keydown', function (e) { if (e.key === 'Escape') { set(false); t.focus(); } });
    li.addEventListener('focusout', function (e) { if (!li.contains(e.relatedTarget)) set(false); });
    document.addEventListener('click', function (e) { if (!li.contains(e.target)) set(false); });
  });

  /* ---------- Course directory filter ---------- */
  var grid = $('[data-course-grid]');
  if (grid) {
    var status = $('[data-filter-status]');
    $$('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-filter'), shown = 0;
        $$('[data-filter]').forEach(function (o) { var on = o === b; o.classList.toggle('is-active', on); o.setAttribute('aria-pressed', String(on)); });
        $$('.course-card', grid).forEach(function (c) {
          var show = f === 'all' || c.getAttribute('data-dept') === f;
          c.hidden = !show;
          if (show) { shown++; c.classList.remove('is-in'); void c.offsetWidth; c.classList.add('is-in'); }
        });
        if (status) status.textContent = shown + (shown === 1 ? ' course' : ' courses') + ' shown';
      });
    });
  }

  /* ---------- Text search for institutes and FAQs ---------- */
  function searchable(input, items, empty) {
    if (!input) return;
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase(), n = 0;
      if (q.length > 3) q = q.replace(/s$/, '');   // "fees" also finds "fee"
      items.forEach(function (it) { var ok = !q || it.textContent.toLowerCase().indexOf(q) > -1; it.hidden = !ok; if (ok) n++; });
      if (empty) empty.hidden = n > 0;
      // FAQs page: a topic with no match left goes away too
      $$('[data-faq-set]').forEach(function (s) { s.hidden = !$('[data-faq]:not([hidden])', s); });
    });
  }
  searchable($('[data-inst-search]'), $$('[data-inst]'), $('[data-inst-empty]'));
  searchable($('[data-faq-search]'), $$('[data-faq]'), $('[data-faq-empty]'));
  // Picking a topic clears an old search first, so the topic is there to go to
  $$('.faq-topics a').forEach(function (a) {
    a.addEventListener('click', function () {
      var input = $('[data-faq-search]');
      if (input.value) { input.value = ''; input.dispatchEvent(new Event('input')); }
    });
  });

  /* ---------- Smooth accordion open/close ---------- */
  if (!reduced) {
    $$('details.acc').forEach(function (d) {
      var sum = $('summary', d), body = $('.acc__body', d);
      sum.addEventListener('click', function (e) {
        e.preventDefault();
        if (d.open) {
          body.style.height = body.scrollHeight + 'px';
          frame(function () { body.style.height = '0px'; });
          body.addEventListener('transitionend', function te() { body.removeEventListener('transitionend', te); d.open = false; body.style.height = ''; });
        } else {
          d.open = true; body.style.height = '0px';
          frame(function () { body.style.height = body.scrollHeight + 'px'; });
          body.addEventListener('transitionend', function te() { body.removeEventListener('transitionend', te); body.style.height = ''; });
        }
      });
    });
  }

  /* ---------- Home intro: ship sailing in (once per session) ---------- */
  var intro = $('#intro');
  if (intro && document.documentElement.classList.contains('has-intro')) {
    try { sessionStorage.setItem('introSeen', '1'); } catch (e) {}
    var introDone = false;
    var endIntro = function (faded) {
      if (introDone) return;
      introDone = true;
      document.removeEventListener('keydown', onIntroKey);
      var cleanUp = function () {
        intro.remove();
        document.documentElement.classList.remove('has-intro');
      };
      if (faded === true) { cleanUp(); return; }
      intro.classList.add('is-leaving');
      setTimeout(cleanUp, 550);
    };
    var onIntroKey = function (e) { if (e.key === 'Escape') endIntro(); };
    document.addEventListener('keydown', onIntroKey);
    $('[data-intro-skip]', intro).addEventListener('click', function () { endIntro(); });
    // The CSS fades it out by itself at ~5.6s; remove it from the page afterwards.
    setTimeout(function () { endIntro(true); }, 5650);
  } else if (intro) {
    intro.remove();
  }

  /* ---------- Video pop-up (lightbox) opened from a poster image ---------- */
  var vbox = null;
  function openVideo(src, poster, label) {
    if (!vbox) {
      vbox = document.createElement('dialog');
      vbox.className = 'video-pop';
      vbox.innerHTML = '<div class="video-pop__frame"><button class="video-pop__close" type="button" aria-label="Close video">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>' +
        '<video controls playsinline></video></div>';
      document.body.appendChild(vbox);
      var close = function () { vbox.close(); };
      $('.video-pop__close', vbox).addEventListener('click', close);
      // Click on the dark backdrop (outside the frame) closes it.
      vbox.addEventListener('click', function (e) { if (e.target === vbox) close(); });
      vbox.addEventListener('close', function () {
        var v = $('video', vbox);
        v.pause(); v.removeAttribute('src'); v.load();
        document.body.classList.remove('video-open');
      });
    }
    var v = $('video', vbox);
    v.src = src;
    if (poster) v.poster = poster;
    v.setAttribute('aria-label', label);
    vbox.setAttribute('aria-label', label);
    document.body.classList.add('video-open');
    if (vbox.showModal) vbox.showModal(); else vbox.setAttribute('open', '');
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }

  $$('[data-video]').forEach(function (box) {
    var btn = $('.about-row__play', box);
    if (!btn) return;
    function go() {
      var img = $('img', box);
      openVideo(box.getAttribute('data-video'), img && (img.currentSrc || img.src),
        btn.getAttribute('aria-label').replace(/^Play /, ''));
    }
    btn.addEventListener('click', go);
    // Clicking anywhere on the picture opens it too, except the career-paths link.
    box.addEventListener('click', function (e) {
      if (!e.target.closest('a, button')) go();
    });
  });

  /* ---------- Route line and timeline draw as they scroll into view ----------
     The six steps also hold still: the section stays on the screen while scrolling sails the route
     from step 1 to step 6, then the page moves on. Scrolling back plays it backward.
     On screens too short for the heading and all steps together, the section scrolls as normal. */
  $$('[data-route], [data-timeline]').forEach(function (el) {
    if (reduced) { el.style.setProperty('--p', 1); return; }
    var tick = false, held = false, run = 0;
    var section = el.hasAttribute('data-route') && el.closest('.section--route'), hold;
    if (section) {
      hold = document.createElement('div');
      hold.className = 'route-hold';
      section.before(hold);
      hold.append(section);
    }
    function fits() { return el.getBoundingClientRect().bottom - section.getBoundingClientRect().top <= window.innerHeight - 12; }
    function measure() {
      if (!section) return;
      hold.classList.add('is-held');
      hold.classList.remove('is-tight');
      held = fits();
      if (!held) { hold.classList.add('is-tight'); held = fits(); }
      if (!held) hold.classList.remove('is-held', 'is-tight');
      run = held ? Math.round(window.innerHeight * 1.3) : 0;
      hold.style.height = held ? section.offsetHeight + run + 'px' : '';
      upd();
    }
    function upd() {
      tick = false;
      var p, vh = window.innerHeight;
      if (held) {
        /* A short rest before the ship leaves and after it arrives */
        p = (-hold.getBoundingClientRect().top / run - 0.05) / 0.8;
      } else {
        var r = el.getBoundingClientRect();
        p = (vh * 0.8 - r.top) / (r.height + vh * 0.2);
      }
      el.style.setProperty('--p', Math.min(1, Math.max(0, p)).toFixed(3));
    }
    window.addEventListener('scroll', function () { if (!tick) { tick = true; frame(upd); } }, { passive: true });
    if (!section) { upd(); return; }
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    /* Reaching a button below the edge with the keyboard goes to the end of the hold, where it shows */
    section.addEventListener('focusin', function (e) {
      if (held && e.target.getBoundingClientRect().bottom > window.innerHeight) window.scrollTo({ top: hold.getBoundingClientRect().bottom + window.scrollY - window.innerHeight, behavior: 'instant' });
    });
    measure();
  });

  /* ---------- Slideshows ----------
     Slides sit in a native scroll-snap track, so swipe, trackpad and keyboard
     scrolling work even without this script. With a mouse on a wide screen, photo slides lie on
     top of each other instead, and the next photo sweeps in along its curved edge. */
  $$('[data-slides]').forEach(function (box) {
    var track = $('[data-slides-track]', box), slides = $$('.slide', track);
    var way = $('.slides__way', box), dots = $$('.slides__way button', box);
    var play = $('[data-slides-play]', box), count = $('.slides__count', box);
    var now = -1, timer = null, wait = +box.getAttribute('data-slides') || 0;
    var held = false, inView = false, stopped = reduced || !wait;
    var roomy = window.matchMedia('(min-width: 901px) and (hover: hover)'), stacked = false, settle = null;
    function layout() {
      stacked = roomy.matches && !reduced && !box.classList.contains('slides--ships');
      box.classList.toggle('is-stacked', stacked);
      if (!stacked) { rest(); track.scrollTo({ left: Math.max(0, now) * track.clientWidth, behavior: 'auto' }); }
    }
    function rest() {
      clearTimeout(settle);
      box.classList.remove('is-moving');
      slides.forEach(function (s) { s.classList.remove('is-leaving'); });
    }
    function sweep(i, way) {
      if (i === now) return;
      rest();
      void box.offsetWidth;                       /* start the sweep again, also after quick clicks */
      slides[now].classList.add('is-leaving');
      box.style.setProperty('--way', way);
      box.classList.add('is-moving');
      mark(i);
      settle = setTimeout(rest, 1000);
    }
    function mark(i) {
      if (i === now) return;
      now = i;
      slides.forEach(function (s, n) { s.classList.toggle('is-current', n === i); });
      dots.forEach(function (d, n) {
        d.classList.toggle('is-past', n < i);
        if (n === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
      });
      if (way) way.style.setProperty('--p', slides.length > 1 ? i / (slides.length - 1) : 0);
      if (count) count.textContent = (i + 1) + ' / ' + slides.length;
    }
    function go(i) {
      var way = i < now ? -1 : 1;
      i = (i + slides.length) % slides.length;
      if (stacked) { sweep(i, way); return; }
      track.scrollTo({ left: i * track.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
    }
    function run() {
      clearInterval(timer); timer = null;
      box.classList.toggle('is-paused', stopped);
      if (play) play.setAttribute('aria-label', stopped ? 'Play slideshow' : 'Pause slideshow');
      if (!stopped && !held && inView) timer = setInterval(function () { go(now + 1); }, wait);
    }
    var sTick = false;
    track.addEventListener('scroll', function () {
      if (sTick) return;
      sTick = true;
      frame(function () { sTick = false; if (!stacked) mark(Math.round(track.scrollLeft / Math.max(1, track.clientWidth))); });
    }, { passive: true });
    window.addEventListener('resize', function () { if (!stacked) track.scrollTo({ left: now * track.clientWidth, behavior: 'auto' }); });
    roomy.addEventListener('change', layout);
    // Any deliberate move stops the automatic slideshow for good.
    function manual(i) { stopped = true; run(); go(i); }
    dots.forEach(function (d, n) { d.addEventListener('click', function () { manual(n); }); });
    $$('[data-slides-step]', box).forEach(function (b) { b.addEventListener('click', function () { manual(now + (+b.getAttribute('data-slides-step'))); }); });
    track.addEventListener('keydown', function (e) {
      if (e.target !== track || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault(); manual(now + (e.key === 'ArrowRight' ? 1 : -1));
    });
    track.addEventListener('touchstart', function () { stopped = true; run(); }, { passive: true });
    if (play) { if (!wait) play.hidden = true; play.addEventListener('click', function () { stopped = !stopped; run(); }); }
    box.addEventListener('mouseenter', function () { held = true; run(); });
    box.addEventListener('mouseleave', function () { held = false; run(); });
    box.addEventListener('focusin', function () { held = true; run(); });
    box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) { held = false; run(); } });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { inView = en[0].isIntersecting; run(); }, { threshold: 0.4 }).observe(box);
    mark(0); layout(); run();
  });

  /* ---------- Tabs (all panels stay visible if this script does not run) ---------- */
  $$('[data-tabs]').forEach(function (box) {
    var tabs = $$('[role="tab"]', box);
    function pick(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      box.dispatchEvent(new CustomEvent('tabchange', { detail: tabs.indexOf(tab) }));
      if (focus) tab.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t); });
      t.addEventListener('keydown', function (e) {
        var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (n === undefined) return;
        e.preventDefault(); pick(tabs[(n + tabs.length) % tabs.length], true);
      });
    });
    function fromHash() {
      var id = location.hash.slice(1);
      var hit = tabs.filter(function (t) { return id && t.getAttribute('aria-controls') === id; })[0];
      if (hit) { pick(hit); document.getElementById(id).scrollIntoView({ block: 'center' }); }
      return !!hit;
    }
    if (!fromHash()) pick(tabs[0]);
    window.addEventListener('hashchange', fromHash);
  });

  /* ---------- 3D ship on the home page ----------
     The 3D files are large, so they load only when needed: by themselves on a computer when the
     section comes near, and after a tap on phones, on slow or data-saving connections and with
     reduced motion. Until then, and if 3D cannot run, the picture and all the text are there. */
  $$('[data-ship-view]').forEach(function (box) {
    var net = navigator.connection || {}, asked = false;
    function load() {
      if (asked) return;
      asked = true;
      box.classList.add('is-loading');
      // The scene is in the page as plain text (tools/build.py), so it also runs when the page is opened from a folder
      var run = document.createElement('script');
      run.type = 'module';
      run.textContent = $('[data-ship-code]').textContent;
      run.onerror = function () { box.classList.add('no-3d'); };
      document.body.appendChild(run);
    }
    // The light line above the places slides to the one that is picked
    box.addEventListener('tabchange', function (e) { box.style.setProperty('--i', e.detail); });
    var go = $('[data-ship-start]', box);
    go.hidden = false;
    go.addEventListener('click', load);
    var easy = window.matchMedia('(min-width: 901px) and (hover: hover)').matches && !reduced && !net.saveData && !/2g|3g/.test(net.effectiveType || '');
    if (easy && 'IntersectionObserver' in window) {
      var near = new IntersectionObserver(function (en) { if (en[en.length - 1].isIntersecting) { near.disconnect(); load(); } }, { rootMargin: '400px 0px' });
      near.observe(box);
    }
  });

  /* ---------- Pathway finder ----------
     Compares what the visitor types with the entry criteria DGMA publishes for
     nautical courses (page checked 28 December 2026). It never says "eligible":
     the institute and the authority decide. Nothing is sent or stored. */
  var finder = $('[data-finder]');
  if (finder) {
    var fForm = $('form', finder), fOut = $('[data-finder-out]', finder), fStart = fOut.innerHTML, F = fForm.elements;
    var PUBLISHED = {
      dns: { name: 'DNS', file: 'dns.html', marks: 60, eng: 50, min: 17, max: 21, pcm: true, extra: 'You also need the IMU-CET test and a company sponsor.' },
      bsc: { name: 'B.Sc. Nautical Science', file: 'bsc-nautical-science.html', marks: 60, eng: 50, min: 17, max: 25, pcm: true, extra: 'You also need the IMU-CET test.' },
      gp: { name: 'GP Rating', file: 'gp-rating.html', marks: 40, eng: 40, min: 17, max: 25, extra: 'The institute chooses its students.' }
    };
    var OTHER = {
      btech: ['B.Tech Marine Engineering', 'btech-marine-engineering.html', 'A four-year degree after 12th with PCM. Ask for the current rules on marks, age and the test.'],
      ccmc: ['Catering (CCMC)', 'catering.html', 'A six-month maritime catering course. Confirm the current entry rules with the institute.'],
      eto: ['ETO course', 'eto.html', 'For electrical and electronics diplomas or degrees. Confirm that your exact branch and marks are accepted.'],
      gme: ['Graduate Marine Engineering (GME)', 'merchant-navy-after-engineering-or-diploma.html', 'A one-year course for engineering graduates, usually mechanical. Confirm accepted degrees, marks and age limits.'],
      dip: ['Pre-sea training for diploma holders', 'merchant-navy-after-engineering-or-diploma.html', 'A two-year course listed by DGMA. Ask which diplomas are accepted.']
    };
    var toggleBranch = function () {
      var tech = F.level.value === 'diploma' || F.level.value === 'degree';
      $('[data-finder-branch]', finder).hidden = !tech;
      $('[data-finder-marks]', finder).textContent = F.level.value === '12pcm' ? 'PCM average (%)' : 'Overall marks (%)';
    };
    F.level.addEventListener('change', toggleBranch); toggleBranch();
    var fRules = {
      level: function (v) { return !!v || 'Choose what you have completed.'; },
      age: function (v) { return (v !== '' && +v >= 10 && +v <= 70) || 'Enter your age in years.'; },
      marks: function (v) { return (v !== '' && +v >= 0 && +v <= 100) || 'Enter a number from 0 to 100.'; },
      english: function (v) { return (v !== '' && +v >= 0 && +v <= 100) || 'Enter a number from 0 to 100.'; },
      branch: function (v) { return !!v || 'Choose the closest branch.'; }
    };
    liveValidate(fForm, fRules);
    var item = function (name, file, badge, cls, text) {
      return '<li><div class="routes__top"><a href="./' + file + '">' + name + '</a><span class="badge' + cls + '">' + badge + '</span></div><p>' + text + '</p></li>';
    };
    var compare = function (r, me) {
      var gaps = [];
      if (me.age < r.min) gaps.push('the published minimum age is ' + r.min);
      if (me.age > r.max) gaps.push('the published upper age is ' + r.max);
      if (me.marks < r.marks) gaps.push('the published minimum is ' + r.marks + '% ' + (r.pcm ? 'in PCM' : 'overall'));
      if (me.eng < r.eng) gaps.push('the published minimum in English is ' + r.eng + '%');
      if (me.colour === 'yes') gaps.push('the published standard does not allow colour blindness');
      if (!gaps.length) return item(r.name, r.file, 'Worth discussing', '', 'Your marks and age are within the published limits. ' + r.extra);
      return item(r.name, r.file, 'Does not match yet', ' badge--no', 'From what you entered, ' + gaps.join(' and ') + '. Rules can change and some groups get easier limits, so ask us before you give up on it.');
    };
    fForm.addEventListener('submit', function (e) {
      e.preventDefault();
      // Never leave an earlier answer beside new errors.
      if (!validateAll(fForm, fRules)) { fOut.innerHTML = fStart; return; }
      var me = { level: F.level.value, age: +F.age.value, marks: +F.marks.value, eng: +F.english.value, colour: F.colour.value, branch: F.branch.value };
      var rows = [], also = function (k) { rows.push(item(OTHER[k][0], OTHER[k][1], 'Check the entry rules', ' badge--check', OTHER[k][2])); };
      if (me.level === '12pcm') { rows.push(compare(PUBLISHED.dns, me), compare(PUBLISHED.bsc, me)); also('btech'); rows.push(compare(PUBLISHED.gp, me)); also('ccmc'); }
      else if (me.level === '10' || me.level === '12') { rows.push(compare(PUBLISHED.gp, me)); also('ccmc'); }
      else {
        if (me.branch === 'elec') also('eto');
        if (me.branch === 'mech' && me.level === 'degree') also('gme');
        if (me.level === 'diploma' && me.branch !== 'other') also('dip');
        rows.push(compare(PUBLISHED.gp, me)); also('ccmc');
      }
      var tip = me.level === '12' ? '<p>DNS, B.Sc. Nautical Science and B.Tech Marine Engineering ask for Physics, Chemistry and Maths in 12th.</p>'
        : me.level === 'diploma' || me.level === 'degree' ? '<p>If you also passed 12th with PCM, choose that option to see the officer courses too.</p>' : '';
      if (me.colour === 'yes' || me.colour === 'unsure') tip += '<p>Get a colour vision test with an approved medical examiner before you pay any fee.</p>';
      fOut.innerHTML = '<h3>Courses to look at</h3><p>This is only a guide. The institute and the authority make the final decision.</p>' + tip +
        '<ul class="routes">' + rows.join('') + '</ul><a class="btn btn--navy btn--sm" style="margin-top:var(--s-24)" href="./contact.html">Talk to us about these</a>';
      fOut.focus({ preventScroll: true });
      if (window.innerWidth <= 900) fOut.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Glossary search ---------- */
  var gInput = $('[data-gloss-search]');
  if (gInput) {
    var groups = $$('.gloss'), gEmpty = $('[data-gloss-empty]');
    gInput.addEventListener('input', function () {
      var q = gInput.value.trim().toLowerCase(), any = false;
      groups.forEach(function (g) {
        var n = 0;
        $$('dl div', g).forEach(function (d) { var ok = !q || d.textContent.toLowerCase().indexOf(q) > -1; d.hidden = !ok; if (ok) n++; });
        g.hidden = !n; any = any || !!n;
      });
      gEmpty.hidden = any;
    });
  }

  /* ---------- Tables become labelled cards on phones ---------- */
  $$('table.compare').forEach(function (table) {
    var heads = $$('thead th', table).map(function (h) { return h.textContent.trim(); });
    table.setAttribute('role', 'table');
    $$('tr', table).forEach(function (row) {
      row.setAttribute('role', 'row');
      [].forEach.call(row.children, function (cell, i) {
        var isHead = cell.tagName === 'TH';
        cell.setAttribute('role', isHead ? (cell.scope === 'col' ? 'columnheader' : 'rowheader') : 'cell');
        if (!isHead && heads[i] && heads.length > 2) cell.setAttribute('data-label', heads[i]);
      });
    });
  });
})();
