/**
 * merchant-navy-intro.js
 * ----------------------
 * Drop-in, zero-dependency 5-second website intro overlay for:
 *   "Merchant Navy Career Guidance"
 *
 * Designed to pair with your realistic 360-degree floating-ship intro video
 * while keeping the heading razor-sharp and correctly spelled as real HTML/CSS
 * text. Includes a built-in animated ocean fallback with a ship floating on the
 * surface if no videoSrc is provided or if the video fails to load.
 *
 * Quick Usage (HTML):
 *   <script src="merchant-navy-intro.js"></script>
 *   <script>
 *     MerchantNavyIntro.init({
 *       videoSrc: 'intro.mp4',            // Path/URL to your realistic MP4 video
 *       heading: 'Merchant Navy Career Guidance',
 *       subheading: 'Shipping \u2022 Marine \u2022 Education \u2022 Guidance',
 *       durationMs: 5000,                 // Exact intro duration (5 seconds)
 *       startTimeSec: 0,                  // Trim opening frames (e.g. 0.5) if needed
 *       cameraMotion: 'dynamic',          // 'dynamic' | 'subtle' | 'none'
 *       playOncePerSession: false,        // true = show only once per browser session
 *       onComplete: () => console.log('Intro complete')
 *     });
 *   </script>
 *
 * Or zero-script auto-init:
 *   <script src="merchant-navy-intro.js" data-auto-init data-video="intro.mp4"></script>
 *
 * Public API:
 *   MerchantNavyIntro.init(options)   - Start/show the intro overlay
 *   MerchantNavyIntro.skip()          - Skip immediately with smooth fade-out
 *   MerchantNavyIntro.destroy()       - Remove overlay and clean up listeners/timers
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MerchantNavyIntro = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const DEFAULT_OPTIONS = {
    videoSrc: '',
    posterSrc: '',
    heading: 'Merchant Navy Career Guidance',
    subheading: 'Shipping \u2022 Marine \u2022 Education \u2022 Guidance',
    skipLabel: 'Skip Intro',
    durationMs: 5000,
    fadeOutMs: 700,
    startTimeSec: 0,
    cameraMotion: 'dynamic', // 'dynamic' | 'subtle' | 'none'
    showProgressBar: true,
    showSkipButton: true,
    showSubheading: true,
    lockScroll: true,
    playOncePerSession: false,
    sessionKey: 'mni_intro_seen_v1',
    zIndex: 999999,
    onComplete: null,
  };

  let activeInstance = null;

  function safeSessionGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeSessionSet(key, val) {
    try {
      window.sessionStorage.setItem(key, val);
    } catch (_) {
      // Ignore storage errors (private browsing / restricted origins)
    }
  }

  function prefersReducedMotion() {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function injectStyles(zIndex) {
    const existing = document.getElementById('mni-intro-styles');
    if (existing) existing.remove();

    const style = document.createElement('style');
    style.id = 'mni-intro-styles';
    style.textContent = `
      .mni-overlay {
        position: fixed;
        inset: 0;
        z-index: ${Number(zIndex) || 999999};
        width: 100vw;
        height: 100vh;
        height: 100dvh;
        overflow: hidden;
        background: #020b16;
        opacity: 1;
        transition: opacity var(--mni-fade-ms, 700ms) cubic-bezier(0.22, 1, 0.36, 1);
        font-family: "Inter", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
        color: #f8fafc;
        -webkit-font-smoothing: antialiased;
        user-select: none;
      }

      .mni-overlay.mni-hidden {
        opacity: 0;
        pointer-events: none;
      }

      .mni-stage {
        position: absolute;
        inset: 0;
        perspective: 1200px;
        overflow: hidden;
      }

      .mni-media-wrap {
        position: absolute;
        inset: -3%;
        width: 106%;
        height: 106%;
        transform-origin: center center;
        will-change: transform;
      }

      .mni-video,
      .mni-canvas {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .mni-canvas {
        position: absolute;
        inset: 0;
      }

      .mni-motion-dynamic .mni-media-wrap {
        animation: mniCameraDynamic var(--mni-duration-ms, 5000ms) cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
      }

      .mni-motion-subtle .mni-media-wrap {
        animation: mniCameraSubtle var(--mni-duration-ms, 5000ms) ease-out forwards;
      }

      @keyframes mniCameraDynamic {
        0% {
          transform: scale(1.03) translate3d(-1.2%, 0.4%, 0) rotate(-0.6deg);
        }
        35% {
          transform: scale(1.09) translate3d(0.8%, -0.5%, 0) rotate(0.45deg);
        }
        70% {
          transform: scale(1.13) translate3d(-0.6%, -0.2%, 0) rotate(-0.25deg);
        }
        100% {
          transform: scale(1.16) translate3d(0%, 0%, 0) rotate(0deg);
        }
      }

      @keyframes mniCameraSubtle {
        0% {
          transform: scale(1.02) translate3d(0, 0, 0);
        }
        100% {
          transform: scale(1.07) translate3d(0, -0.4%, 0);
        }
      }

      .mni-scrim {
        position: absolute;
        inset: 0;
        background:
          radial-gradient(ellipse at center, rgba(2, 11, 22, 0.20) 0%, rgba(2, 11, 22, 0.58) 72%, rgba(2, 11, 22, 0.82) 100%),
          linear-gradient(180deg, rgba(2, 11, 22, 0.52) 0%, rgba(2, 11, 22, 0.16) 42%, rgba(2, 11, 22, 0.68) 100%);
        pointer-events: none;
      }

      .mni-content {
        position: relative;
        z-index: 3;
        height: 100%;
        width: 100%;
        padding: 24px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        pointer-events: none;
      }

      .mni-title-card {
        max-width: 960px;
        padding: 20px 28px;
        border-radius: 16px;
        background: rgba(3, 18, 36, 0.24);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.32);
        border: 1px solid rgba(186, 230, 253, 0.18);
        opacity: 0;
        transform: translateY(18px) scale(0.97);
        animation: mniTitleReveal 950ms cubic-bezier(0.16, 1, 0.3, 1) 180ms forwards;
      }

      @keyframes mniTitleReveal {
        0% {
          opacity: 0;
          transform: translateY(18px) scale(0.97);
        }
        100% {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      .mni-heading {
        margin: 0;
        font-size: clamp(1.9rem, 5.2vw, 4.1rem);
        font-weight: 800;
        line-height: 1.1;
        letter-spacing: 0.03em;
        color: #ffffff;
        text-shadow:
          0 4px 20px rgba(0, 0, 0, 0.72),
          0 1px 2px rgba(0, 0, 0, 0.85);
      }

      .mni-divider {
        width: 0;
        height: 2px;
        margin: 16px auto 14px;
        border-radius: 999px;
        background: linear-gradient(90deg, rgba(56, 189, 248, 0), #38bdf8, #fbbf24, #38bdf8, rgba(56, 189, 248, 0));
        animation: mniDividerExpand 1100ms cubic-bezier(0.16, 1, 0.3, 1) 420ms forwards;
      }

      @keyframes mniDividerExpand {
        from { width: 0; opacity: 0.2; }
        to { width: min(260px, 60%); opacity: 1; }
      }

      .mni-subheading {
        margin: 0;
        font-size: clamp(0.85rem, 1.5vw, 1.15rem);
        font-weight: 500;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: rgba(224, 242, 254, 0.94);
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.75);
        opacity: 0;
        transform: translateY(8px);
        animation: mniSubReveal 850ms cubic-bezier(0.16, 1, 0.3, 1) 620ms forwards;
      }

      @keyframes mniSubReveal {
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .mni-skip-btn {
        position: absolute;
        top: 22px;
        right: 24px;
        z-index: 5;
        pointer-events: auto;
        cursor: pointer;
        border: 1px solid rgba(224, 242, 254, 0.35);
        background: rgba(2, 11, 22, 0.56);
        color: #f8fafc;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        padding: 9px 18px;
        border-radius: 999px;
        font-size: 0.85rem;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        transition: background 180ms ease, border-color 180ms ease, transform 180ms ease;
      }

      .mni-skip-btn:hover,
      .mni-skip-btn:focus-visible {
        background: rgba(14, 165, 233, 0.32);
        border-color: rgba(125, 211, 252, 0.85);
        transform: translateY(-1px);
        outline: none;
      }

      .mni-progress-track {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 5;
        height: 4px;
        background: rgba(255, 255, 255, 0.16);
        pointer-events: none;
      }

      .mni-progress-fill {
        width: 100%;
        height: 100%;
        transform-origin: left center;
        transform: scaleX(0);
        background: linear-gradient(90deg, #0ea5e9, #38bdf8, #fbbf24);
        animation: mniProgress var(--mni-duration-ms, 5000ms) linear forwards;
      }

      @keyframes mniProgress {
        from { transform: scaleX(0); }
        to { transform: scaleX(1); }
      }

      @media (prefers-reduced-motion: reduce) {
        .mni-media-wrap,
        .mni-title-card,
        .mni-divider,
        .mni-subheading,
        .mni-progress-fill {
          animation-duration: 0.01ms !important;
          animation-delay: 0ms !important;
          transform: none !important;
          opacity: 1 !important;
        }
        .mni-divider {
          width: min(260px, 60%) !important;
        }
      }
    `;
    document.head.appendChild(style);
    return style;
  }

  /**
   * Built-in animated ocean + completely floating vessel fallback.
   * Ensures the ship is buoyant on the water surface right from frame 0,
   * gently pitching and rolling with layered ocean swells and perspective
   * orbit drift if no realistic videoSrc is attached yet.
   */
  function startOceanFallback(canvas, durationMs) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};

    let rafId = 0;
    let stopped = false;
    const startTs = performance.now();

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function waveHeight(x, horizonY, w, t, layer) {
      const normX = x / Math.max(1, w);
      const amp = 4 + layer * 3.8;
      return (
        horizonY +
        layer * 28 +
        Math.sin(normX * (6 + layer * 2.1) + t * (1.1 + layer * 0.25)) * amp +
        Math.sin(normX * (13 - layer * 1.3) - t * (1.7 + layer * 0.15)) * (amp * 0.42) +
        Math.cos(normX * (21 + layer) + t * 2.1) * (amp * 0.18)
      );
    }

    function drawShip(w, h, waterY, t, progress) {
      // Smooth 360-inspired yaw perspective & horizontal orbit feel
      const angle = progress * Math.PI * 2;
      const orbitOffsetX = Math.sin(angle) * Math.min(w * 0.14, 140);
      const foreshorten = 0.68 + 0.32 * Math.abs(Math.cos(angle * 0.5));
      const shipScale = Math.min(w / 980, h / 620) * (1.02 + Math.sin(angle) * 0.08);
      const baseLen = 280 * Math.max(0.65, shipScale) * foreshorten;
      const hullH = 40 * Math.max(0.65, shipScale);

      const cx = w * 0.5 + orbitOffsetX;
      // Gentle buoyancy bobbing & pitch directly ON TOP of the water surface
      const bobY = Math.sin(t * 1.45) * 4.5;
      const pitch = Math.sin(t * 1.15 + 0.6) * 0.028;

      ctx.save();
      ctx.translate(cx, waterY + bobY);
      ctx.rotate(pitch);

      // Subtle dark reflection beneath the waterline
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.ellipse(0, 10, baseLen * 0.52, hullH * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Main merchant vessel lower hull (draft sitting naturally right at waterline)
      ctx.beginPath();
      ctx.moveTo(-baseLen * 0.48, -hullH * 0.92);
      ctx.lineTo(baseLen * 0.44, -hullH * 0.96);
      ctx.lineTo(baseLen * 0.54, -hullH * 1.12); // Flared bow
      ctx.lineTo(baseLen * 0.42, 4);             // Red waterline bottom edge
      ctx.lineTo(-baseLen * 0.42, 4);
      ctx.closePath();
      const hullGrad = ctx.createLinearGradient(0, -hullH * 1.1, 0, 4);
      hullGrad.addColorStop(0, '#0f172a');
      hullGrad.addColorStop(0.68, '#1e293b');
      hullGrad.addColorStop(0.7, '#7f1d1d'); // Classic anti-fouling red waterline band
      hullGrad.addColorStop(1, '#450a0a');
      ctx.fillStyle = hullGrad;
      ctx.fill();

      // Deck rim highlight
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-baseLen * 0.48, -hullH * 0.92);
      ctx.lineTo(baseLen * 0.54, -hullH * 1.12);
      ctx.stroke();

      // Stacked shipping containers
      const containerPalette = ['#b91c1c', '#0369a1', '#d97706', '#047857', '#1d4ed8', '#475569'];
      const cols = 6;
      const cw = (baseLen * 0.58) / cols;
      const ch = hullH * 0.38;
      const startX = -baseLen * 0.24;

      for (let c = 0; c < cols; c++) {
        const stackHeight = c === 5 ? 2 : 3;
        for (let r = 0; r < stackHeight; r++) {
          ctx.fillStyle = containerPalette[(c * 3 + r) % containerPalette.length];
          const x = startX + c * (cw + 1.5);
          const y = -hullH * 0.94 - (r + 1) * (ch + 1);
          ctx.fillRect(x, y, cw - 1, ch);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(x, y, cw - 1, 2);
        }
      }

      // White bridge superstructure (aft)
      const bridgeW = baseLen * 0.16;
      const bridgeX = -baseLen * 0.43;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(bridgeX, -hullH * 2.55, bridgeW, hullH * 1.62);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(bridgeX - bridgeW * 0.08, -hullH * 2.55, bridgeW * 1.24, hullH * 0.28);

      // Bridge windows
      ctx.fillStyle = '#0f172a';
      for (let wx = 0; wx < 4; wx++) {
        ctx.fillRect(bridgeX + 4 + wx * (bridgeW * 0.22), -hullH * 2.46, bridgeW * 0.14, hullH * 0.11);
      }

      // Warm interior navigation lights
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(bridgeX + bridgeW * 0.55, -hullH * 2.8, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Funnel (exhaust stack)
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(bridgeX + bridgeW * 0.18, -hullH * 3.05, bridgeW * 0.34, hullH * 0.5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bridgeX + bridgeW * 0.18, -hullH * 3.05, bridgeW * 0.34, hullH * 0.14);

      // Communication mast
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bridgeX + bridgeW * 0.55, -hullH * 2.55);
      ctx.lineTo(bridgeX + bridgeW * 0.55, -hullH * 3.45);
      ctx.stroke();

      ctx.restore();
    }

    function render(now) {
      if (stopped) return;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || window.innerWidth;
      const h = rect.height || window.innerHeight;
      const elapsed = now - startTs;
      const t = elapsed / 1000;
      const progress = Math.min(1, elapsed / Math.max(1, durationMs));

      const horizonY = h * 0.54;

      // Sky gradient (golden maritime dusk / blue hour)
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#041428');
      sky.addColorStop(0.55, '#0b325c');
      sky.addColorStop(0.88, '#1d6296');
      sky.addColorStop(1, '#7ab8df');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 8);

      // Sun / horizon glow rotating slightly with simulated 360 camera sweep
      const sunX = w * (0.28 + 0.44 * progress);
      const sunY = horizonY - h * 0.04;
      const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.max(w, h) * 0.36);
      glow.addColorStop(0, 'rgba(255, 244, 214, 0.92)');
      glow.addColorStop(0.18, 'rgba(251, 191, 36, 0.36)');
      glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.14)');
      glow.addColorStop(1, 'rgba(4, 20, 40, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Far ocean base
      const oceanGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      oceanGrad.addColorStop(0, '#0e4f7d');
      oceanGrad.addColorStop(0.35, '#073152');
      oceanGrad.addColorStop(1, '#021223');
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Back ocean wave layers behind the ship
      const backLayers = 3;
      for (let i = 0; i < backLayers; i++) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 20; x += 20) {
          ctx.lineTo(x, waveHeight(x, horizonY, w, t, i));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        const alpha = 0.24 + i * 0.14;
        ctx.fillStyle = `rgba(6, ${54 + i * 10}, ${92 + i * 16}, ${alpha})`;
        ctx.fill();
      }

      // Ship floats strictly ON TOP of the mid-ground ocean surface
      const shipWaterY = horizonY + 86 + Math.sin(t * 0.9) * 2.5;
      drawShip(w, h, shipWaterY, t, progress);

      // Foreground lapping waves along bottom of hull (gives natural buoyancy contact)
      const frontLayers = 4;
      for (let i = 0; i < frontLayers; i++) {
        const layerIdx = 3.2 + i * 1.1;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 16; x += 16) {
          const y = waveHeight(x, shipWaterY - 2, w, t, layerIdx - 3) + i * 26;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, shipWaterY, 0, h);
        g.addColorStop(0, `rgba(14, 92, 138, ${0.42 + i * 0.12})`);
        g.addColorStop(1, `rgba(2, 18, 35, ${0.72 + i * 0.06})`);
        ctx.fillStyle = g;
        ctx.fill();

        // Thin specular foam crest
        ctx.beginPath();
        for (let x = 0; x <= w + 16; x += 16) {
          const y = waveHeight(x, shipWaterY - 2, w, t, layerIdx - 3) + i * 26;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.22 - i * 0.03})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Subtle moving sun shimmer ripples across the water
      ctx.save();
      for (let r = 0; r < 22; r++) {
        const ry = horizonY + 12 + (r / 22) * (h - horizonY - 20);
        const spread = 24 + (r * 9);
        const shimmerX = sunX + Math.sin(t * 2.8 + r * 1.7) * (18 + r * 2);
        ctx.fillStyle = `rgba(255, 244, 214, ${0.14 - r * 0.004})`;
        ctx.fillRect(shimmerX - spread * 0.5, ry, spread, 2);
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(render);
    }

    resize();
    window.addEventListener('resize', resize);
    rafId = window.requestAnimationFrame(render);

    return function stopFallback() {
      stopped = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }

  function destroyActive() {
    if (!activeInstance) return;
    activeInstance.cleanup();
    activeInstance = null;
  }

  function init(userOptions) {
    if (typeof document === 'undefined' || !document.body) {
      throw new Error('MerchantNavyIntro.init() must be called in a browser after document.body is available.');
    }

    const opts = Object.assign({}, DEFAULT_OPTIONS, userOptions || {});

    if (opts.playOncePerSession && safeSessionGet(opts.sessionKey) === '1') {
      if (typeof opts.onComplete === 'function') opts.onComplete();
      return null;
    }

    destroyActive();

    const styleEl = injectStyles(opts.zIndex);
    const reduced = prefersReducedMotion();
    const durationMs = Math.max(500, Number(opts.durationMs) || 5000);
    const fadeOutMs = Math.max(0, Number(opts.fadeOutMs) || 700);
    const motionClass =
      reduced || opts.cameraMotion === 'none'
        ? ''
        : opts.cameraMotion === 'subtle'
          ? 'mni-motion-subtle'
          : 'mni-motion-dynamic';

    const previousOverflow = document.body.style.overflow;
    if (opts.lockScroll) {
      document.body.style.overflow = 'hidden';
    }

    const overlay = document.createElement('div');
    overlay.className = `mni-overlay ${motionClass}`.trim();
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', opts.heading);
    overlay.style.setProperty('--mni-duration-ms', `${durationMs}ms`);
    overlay.style.setProperty('--mni-fade-ms', `${fadeOutMs}ms`);

    const stage = document.createElement('div');
    stage.className = 'mni-stage';

    const mediaWrap = document.createElement('div');
    mediaWrap.className = 'mni-media-wrap';

    const scrim = document.createElement('div');
    scrim.className = 'mni-scrim';

    const content = document.createElement('div');
    content.className = 'mni-content';

    const titleCard = document.createElement('div');
    titleCard.className = 'mni-title-card';

    const headingEl = document.createElement('h1');
    headingEl.className = 'mni-heading';
    headingEl.textContent = opts.heading;
    titleCard.appendChild(headingEl);

    if (opts.showSubheading && opts.subheading) {
      const divider = document.createElement('div');
      divider.className = 'mni-divider';
      titleCard.appendChild(divider);

      const subEl = document.createElement('p');
      subEl.className = 'mni-subheading';
      subEl.textContent = opts.subheading;
      titleCard.appendChild(subEl);
    }

    content.appendChild(titleCard);
    stage.appendChild(mediaWrap);
    stage.appendChild(scrim);
    overlay.appendChild(stage);
    overlay.appendChild(content);

    let finished = false;
    let finishTimer = null;
    let fadeTimer = null;
    let stopFallback = null;
    let videoEl = null;

    function finish() {
      if (finished) return;
      finished = true;
      window.clearTimeout(finishTimer);

      if (opts.playOncePerSession) {
        safeSessionSet(opts.sessionKey, '1');
      }

      overlay.classList.add('mni-hidden');
      fadeTimer = window.setTimeout(() => {
        cleanup();
        if (activeInstance && activeInstance.overlay === overlay) {
          activeInstance = null;
        }
        if (typeof opts.onComplete === 'function') {
          opts.onComplete();
        }
      }, fadeOutMs);
    }

    function activateFallback() {
      if (stopFallback || finished) return;
      if (videoEl && videoEl.parentNode) {
        videoEl.parentNode.removeChild(videoEl);
        videoEl = null;
      }
      const canvas = document.createElement('canvas');
      canvas.className = 'mni-canvas';
      mediaWrap.appendChild(canvas);
      stopFallback = startOceanFallback(canvas, durationMs);
    }

    if (opts.videoSrc) {
      videoEl = document.createElement('video');
      videoEl.className = 'mni-video';
      videoEl.src = opts.videoSrc;
      if (opts.posterSrc) videoEl.poster = opts.posterSrc;
      videoEl.muted = true;
      videoEl.defaultMuted = true;
      videoEl.autoplay = true;
      videoEl.playsInline = true;
      videoEl.setAttribute('playsinline', '');
      videoEl.setAttribute('muted', '');
      videoEl.preload = 'auto';

      const applyStartTime = () => {
        const startSec = Number(opts.startTimeSec) || 0;
        if (startSec > 0 && videoEl && videoEl.duration > startSec) {
          try {
            videoEl.currentTime = startSec;
          } catch (_) {
            // Ignore seek failure before buffering completes
          }
        }
      };

      videoEl.addEventListener('loadedmetadata', applyStartTime, { once: true });
      videoEl.addEventListener('ended', finish, { once: true });
      videoEl.addEventListener('error', activateFallback, { once: true });

      mediaWrap.appendChild(videoEl);

      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If autoplay is blocked by browser policy, fall back cleanly so intro still completes
          activateFallback();
        });
      }
    } else {
      activateFallback();
    }

    let skipBtn = null;
    if (opts.showSkipButton) {
      skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'mni-skip-btn';
      skipBtn.textContent = opts.skipLabel;
      skipBtn.setAttribute('aria-label', opts.skipLabel);
      skipBtn.addEventListener('click', finish);
      overlay.appendChild(skipBtn);
    }

    if (opts.showProgressBar) {
      const track = document.createElement('div');
      track.className = 'mni-progress-track';
      const fill = document.createElement('div');
      fill.className = 'mni-progress-fill';
      track.appendChild(fill);
      overlay.appendChild(track);
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        finish();
      }
    }
    window.addEventListener('keydown', onKeyDown);

    function cleanup() {
      finished = true;
      window.clearTimeout(finishTimer);
      window.clearTimeout(fadeTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (stopFallback) {
        stopFallback();
        stopFallback = null;
      }
      if (videoEl) {
        try {
          videoEl.pause();
          videoEl.removeAttribute('src');
          videoEl.load();
        } catch (_) {
          // Ignore teardown errors
        }
        videoEl = null;
      }
      if (skipBtn) {
        skipBtn.removeEventListener('click', finish);
      }
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
      if (opts.lockScroll) {
        document.body.style.overflow = previousOverflow;
      }
    }

    document.body.appendChild(overlay);
    finishTimer = window.setTimeout(finish, durationMs);

    activeInstance = { overlay, finish, cleanup };
    return activeInstance;
  }

  function skip() {
    if (activeInstance) activeInstance.finish();
  }

  function destroy() {
    destroyActive();
  }

  // Optional auto-init via <script src="merchant-navy-intro.js" data-auto-init data-video="intro.mp4">
  if (typeof document !== 'undefined') {
    const currentScript = document.currentScript;
    if (currentScript && currentScript.hasAttribute('data-auto-init')) {
      const boot = () => {
        init({
          videoSrc: currentScript.getAttribute('data-video') || '',
          posterSrc: currentScript.getAttribute('data-poster') || '',
          heading: currentScript.getAttribute('data-heading') || DEFAULT_OPTIONS.heading,
          subheading: currentScript.getAttribute('data-subheading') || DEFAULT_OPTIONS.subheading,
          durationMs: Number(currentScript.getAttribute('data-duration')) || DEFAULT_OPTIONS.durationMs,
          startTimeSec: Number(currentScript.getAttribute('data-start-time')) || 0,
          cameraMotion: currentScript.getAttribute('data-motion') || DEFAULT_OPTIONS.cameraMotion,
          playOncePerSession: currentScript.hasAttribute('data-once'),
        });
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
      } else {
        boot();
      }
    }
  }

  return { init, skip, destroy };
});
