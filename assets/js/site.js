/* XYZ Maritime Careers — shared site behaviour */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var y = $('[data-year]');
  if (y) y.textContent = new Date().getFullYear();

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
  window.addEventListener('resize', function () { if (window.innerWidth > 1180) setMenu(false); });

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
    window.addEventListener('scroll', function () { if (!vTick) { vTick = true; requestAnimationFrame(voyageUpdate); } }, { passive: true });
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
      window.addEventListener('scroll', function () { if (!iTick) { iTick = true; requestAnimationFrame(function () { iTick = false; irisUpdate(); }); } }, { passive: true });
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
      engine: { len: [4, ' yrs'], marks: [60, '% PCM'], entry: 'After 12th' },
      eto: { len: [4, ' mos'], marks: null, entry: 'Graduates' },
      gp: { len: [6, ' mos'], marks: [40, '% in 10th'], entry: 'After 10th' }
    };
    var tabs = $$('[role="tab"]', consoleEl), glider = $('.console__glider', consoleEl);
    var lenEl = $('[data-stat="len"]', consoleEl), marksEl = $('[data-stat="marks"]', consoleEl), entryEl = $('[data-stat="entry"] [data-text]', consoleEl);
    function countTo(el, target, unit) {
      var num = $('[data-num]', el), u = $('[data-unit]', el);
      if (target == null) { num.textContent = 'Degree'; u.textContent = ''; return; }
      u.textContent = unit;
      if (reduced) { num.textContent = target; return; }
      var t0 = performance.now(), dur = 900;
      (function step(now) {
        var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        num.textContent = Math.round(target * e);
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }
    function moveGlider(tab) {
      glider.style.width = tab.offsetWidth + 'px';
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

  /* ---------- Subtle 3D depth: card tilt and hero parallax ---------- */
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer && !reduced) {
    $$('.course-card, .fee-card, .value, .tl-item__body, .aside-card').forEach(function (el) {
      el.setAttribute('data-tilt', '');
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transition = 'transform .12s linear, box-shadow .4s';
        el.style.transform = 'perspective(900px) rotateX(' + (-py * 5).toFixed(2) + 'deg) rotateY(' + (px * 6).toFixed(2) + 'deg) translateY(-3px)';
      });
      el.addEventListener('pointerleave', function () {
        el.style.transition = 'transform .6s cubic-bezier(.22,.61,.36,1), box-shadow .4s';
        el.style.transform = '';
      });
    });
  }
  var heroPhoto = $('.page-hero__media img');
  if (heroPhoto && !reduced) {
    var pTick = false;
    function parallax() {
      pTick = false;
      var y = window.scrollY;
      if (y > window.innerHeight * 1.2) return;
      heroPhoto.style.transform = 'translate3d(0,' + (y * 0.28).toFixed(1) + 'px,0) scale(' + (1.06 + y * 0.00008).toFixed(4) + ')';
    }
    window.addEventListener('scroll', function () { if (!pTick) { pTick = true; requestAnimationFrame(parallax); } }, { passive: true });
    parallax();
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
  function pct(v) { var n = Number(v); return v !== '' && !isNaN(n) && n >= 0 && n <= 100; }
  var whatsapp = document.body.getAttribute('data-whatsapp') || '';
  function waLink(text) { return 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(text); }
  var COURSE_LABEL = {
    deck: 'Deck Officer (B.Sc Nautical Science / DNS)',
    engine: 'Marine Engineering (B.Tech / GME)',
    eto: 'Electro-Technical Officer (ETO)',
    gp: 'GP Rating',
    catering: 'Catering (CCMC)',
    unsure: 'Not sure yet'
  };

  /* ---------- WhatsApp buttons ---------- */
  $$('[data-whatsapp-link]').forEach(function (a) {
    a.href = waLink(a.getAttribute('data-whatsapp-link') || 'Hello XYZ, I would like Merchant Navy career guidance.');
    a.target = '_blank';
    a.rel = 'noopener';
  });

  /* ---------- Contact / counselling form ---------- */
  var cForm = $('#contact-form');
  if (cForm) {
    var params = new URLSearchParams(location.search);
    var pre = params.get('course');
    if (pre && cForm.elements.course.querySelector('option[value="' + pre + '"]')) cForm.elements.course.value = pre;

    var cRules = {
      name: function (v) { return v.length >= 2 || 'Enter your full name.'; },
      phone: function (v) { return phoneOk(v) || 'Enter a 10-digit Indian mobile number, for example 98765 43210.'; },
      email: function (v) { return v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || 'Enter an email address like name@example.com, or leave it blank.'; },
      course: function (v) { return !!v || 'Choose the course you are interested in, or "Not sure yet".'; },
      consent: function (v) { return v === true || 'Tick the box so a counsellor can contact you.'; }
    };
    liveValidate(cForm, cRules);
    var cSummary = $('.error-summary', cForm);
    var cSuccess = $('#contact-success');
    cForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validateAll(cForm, cRules, cSummary)) return;
      var d = {
        name: cForm.elements.name.value.trim(), phone: cForm.elements.phone.value.trim(), email: cForm.elements.email.value.trim(),
        course: COURSE_LABEL[cForm.elements.course.value], message: cForm.elements.message.value.trim()
      };
      var btn = $('[type="submit"]', cForm);
      btn.disabled = true; btn.textContent = 'Sending…';
      // Front-end only: connect a form service or CRM here to receive enquiries.
      setTimeout(function () {
        var text = 'Hello XYZ, I would like free counselling.\nName: ' + d.name + '\nPhone: ' + d.phone +
          (d.email ? '\nEmail: ' + d.email : '') + '\nCourse: ' + d.course + (d.message ? '\nMessage: ' + d.message : '');
        $('[data-success-name]', cSuccess).textContent = d.name.split(' ')[0];
        $('[data-success-phone]', cSuccess).textContent = d.phone;
        $('[data-success-wa]', cSuccess).href = waLink(text);
        cForm.hidden = true;
        cSuccess.hidden = false;
        cSuccess.focus();
        btn.disabled = false; btn.textContent = 'Send enquiry';
      }, reduced ? 100 : 700);
    });
    var again = $('[data-again]', cSuccess);
    if (again) again.addEventListener('click', function () {
      cForm.reset(); cSuccess.hidden = true; cForm.hidden = false; cForm.elements.name.focus();
    });
  }

  /* ---------- Eligibility checker ----------
     Indicative criteria only. Verify every value against the current
     DG Shipping circular and the institute's prospectus before publishing.
     Use null where a requirement has not been confirmed yet.           */
  var RULES = {
    deck: { label: 'Deck Officer (B.Sc Nautical Science / DNS)', ageMin: 17, ageMax: 25, needs: '12pcm', pcmMin: 60, engMin: 50, tenthMin: null },
    engine: { label: 'Marine Engineering (B.Tech)', ageMin: 17, ageMax: 25, needs: '12pcm', pcmMin: 60, engMin: 50, tenthMin: null },
    eto: { label: 'Electro-Technical Officer (ETO)', ageMin: null, ageMax: null, needs: 'degree-electrical', pcmMin: null, engMin: null, tenthMin: null },
    gp: { label: 'GP Rating', ageMin: 17.5, ageMax: 25, needs: '10th', pcmMin: null, engMin: 40, tenthMin: 40 },
    catering: { label: 'Catering (CCMC)', ageMin: null, ageMax: null, needs: '10th', pcmMin: null, engMin: null, tenthMin: null }
  };
  var eForm = $('#eligibility-form');
  if (eForm) {
    var eOut = $('#eligibility-result');
    var conds = $$('[data-show-for]', eForm);
    function syncConditional() {
      var course = eForm.elements.course.value;
      var stream = eForm.elements.stream.value;
      conds.forEach(function (el) {
        var list = el.getAttribute('data-show-for').split(' ');
        var show = list.indexOf(course) > -1 || list.indexOf('stream:' + stream) > -1;
        if (el.hasAttribute('data-require-both')) show = list.indexOf(course) > -1 && stream !== '10th';
        el.hidden = !show;
      });
    }
    eForm.addEventListener('change', syncConditional);
    syncConditional();

    var eRules = {
      fullName: function (v) { return v.length >= 2 || 'Enter your full name.'; },
      age: function (v) { var n = Number(v); return (v !== '' && n >= 14 && n <= 45) || 'Enter your age in years, for example 18.'; },
      course: function (v) { return !!v || 'Choose the course you are interested in.'; },
      stream: function (v) { return !!v || 'Choose your highest qualification or stream.'; },
      tenth: function (v) { return pct(v) || 'Enter your 10th percentage, between 0 and 100.'; },
      twelfth: function (v) { return v === '' || pct(v) || 'Enter a percentage between 0 and 100, or leave it blank.'; },
      pcm: function (v) { return pct(v) || 'Enter your PCM average, between 0 and 100.'; },
      english: function (v) { return v === '' || pct(v) || 'Enter a percentage between 0 and 100, or leave it blank.'; },
      degree: function (v) { return !!v || 'Choose your degree or diploma.'; },
      phone: function (v) { return phoneOk(v) || 'Enter a 10-digit Indian mobile number, for example 98765 43210.'; }
    };
    liveValidate(eForm, eRules);
    var eSummary = $('.error-summary', eForm);

    eForm.addEventListener('submit', function (e) {
      e.preventDefault();
      syncConditional();
      if (!validateAll(eForm, eRules, eSummary)) return;
      var f = eForm.elements;
      var d = {
        name: f.fullName.value.trim(), age: Number(f.age.value), course: f.course.value, stream: f.stream.value,
        tenth: Number(f.tenth.value), twelfth: f.twelfth.value === '' ? null : Number(f.twelfth.value),
        pcm: $('[data-field="pcm"]', eForm).hidden ? null : Number(f.pcm.value),
        english: f.english.value === '' ? null : Number(f.english.value),
        degree: $('[data-field="degree"]', eForm).hidden ? null : f.degree.value
      };
      var r = RULES[d.course];
      var out = [];
      function add(s, t, x) { out.push({ s: s, t: t, x: x }); }

      // Age
      if (r.ageMin == null) add('info', 'Age', 'Age limits for this course are being confirmed. A counsellor will check this with you.');
      else if (d.age >= r.ageMin && d.age <= r.ageMax) add('pass', 'Age', d.age + ' is within the indicative ' + r.ageMin + ' to ' + r.ageMax + ' year range.');
      else if (d.age < r.ageMin) add('warn', 'Age', 'The indicative minimum is ' + r.ageMin + '. You can start preparing now.');
      else add('fail', 'Age', 'The indicative upper limit is ' + r.ageMax + ' years.');

      // Qualification
      if (r.needs === '12pcm') {
        if (d.stream === '12pcm' || d.stream === 'graduate-pcm') add('pass', 'Qualification', 'This course needs 12th with Physics, Chemistry and Maths, which you have.');
        else add('fail', 'Qualification', 'This course needs 12th with Physics, Chemistry and Maths.');
        if (d.pcm != null) {
          if (d.pcm >= r.pcmMin) add('pass', 'PCM average', d.pcm + '% meets the indicative ' + r.pcmMin + '% minimum.');
          else add('fail', 'PCM average', 'The indicative minimum is ' + r.pcmMin + '% in PCM.');
        }
      } else if (r.needs === 'degree-electrical') {
        if (d.degree === 'electrical') add('pass', 'Qualification', 'A degree or diploma in Electrical or Electronics engineering is the usual entry route.');
        else if (d.degree) add('fail', 'Qualification', 'ETO entry usually needs a degree or diploma in Electrical or Electronics engineering.');
      } else {
        add('pass', 'Qualification', '10th pass is the usual entry level for this course.');
        if (r.tenthMin != null) {
          if (d.tenth >= r.tenthMin) add('pass', '10th marks', d.tenth + '% meets the indicative ' + r.tenthMin + '% minimum.');
          else add('warn', '10th marks', 'The indicative minimum is ' + r.tenthMin + '%. Some institutes may differ.');
        }
      }

      // English
      if (r.engMin != null) {
        if (d.english == null) add('info', 'English', 'Add your English marks to check the indicative ' + r.engMin + '% minimum.');
        else if (d.english >= r.engMin) add('pass', 'English', d.english + '% meets the indicative ' + r.engMin + '% minimum.');
        else add('fail', 'English', 'The indicative minimum in English is ' + r.engMin + '%.');
      }
      add('info', 'Medical fitness', 'All sea-going courses need a medical and eyesight test by a DG-approved doctor.');

      var fails = out.filter(function (c) { return c.s === 'fail'; }).length;
      var warns = out.filter(function (c) { return c.s === 'warn'; }).length;
      var head = fails ? 'Some requirements are not met yet' : (warns ? 'Likely eligible, with points to confirm' : 'You appear to meet the indicative criteria');
      var sub = 'Preliminary assessment for ' + esc(r.label) + ', ' + esc(d.name.split(' ')[0]) + '.';
      var msg = 'Hello XYZ, I checked my eligibility for ' + r.label + '. Name: ' + d.name + ', age ' + d.age + ', 10th ' + d.tenth + '%' + (d.pcm != null ? ', PCM ' + d.pcm + '%' : '') + '.';
      var icon = { pass: '✓', warn: '!', fail: '×', info: 'i' };
      eOut.innerHTML =
        '<div class="result-card" tabindex="-1">' +
        '<h2>' + head + '</h2><p>' + sub + '</p>' +
        '<ul class="checks">' + out.map(function (c) {
          return '<li class="s-' + c.s + '"><i aria-hidden="true">' + icon[c.s] + '</i><div><strong>' + c.t + '</strong><span>' + c.x + '</span></div></li>';
        }).join('') + '</ul>' +
        '<p class="note">This is a preliminary assessment only. Final eligibility depends on the Directorate General of Shipping, the Indian Maritime University and the institute\'s own requirements.</p>' +
        '<div class="form-actions"><a class="btn btn--navy" href="' + esc($('[data-contact-url]').getAttribute('data-contact-url')) + '?course=' + d.course + '">Book free counselling</a>' +
        '<a class="btn btn--whatsapp" target="_blank" rel="noopener" href="' + esc(waLink(msg)) + '">Discuss on WhatsApp</a></div>' +
        '</div>';
      var card = $('.result-card', eOut);
      card.focus({ preventScroll: true });
      if (window.innerWidth <= 900) card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });
  }

  /* ---------- Course finder (courses page) ---------- */
  var finder = $('#course-finder');
  if (finder) {
    var fOut = $('.finder__result', finder);
    var base = finder.getAttribute('data-base');
    var MAP = {
      deck: { t: 'Deck Officer', u: 'deck-officer/', x: 'B.Sc Nautical Science (3 years) or DNS (1 year) after 12th with PCM.' },
      engine: { t: 'Marine Engineering', u: 'marine-engineering/', x: 'B.Tech Marine Engineering (4 years) after 12th with PCM, or GME (1 year) for mechanical engineering graduates.' },
      eto: { t: 'Electro-Technical Officer', u: 'eto/', x: 'A short pre-sea ETO course for Electrical and Electronics engineering graduates.' },
      gp: { t: 'GP Rating', u: 'gp-rating/', x: 'A 6-month pre-sea course after 10th, for work on deck and in the engine room.' },
      catering: { t: 'Catering (CCMC)', u: 'catering/', x: 'A 6-month course after 10th for the ship\'s galley and catering department.' }
    };
    function suggest() {
      var q = finder.querySelector('[name="f-qual"]').value;
      var i = finder.querySelector('[name="f-interest"]').value;
      if (!q || !i) { fOut.hidden = true; return; }
      var k;
      if (i === 'hospitality') k = 'catering';
      else if (q === '10th' || q === '12other') k = 'gp';
      else if (q === 'grad-elec') k = i === 'machines' ? 'eto' : 'deck';
      else if (q === 'grad-mech') k = i === 'navigate' ? 'deck' : 'engine';
      else if (i === 'handson') k = 'gp';
      else k = i === 'navigate' ? 'deck' : 'engine';
      var m = MAP[k];
      var extra = (q === '10th' || q === '12other') && (i === 'navigate' || i === 'machines')
        ? ' Officer courses need 12th with PCM, so GP Rating is the usual way in; ratings can later progress through sea service and exams.' : '';
      fOut.innerHTML = '<h3>Suggested: ' + m.t + '</h3><p>' + m.x + extra + '</p><a class="link-arrow link-arrow--light" href="' + base + m.u + '">View ' + m.t + ' course</a>';
      fOut.hidden = false;
    }
    finder.addEventListener('change', suggest);
  }
})();
