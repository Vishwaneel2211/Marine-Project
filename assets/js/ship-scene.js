/* Real-time 3D voyage for the ship tour page.
   A 240 m container ship, modelled in code at real-world scale, sails a reflective
   ocean in late-afternoon light. Scrolling moves the camera between departments.
   If WebGL is unavailable, the photo poster underneath stays visible.
   The same ship is also used on the home page ([data-ship-view]): there the visitor turns it by
   dragging and picks a place, and site.js runs this file only when it is needed. */
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const section = document.querySelector('[data-voyage], [data-ship-view]');
const viewer = !!section && section.hasAttribute('data-ship-view');
const stage = document.querySelector('[data-voyage-stage]');
const canvas = stage && stage.querySelector('.voyage__canvas');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = navigator.connection && navigator.connection.saveData;

const { clamp, lerp, degToRad } = THREE.MathUtils;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- Principal dimensions (metres) ---------- */
const L = 240, HL = L / 2, HB = 16, DECK = 8, KEEL = -12;
const BAYS = 13, BAY0 = -70, BAYP = 13.4, CL = 12.19, CL20 = 6.06, CW = 2.44, CH = 2.59, ROWP = 2.5, TIERP = 2.62;
const BASE = DECK + 1.8;                    // top of hatch covers
const AX0 = -94, AX1 = -78, AW = 24;        // accommodation block
const LV = 2.8, LEVELS = 8;
const BRY = DECK + LV * LEVELS;             // navigation bridge floor
const FUN_X = -99.5, FUN_TOP = DECK + 36;   // funnel

/* ---------- Graphics tier ----------
   Most laptops run on integrated graphics (Intel UHD/Iris, AMD Radeon Graphics), which
   cannot run every effect at full resolution. The tier picks a budget up front; the
   frame-time monitor in the loop then steps down further if frames still run late.
   Add ?gfx=low|mid|high to the URL to force a tier when testing. */
function gpuTier(renderer, small) {
  const forced = new URLSearchParams(location.search).get('gfx');
  if (forced === 'low' || forced === 'mid' || forced === 'high') return forced;
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  if (/swiftshader|llvmpipe|softpipe|basic render|microsoft basic/i.test(name)) return 'off';
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  if (small || cores <= 4 || mem <= 4) return 'low';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|arc\(tm\) a|arc a\d/i.test(name)) return 'high';
  if (/apple m\d (pro|max|ultra)/i.test(name)) return 'high';
  if (/apple/i.test(name)) return 'mid';
  return 'low';   // Intel UHD/Iris, AMD "Radeon Graphics" APUs, unknown chips
}

function init() {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;

  /* ---------- Renderer ---------- */
  // failIfMajorPerformanceCaveat: no 3D at all on software rendering; the photo stays instead.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  const tier = gpuTier(renderer, small);
  if (tier === 'off') { renderer.dispose(); section.classList.add('no-3d'); return; }
  const Q = {
    high: { pr: 1.25, prMin: 0.8, ao: true, msaa: 4, bloom: true, shadow: 2048, shadowEvery: 2, refl: 640, reflEvery: 1 },
    mid: { pr: 1.0, prMin: 0.7, ao: false, msaa: 4, bloom: true, shadow: 2048, shadowEvery: 3, refl: 512, reflEvery: 2 },
    low: { pr: 0.85, prMin: 0.6, ao: false, msaa: 2, bloom: false, shadow: 1024, shadowEvery: 4, refl: 320, reflEvery: 3 }
  }[tier];
  document.documentElement.classList.add('gfx-' + tier);
  // The home page view is smaller than the full-screen tour, so the same effort gives a sharper picture
  if (viewer) {
    Q.pr = clamp(Q.pr * Math.sqrt((1440 * 860) / (stage.clientWidth * stage.clientHeight)), Q.pr, 2);
    Q.prMin = 0.7;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q.pr));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.55;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Shadows are refreshed once per frame by the loop, not again for the water reflection and AO passes.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 12000);
  camera.layers.enable(1);

  /* ---------- Sun, sky, haze and environment ---------- */
  // Late afternoon sun on the starboard bow, so the side the camera sees is lit.
  const sun = new THREE.Vector3().setFromSphericalCoords(1, degToRad(90 - 17), degToRad(32));
  const skyUniforms = (sky) => {
    const u = sky.material.uniforms;
    u.turbidity.value = 4.2; u.rayleigh.value = 1.25; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
    u.sunPosition.value.copy(sun);
  };
  const sky = new Sky(); sky.scale.setScalar(9000); skyUniforms(sky); scene.add(sky);
  const envSky = new Sky(); envSky.scale.setScalar(9000); skyUniforms(envSky);
  if (viewer) {
    // Home page: dusk. The sky runs from the page's own ink down to a soft glow, so the scene has no edges.
    sun.setFromSphericalCoords(1, degToRad(90 - 15), degToRad(44));
    sky.material = duskSky(sun, 1.25); envSky.material = duskSky(sun, 2.4);
  }
  const envScene = new THREE.Scene(); envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene).texture;
  scene.environmentIntensity = 0.6;
  scene.fog = viewer ? new THREE.FogExp2(DUSK.haze, 0.00036) : new THREE.FogExp2(0xa9bccb, 0.0005);

  const sunLight = new THREE.DirectionalLight(viewer ? 0xffd2a0 : 0xffe6c8, viewer ? 6 : 5.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(Q.shadow, Q.shadow);
  Object.assign(sunLight.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 900 });
  sunLight.shadow.bias = -0.0003; sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight, sunLight.target);
  scene.add(new THREE.HemisphereLight(0xb4c8dc, 0x16303f, viewer ? 0.8 : 0.25));

  /* ---------- Ocean ---------- */
  const water = new Water(new THREE.PlaneGeometry(12000, 12000), {
    textureWidth: Q.refl, textureHeight: Q.refl,
    waterNormals: proceduralWaterNormals(),
    sunDirection: sun.clone(), sunColor: viewer ? 0xffc48c : 0xfff0dc, waterColor: viewer ? 0x0a2230 : 0x0b2a3b,
    distortionScale: 15, fog: true
  });
  water.rotation.x = -Math.PI / 2;
  // The reflection is a second full render of the scene; refresh it every few frames on lighter tiers.
  const reflect = water.onBeforeRender;
  let reflTick = 0;
  water.onBeforeRender = function (...args) { if (reflTick++ % Q.reflEvery === 0) reflect.apply(this, args); };
  water.material.uniforms.size.value = 1.0;
  scene.add(water);
  new THREE.TextureLoader().load(
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/waternormals.jpg',
    (tex) => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; water.material.uniforms.normalSampler.value = tex; }
  );

  /* ---------- Ship ---------- */
  const frame = new THREE.Group();   // travels across the ocean (no wave motion)
  const body = new THREE.Group();    // heaves, pitches and rolls with the swell
  frame.add(body); scene.add(frame);
  const ship = buildShip(body);
  const wake = buildWake(); frame.add(wake.mesh);
  const smoke = buildSmoke(frame);
  const propeller = viewer ? buildSternGear(body) : null;

  /* ---------- Camera stations (ship-local) ----------
     az: angle around the target (0 = ahead of the bow, 90 = starboard side)
     dist: horizontal distance, h: height above the target, fov: lens (long lenses read as
     real photography), shift: lens shift so the subject sits beside the text card.
     pm / pv: distance multiplier and vertical shift on portrait screens.          */
  const KEYS = [
    // hero: looking out through the bridge windows over the cargo to the bow (framed by the ring)
    { t: [HL, DECK + 5, 0], az: 180, dist: HL - (AX1 + 3), h: BRY + 1.9 - (DECK + 5), fov: 44, shift: 0, vs: 0, pm: 1, pf: 0, ring: true },
    { t: [6, 12, 0], az: 30, dist: 470, h: 52, fov: 22, shift: 0.19, pm: 1.25 },                       // whole ship
    { t: [AX1 - 2, BRY + 1, 0], az: 22, dist: 150, h: 12, fov: 18, shift: 0.2, spot: [AX1 + 1.2, BRY + 1.9, 6], label: 'Bridge' },
    { t: [FUN_X + 2, DECK + 24, 0], az: 142, dist: 170, h: 30, fov: 20, shift: 0.18, spot: [FUN_X, DECK + 30, 3.4], label: 'Funnel & engine room' },
    { t: [AX1 - 6, BRY + 7, 0], az: 58, dist: 88, h: 10, fov: 20, shift: 0.2, spot: [AX1 - 5.2, BRY + 3.6 + 5.4, 0], label: 'Radar & electronics' },
    { t: [HL - 18, DECK + 5, 0], az: 62, dist: 140, h: 34, fov: 22, shift: 0.2, spot: [HL - 13, DECK + 3.9, 3], label: 'Mooring deck' },
    { t: [AX1 - 4, DECK + 9, 0], az: 70, dist: 125, h: 4, fov: 20, shift: 0.2, spot: [AX1 + 0.2, DECK + 4.4, 7], label: 'Galley & accommodation' },
    { t: [-30, 0, 0], az: 128, dist: 330, h: 380, fov: 28, shift: 0.12, pm: 1.6, pv: 0.18 }                // aerial
  ];
  // Home page: a lower, calmer view of the whole ship, standing against the sky
  // and close views that keep the left side free for the words
  if (viewer) {
    KEYS[1] = { t: [4, 13, 0], az: 34, dist: 440, h: 27, fov: 22, shift: 0 };
    Object.assign(KEYS[2], { dist: 165 });
    Object.assign(KEYS[4], { az: 44, dist: 128, room: 0.05 });
    Object.assign(KEYS[5], { t: [HL - 14, DECK + 4, 0], az: 30, dist: 165, h: 30, room: 0.02 });
    Object.assign(KEYS[6], { t: [AX1 - 2, DECK + 9, 0], az: 52, dist: 160, h: 8, room: 0.04 });
  }
  const steps = [...document.querySelectorAll('[data-step]')];

  // Hotspots
  const spotLayer = stage.querySelector('.voyage__hotspots');
  const links = steps.map((s) => s.querySelector('.link-arrow'));
  const places = viewer ? [...section.querySelectorAll('[role="tab"]')] : [];   // home page: place n is station n + 1
  const spots = KEYS.map((k, i) => {
    if (!k.spot) return null;
    const a = document.createElement(viewer ? 'button' : 'a');
    a.className = 'hotspot'; a.tabIndex = -1;
    if (viewer) { a.type = 'button'; a.addEventListener('click', () => places[i - 1].click()); }
    else a.href = links[i] ? links[i].getAttribute('href') : '#';
    a.innerHTML = '<span class="hotspot__dot"></span><span class="hotspot__label">' + k.label + '</span>';
    spotLayer.appendChild(a);
    return { el: a, local: new THREE.Vector3(...k.spot) };
  });

  /* ---------- Post-processing ---------- */
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Q.msaa });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null;
  if (Q.ao) {
    gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.updateGtaoMaterial({ radius: 2.2, distanceExponent: 1.4, thickness: 2.5, scale: 1.1, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.blendIntensity = 0.9;
    // The AO pass re-renders the scene for depth and normals: leave out the ocean,
    // the transparent foam, smoke and alpha-tested railings so they do not cast AO.
    const hide = [water, wake.mesh, smoke.group, ship.noAO];
    const aoRender = gtao.render.bind(gtao);
    gtao.render = (...args) => {
      const shown = hide.filter((o) => o.visible);
      shown.forEach((o) => { o.visible = false; });
      aoRender(...args);
      shown.forEach((o) => { o.visible = true; });
    };
    composer.addPass(gtao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.55, 2.4);
  bloom.enabled = Q.bloom;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // Smooth the hard edges that are left after tone mapping (home page; the tour hides them with motion)
  const fxaa = viewer ? new ShaderPass(FXAAShader) : null;
  if (fxaa) composer.addPass(fxaa);
  const finish = new ShaderPass(FinishShader);
  if (viewer) { finish.uniforms.uVignette.value = 0; finish.uniforms.uGrain.value = 0.014; }
  composer.addPass(finish);

  /* ---------- Scroll → station progress ---------- */
  // Home page: the chosen place, and how far the visitor has turned the ship
  const view = { i: Math.max(0, places.findIndex((p) => p.getAttribute('aria-selected') === 'true')), az: 0, h: 0, el: 0, sAz: 0, sEl: 0, spin: 0 };
  let anchors = [];
  function measure() {
    const top = window.scrollY;
    anchors = steps.map((el, i) => {
      const r = el.getBoundingClientRect();
      if (i === 0) return r.top + top;
      return r.top + top + r.height / 2 - window.innerHeight / 2;
    });
  }
  function progress() {
    if (viewer) return view.i + 1;
    const y = window.scrollY;
    if (y <= anchors[0]) return 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (y < anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
    }
    return anchors.length - 1;
  }

  /* ---------- Size ---------- */
  let W = 1, H = 1, portrait = false;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight; portrait = W / H < 1;
    renderer.setSize(W, H, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(W, H);
    if (fxaa) { const r = renderer.getPixelRatio(); fxaa.uniforms.resolution.value.set(1 / (W * r), 1 / (H * r)); }
    if (viewer) renderer.getDrawingBufferSize(sky.material.uniforms.uRes.value);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    measure();
  }
  resize();
  if (viewer) new ResizeObserver(resize).observe(stage);
  else { window.addEventListener('resize', resize); window.addEventListener('load', measure); }

  // Pointer parallax
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  if (!viewer) window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  /* ---------- Camera interpolation ---------- */
  const ease = (t) => t * t * (3 - 2 * t);
  const cur = { az: KEYS[0].az, dist: KEYS[0].dist, h: KEYS[0].h, fov: KEYS[0].fov, shift: KEYS[0].shift, vshift: 0, el: 0, t: new THREE.Vector3(...KEYS[0].t) };
  const want = { t: new THREE.Vector3() };
  function target(f) {
    const i = Math.min(Math.floor(f), KEYS.length - 2);
    const k = ease(clamp(f - i, 0, 1));
    const a = KEYS[i], b = KEYS[i + 1];
    want.az = lerp(a.az, b.az, k); want.dist = lerp(a.dist, b.dist, k); want.h = lerp(a.h, b.h, k);
    want.fov = lerp(a.fov, b.fov, k); want.shift = lerp(a.shift, b.shift, k);
    want.ring = 1 - (a.ring ? 1 - k : 0) - (b.ring ? k : 0);
    want.t.set(lerp(a.t[0], b.t[0], k), lerp(a.t[1], b.t[1], k), lerp(a.t[2], b.t[2], k));
    // Phones: cards sit at the bottom, so frame the ship in the upper half
    // (on the hero the text is higher, so the ship goes low there).
    want.vshift = lerp(a.vs || 0, b.vs || 0, k);
    if (portrait) {
      const pm = lerp(a.pm || 1.45, b.pm || 1.45, k);
      want.dist *= pm; want.h *= lerp(a.pm === 1 ? 1 : 1.2, b.pm === 1 ? 1 : 1.2, k);
      want.shift = lerp(a.ring ? a.shift : 0, b.ring ? b.shift : 0, k);
      want.fov += lerp(a.pf ?? 8, b.pf ?? 8, k);
      want.vshift = lerp(a.ring ? a.vs : a.pv ?? 0.24, b.ring ? b.vs : b.pv ?? 0.24, k);
    }
  }

  /* ---------- Home page: turn the ship, pick a place ----------
     The camera glides from place to place on one eased path, and the visitor's own
     turning is added on top, with a little follow-through after letting go. */
  const glide = { t: 1, time: 2.2, from: null };
  const POSE = ['az', 'dist', 'h', 'fov', 'shift', 'vshift', 'el'];
  function frameFor() {
    const near = view.i > 0, a = W / H, wide = W >= 1100;
    const back = Math.max(1, (near || !wide ? 1.2 : 1.45) / a);
    want.dist *= back; want.h *= back;
    want.shift = wide ? (near ? 0.17 : 0.15) + (KEYS[view.i + 1].room || 0) : 0;
    want.vshift = wide ? (near ? 0.02 : -0.01) : 0;
    want.el = 0;
  }
  function lookAround(dt) {
    const near = view.i > 0;
    frameFor();
    if (!held) { view.az += view.spin * dt; view.spin *= Math.exp(-dt * 3.2); }
    // All the way round, and from the water up to straight above
    const rise = THREE.MathUtils.radToDeg(Math.atan2(want.h, want.dist));
    view.el = clamp(view.el, (near ? -8 : 0) - rise, 86 - rise);
    const follow = reduced ? 1 : 1 - Math.exp(-dt * 9);
    view.sAz += (view.az - view.sAz) * follow; view.sEl += (view.el - view.sEl) * follow;
    glide.t = reduced ? 1 : Math.min(1, glide.t + dt / glide.time);
    const t = glide.t, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, from = glide.from;
    if (from && t < 1) {
      POSE.forEach((k) => { cur[k] = lerp(from[k], want[k], e); });
      // Distance in equal ratios, so the zoom feels even; between two close views the camera backs off a little
      cur.dist = Math.exp(lerp(Math.log(from.dist), Math.log(want.dist), e)) * (1 + (near && from.near ? 0.45 : 0) * Math.sin(Math.PI * e));
      cur.t.lerpVectors(from.t, want.t, e);
    } else {
      POSE.forEach((k) => { cur[k] = want[k]; }); cur.t.copy(want.t);
    }
    cur.az += view.sAz + (reduced ? 0 : Math.sin(time * 0.16) * (near ? 1.6 : 5));
    cur.el += view.sEl;
  }
  let held = null;
  if (viewer) {
    section.addEventListener('tabchange', (e) => {
      if (e.detail === view.i && glide.t >= 1 && !view.az && !view.el) return;
      const to = KEYS[e.detail + 1].az;
      glide.from = { ...cur, t: cur.t.clone(), near: view.i > 0 };
      glide.from.az = to + ((((cur.az - to) % 360) + 540) % 360) - 180;   // the short way round
      glide.t = 0; glide.time = view.i > 0 && e.detail > 0 ? 2 : 2.4;
      view.i = e.detail; view.az = view.el = view.sAz = view.sEl = view.spin = 0;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (free.on || e.button) return;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
      view.spin = 0;
      canvas.setPointerCapture(e.pointerId); stage.classList.add('is-held');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!held || e.pointerId !== held.id) return;
      const d = (e.clientX - held.x) * (view.i ? 0.16 : 0.24), ms = Math.max(8, e.timeStamp - held.at);
      view.az += d;
      view.spin = lerp(view.spin, clamp(d / ms * 1000, -120, 120), 0.4);
      // A finger moving up or down scrolls the page; only a mouse also lifts the camera
      if (e.pointerType === 'mouse') view.el += (e.clientY - held.y) * (view.i ? 0.1 : 0.16);
      held.x = e.clientX; held.y = e.clientY; held.at = e.timeStamp;
    });
    const drop = (e) => {
      if (held && e.timeStamp - held.at > 90 || reduced) view.spin = 0;   // stopped before letting go
      held = null; stage.classList.remove('is-held');
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => canvas.addEventListener(n, drop));
    // One press swings the ship round by about 40 degrees (20 when close)
    section.querySelectorAll('[data-turn]').forEach((b) => b.addEventListener('click', () => {
      const deg = +b.dataset.turn * (view.i ? 20 : 40);
      if (reduced) view.az += deg; else view.spin = deg * 3.2;
    }));
    // Pointing at a place in the row also shows it on the ship
    places.forEach((p, i) => ['pointerenter', 'pointerleave', 'focus', 'blur'].forEach((n) => p.addEventListener(n, () => {
      if (spots[i + 1]) spots[i + 1].el.classList.toggle('is-hot', n === 'pointerenter' || n === 'focus');
    })));
  }

  /* ---------- Home page: the free view ----------
     Full screen, no sea: the ship can be turned any way at all, also upside down. The camera is held
     as a rotation (a quaternion), not as angles, so there is no top, bottom or stop to run into. */
  const FREE_FOV = 22, MID = new THREE.Vector3(0, 12, 0);
  const free = { on: false, q: new THREE.Quaternion(), from: new THREE.Quaternion(), to: null, t: 1, zoom: 1, sZoom: 1, wx: 0, wy: 0, pan: new THREE.Vector3(), sPan: new THREE.Vector3() };
  const qStep = new THREE.Quaternion(), eStep = new THREE.Euler(), vStep = new THREE.Vector3(), mStep = new THREE.Matrix4(), fingers = new Map();
  const FACES = { start: [[0.8, 0.2, 0.56], [0, 1, 0]], front: [[1, 0.1, 0], [0, 1, 0]], side: [[0, 0.06, 1], [0, 1, 0]], back: [[-1, 0.1, 0], [0, 1, 0]], top: [[0, 1, 0], [0, 0, -1]], under: [[0, -1, 0], [0, 0, 1]] };
  const freeTurn = (x, y, z = 0) => { free.to = null; free.q.multiply(qStep.setFromEuler(eStep.set(-y, -x, z))).normalize(); };
  const freeDist = () => 130 / (Math.tan(degToRad(FREE_FOV / 2)) * Math.min(W / H, 1.75)) * free.sZoom;
  const freeZoom = (by) => { free.zoom = clamp(free.zoom * by, 0.26, 1.7); };
  const freeMove = (dx, dy) => {
    const m = 2 * freeDist() * Math.tan(degToRad(FREE_FOV / 2)) / H;
    free.pan.add(vStep.set(-dx * m, dy * m, 0).applyQuaternion(free.q));
    free.pan.set(clamp(free.pan.x, -115, 115), clamp(free.pan.y, -28, 34), clamp(free.pan.z, -30, 30));
  };
  function freeFace(name, now) {
    const [dir, up] = FACES[name];
    mStep.lookAt(vStep.set(...dir), new THREE.Vector3(), new THREE.Vector3(...up));
    free.to = new THREE.Quaternion().setFromRotationMatrix(mStep);
    free.from.copy(free.q); free.t = now || reduced ? 1 : 0; free.wx = free.wy = 0;
    free.pan.set(0, 0, 0); free.zoom = name === 'start' && W < H ? 0.72 : 1;
    if (now) { free.q.copy(free.to); free.sZoom = free.zoom; free.sPan.set(0, 0, 0); }
  }
  function freeCamera(dt) {
    if (free.to) {
      free.t = Math.min(1, free.t + dt / 1.2);
      free.q.slerpQuaternions(free.from, free.to, ease(free.t));
      if (free.t >= 1) free.to = null;
    } else if (!fingers.size && (free.wx || free.wy)) {
      freeTurn(free.wx * dt, free.wy * dt);
      const slow = Math.exp(-dt * 2.4); free.wx *= slow; free.wy *= slow;
      if (Math.hypot(free.wx, free.wy) < 0.004) free.wx = free.wy = 0;
    }
    const k = reduced ? 1 : 1 - Math.exp(-dt * 11);
    free.sZoom += (free.zoom - free.sZoom) * k; free.sPan.lerp(free.pan, k);
    camera.quaternion.copy(free.q);
    camera.position.set(0, 0, freeDist()).applyQuaternion(free.q).add(free.sPan);
    // Never inside the ship: stay outside an egg shape drawn round it
    const n = Math.hypot(camera.position.x / 165, camera.position.y / 62, camera.position.z / 52);
    if (n < 1) camera.position.divideScalar(Math.max(n, 0.01));
    camera.position.add(MID).add(frame.position);
  }
  if (viewer) {
    const box = section.querySelector('[data-free]'), home = document.createComment('ship stage'), opener = section.querySelector('[data-free-open]');
    let seaRatio = 1;
    // Put the scene in its other setting while it is out of sight, then let it fade in
    const setFree = (on) => {
      section.classList.add('is-swapping');
      free.on = on; fingers.clear(); held = null; view.spin = 0; stage.classList.remove('is-held');
      water.visible = wake.mesh.visible = smoke.group.visible = !on;
      scene.fog.density = on ? 0 : 0.00036;
      sky.material.uniforms.uStudio.value = on ? 1 : 0;
      // Without the sea there is time to draw the ship sharper
      if (on) { seaRatio = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(window.devicePixelRatio, clamp(Math.sqrt(2.2e6 / (window.innerWidth * window.innerHeight)), seaRatio, 2))); }
      else renderer.setPixelRatio(seaRatio);
      resize();
      if (on) freeFace('start', true);
      setRunning((visible || on) && !document.hidden);
      setTimeout(() => section.classList.remove('is-swapping'), 160);
    };
    opener.addEventListener('click', () => {
      section.style.height = section.offsetHeight + 'px';   // the page behind keeps its shape
      stage.before(home); box.prepend(stage); box.showModal();
      setFree(true);
    });
    box.addEventListener('close', () => { home.replaceWith(stage); section.style.height = ''; setFree(false); opener.focus({ preventScroll: true }); });
    box.querySelector('[data-free-close]').addEventListener('click', () => box.close());
    box.querySelectorAll('[data-face]').forEach((b) => b.addEventListener('click', () => freeFace(b.dataset.face)));
    box.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => freeZoom(+b.dataset.zoom)));
    box.addEventListener('wheel', (e) => { e.preventDefault(); freeZoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -150, 150) * 0.0016)); }, { passive: false });
    box.addEventListener('keydown', (e) => {
      const turn = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
      if (turn) { e.preventDefault(); if (reduced) freeTurn(...turn); else { free.to = null; free.wx += turn[0] * 2.4; free.wy += turn[1] * 2.4; } }
      if (e.key === '+' || e.key === '=') freeZoom(0.8);
      if (e.key === '-') freeZoom(1.25);
    });
    canvas.addEventListener('contextmenu', (e) => { if (free.on) e.preventDefault(); });
    canvas.addEventListener('pointerdown', (e) => {
      if (!free.on) return;
      canvas.setPointerCapture(e.pointerId); stage.classList.add('is-held');
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp, move: e.button > 0 || e.shiftKey });
      free.wx = free.wy = 0; free.to = null;
    });
    canvas.addEventListener('pointermove', (e) => {
      const me = free.on && fingers.get(e.pointerId);
      if (!me) return;
      const dx = e.clientX - me.x, dy = e.clientY - me.y, ms = Math.max(8, e.timeStamp - me.at);
      if (fingers.size === 1 && me.move) freeMove(dx, dy);
      else if (fingers.size === 1) {
        const s = 3.6 / Math.min(W, H, 900);   // a drag across the screen is a bit more than half a turn
        freeTurn(dx * s, dy * s);
        free.wx = lerp(free.wx, clamp(dx * s / ms * 1000, -7, 7), 0.4); free.wy = lerp(free.wy, clamp(dy * s / ms * 1000, -7, 7), 0.4);
      } else if (fingers.size === 2) {
        // Two fingers: closer or further, sideways, and a twist
        const other = [...fingers.entries()].find(([id]) => id !== e.pointerId)[1];
        const ax = me.x - other.x, ay = me.y - other.y, bx = e.clientX - other.x, by = e.clientY - other.y;
        freeZoom(Math.hypot(ax, ay) / Math.max(20, Math.hypot(bx, by)));
        let twist = Math.atan2(by, bx) - Math.atan2(ay, ax);
        if (twist > Math.PI) twist -= 2 * Math.PI; else if (twist < -Math.PI) twist += 2 * Math.PI;
        freeTurn(0, 0, twist); freeMove(dx / 2, dy / 2);
        free.wx = free.wy = 0;
      }
      me.x = e.clientX; me.y = e.clientY; me.at = e.timeStamp;
    });
    const lift = (e) => {
      const me = fingers.get(e.pointerId);
      if (!me) return;
      if (reduced || me.move || fingers.size > 1 || e.timeStamp - me.at > 90) free.wx = free.wy = 0;   // stopped before letting go
      fingers.delete(e.pointerId);
      if (!fingers.size) stage.classList.remove('is-held');
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => canvas.addEventListener(n, lift));
  }

  /* ---------- Loop ---------- */
  const clock = new THREE.Clock();
  let time = 0, running = false, visible = true, firstFrame = true;
  const tmpV = new THREE.Vector3(), lookV = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpL = new THREE.Vector3();
  const sunHero = new THREE.Vector3(Math.cos(degToRad(9)) * Math.cos(degToRad(14)), Math.sin(degToRad(9)), Math.cos(degToRad(9)) * Math.sin(degToRad(14)));
  const sunNow = sun.clone();
  const SPEED = 9; // m/s, about 17.5 knots

  let capped = false, rafN = 0;
  function tick() {
    if (!running) return;
    requestAnimationFrame(tick);
    if (capped && (++rafN & 1)) return;          // 30 fps cap: draw every other display frame
    const dt = Math.min(clock.getDelta(), 0.07);
    const live = reduced ? 0 : dt;
    time += live;

    // Sail forward over a world-anchored ocean. A 240 m hull barely moves in a moderate swell.
    frame.position.x += SPEED * live;
    frame.rotation.y = Math.sin(time * 0.04) * 0.01;
    body.position.y = Math.sin(time * 0.5) * 0.16 + Math.sin(time * 0.93 + 1.2) * 0.06;
    body.rotation.z = Math.sin(time * 0.33 + 0.7) * 0.0035; // pitch
    body.rotation.x = Math.sin(time * 0.27) * 0.007;        // roll
    ship.radars.forEach((r, i) => { r.rotation.y += live * (i ? 2.1 : 2.6); });
    smoke.update(live);
    wake.uniforms.uTime.value = time;
    water.material.uniforms.time.value += live * 0.5;
    water.position.x = frame.position.x;
    frame.updateMatrixWorld();

    // Camera (the hero station's lens shift tracks the ring laid out by site.js)
    const ix = parseFloat(stage.dataset.irisX), iy = parseFloat(stage.dataset.irisY);
    if (!isNaN(ix)) { KEYS[0].shift = ix - 0.5; KEYS[0].vs = 0.5 - iy; }
    const f = progress();
    target(f);
    const k = reduced || firstFrame ? 1 : 1 - Math.exp(-dt * 3.0);
    pointer.sx += (pointer.x - pointer.sx) * (reduced ? 1 : 0.04);
    pointer.sy += (pointer.y - pointer.sy) * (reduced ? 1 : 0.04);
    const calm = 0.35 + 0.65 * clamp(cur.f ?? 1, 0, 1);  // steadier on the bridge
    const drift = reduced ? 0 : Math.sin(time * 0.07) * 3 * calm;
    if (viewer) lookAround(dt);
    else {
      cur.az += (want.az + drift + pointer.sx * 3 * calm - cur.az) * k;
      cur.f = f;
      cur.dist += (want.dist - cur.dist) * k;
      cur.h += (want.h - pointer.sy * 3 * calm - cur.h) * k;
      cur.fov += (want.fov - cur.fov) * k;
      cur.shift += (want.shift - cur.shift) * k;
      cur.vshift += (want.vshift - cur.vshift) * k;
      cur.t.lerp(want.t, k);
    }

    // On the bridge the camera rides with the hull (horizon gently rolls); outside it is steady.
    const az = degToRad(cur.az), onBoard = 1 - clamp(f, 0, 1);
    if (viewer) {
      const r = Math.hypot(cur.dist, cur.h), el = Math.atan2(cur.h, cur.dist) + degToRad(cur.el), flat = r * Math.cos(el);
      tmpV.set(cur.t.x + Math.cos(az) * flat, cur.t.y + r * Math.sin(el), cur.t.z + Math.sin(az) * flat);
      // Passing over the ship, the camera rises above the cargo and the funnel
      const over = (1 - sm(HB + 4, HB + 34, Math.abs(tmpV.z))) * (1 - sm(HL, HL + 34, Math.abs(tmpV.x)));
      tmpV.y = Math.max(tmpV.y, 50 * over);
    } else tmpV.set(cur.t.x + Math.cos(az) * cur.dist, cur.t.y + cur.h, cur.t.z + Math.sin(az) * cur.dist);
    lookV.copy(cur.t);
    const pB = body.localToWorld(tmpB.copy(tmpV)), lB = body.localToWorld(tmpL.copy(lookV));
    frame.localToWorld(tmpV).lerp(pB, onBoard);
    frame.localToWorld(lookV).lerp(lB, onBoard);
    tmpV.y = Math.max(tmpV.y, 3);
    camera.position.copy(tmpV);
    camera.lookAt(lookV);
    if (free.on) freeCamera(dt);

    // Morning sun low over the bow for the bridge view, easing to the tour light.
    if (!viewer) sunNow.lerpVectors(sunHero, sun, sm(0, 1, f)).normalize();
    sky.material.uniforms.sunPosition.value.copy(sunNow);
    water.material.uniforms.sunDirection.value.copy(sunNow);
    if (Math.abs(camera.fov - cur.fov) > 0.01) camera.fov = cur.fov;
    if (free.on) { camera.fov = FREE_FOV; camera.clearViewOffset(); }
    else camera.setViewOffset(W, H, -cur.shift * W, cur.vshift * H, W, H);
    camera.updateProjectionMatrix();

    sky.position.copy(camera.position);
    sunLight.position.copy(frame.position).addScaledVector(sunNow, 450);
    sunLight.target.position.copy(frame.position);
    // Free view: the light comes with you, over your left shoulder, so every side can be seen
    if (free.on) sunLight.position.copy(frame.position).add(tmpV.set(-0.42, 0.55, 0.72).applyQuaternion(camera.quaternion).multiplyScalar(450));
    if (propeller) propeller.rotation.x += live * 1.4;

    finish.uniforms.uTime.value = time;
    // At rest on the hero, the bridge photo covers the porthole: keep the scene warm but skip drawing it.
    const hidden = !firstFrame && f <= 0 && window.scrollY < 2 && W >= 900;
    if (!hidden) {
      if (++shadowTick % (free.on ? 2 : Q.shadowEvery) === 0 || firstFrame) renderer.shadowMap.needsUpdate = true;
      composer.render(dt);
      adapt(dt);
    }
    if (firstFrame) { firstFrame = false; section.classList.add('is-3d'); }

    placeSpots();
  }

  // Adaptive quality: if frames run slow, drop ambient occlusion first, then resolution.
  // Steps down whenever more than 1 frame in 8 misses a 60 Hz budget (dropped frames read as scroll lag).
  let shadowTick = 0, warm = 0, sinceCheck = 0, frames = 0, slow = 0;
  function adapt(dt) {
    warm += dt; if (warm < 1.5) return;
    frames++; if (dt > (capped ? 1 / 24 : 1 / 45)) slow++;
    sinceCheck += dt;
    if (sinceCheck < 1.2) return;
    // Home page: a steady 30 frames a second also looks smooth, only uneven or slower frames do not
    const bad = slow / frames > 0.125 && !(viewer && slow / frames > 0.9 && sinceCheck / frames < 1 / 26);
    sinceCheck = 0; frames = 0; slow = 0;
    if (!bad) return;
    if (gtao && gtao.enabled) { gtao.enabled = false; return; }
    if (bloom.enabled) { bloom.enabled = false; return; }
    const pr = renderer.getPixelRatio();
    if (pr > Q.prMin + 0.01) { renderer.setPixelRatio(Math.max(Q.prMin, pr - (viewer ? Math.max(0.15, pr * 0.2) : 0.15))); resize(); return; }
    if (Q.reflEvery < 4) { Q.reflEvery++; return; }
    if (sunLight.castShadow) { sunLight.castShadow = false; renderer.shadowMap.needsUpdate = true; return; }
    if (!capped && !viewer) { capped = true; }
  }

  const spotV = new THREE.Vector3();
  function placeSpots() {
    const f = progress();
    spots.forEach((s, i) => {
      if (!s) return;
      const on = Math.abs(f - i) < 0.28 || (viewer && f === 1);
      if (viewer) s.el.classList.toggle('is-here', f === i);
      s.el.classList.toggle('is-on', on);
      if (!on) return;
      body.localToWorld(spotV.copy(s.local)).project(camera);
      if (spotV.z > 1) { s.el.classList.remove('is-on'); return; }
      const x = (spotV.x * 0.5 + 0.5) * W, y = (-spotV.y * 0.5 + 0.5) * H;
      s.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    });
  }

  function setRunning(on) {
    if (on === running) return;
    running = on;
    if (on) { clock.getDelta(); requestAnimationFrame(tick); }
  }
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; setRunning((visible || free.on) && !document.hidden); })
    .observe(section);
  document.addEventListener('visibilitychange', () => setRunning((visible || free.on) && !document.hidden));
  setRunning(true);

  // HUD readout
  const hudSpeed = stage.querySelector('[data-hud-speed]');
  const hudHeading = stage.querySelector('[data-hud-heading]');
  if (hudSpeed && !reduced) setInterval(() => {
    if (!running) return;
    hudSpeed.textContent = (17.3 + Math.random() * 0.4).toFixed(1);
    hudHeading.textContent = String(Math.round(72 + THREE.MathUtils.radToDeg(frame.rotation.y))).padStart(3, '0');
  }, 1600);
}

/* =====================================================================
   Hull form
   ===================================================================== */
/* ---------- Dusk sky for the home page ---------- */
const DUSK = { top: 0x12303f, mid: 0x4f8aa6, low: 0xc9d3d2, warm: 0xffc596, haze: 0xe6cdb6 };
function duskSky(sun, gain) {
  const c = (hex) => ({ value: new THREE.Color(hex) });
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sunPosition: { value: sun.clone() }, uTop: c(DUSK.top), uMid: c(DUSK.mid), uLow: c(DUSK.low), uWarm: c(DUSK.warm), uGain: { value: gain }, uStudio: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 sunPosition, uTop, uMid, uLow, uWarm; uniform float uGain, uStudio; uniform vec2 uRes; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float y = max(d.y, 0.0);
        vec3 c = mix(uLow, uMid, smoothstep(0.004, 0.1, y));
        c = mix(c, uTop, smoothstep(0.06, 0.26, y));
        // A warm band just above the horizon all the way round, strongest towards the sun
        float s = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sunPosition.xz));
        c = mix(c, uWarm, exp(-pow(y / 0.042, 2.0)) * mix(0.55, 0.95, s * s));
        // Free view: no sea or sky, a soft pool of light behind the ship instead
        if (uStudio > 0.5) c = mix(uMid * 0.75, uTop * 0.55, smoothstep(0.0, 0.72, length(gl_FragCoord.xy / uRes - vec2(0.5, 0.52))));
        gl_FragColor = vec4(c * uGain, 1.0);
      }`
  });
}

function deckY(x) { return DECK + 3.2 * sm(HL - 24, HL - 2, x); }      // sheer up to the forecastle
function stemX(y) {                                                     // raked stem and forefoot
  if (y >= 0) return HL - 6 + 6 * Math.min(1, y / 11.2);
  if (y >= -6) return HL - 6 + y * 0.4;
  const t = (-6 - y) / 6; return HL - 8.4 - t * t * 14;
}
function sternX(y) { return -HL + 16 * Math.pow(clamp01((2 - y) / 14), 0.8); }

// Half-breadth of the hull at station x, height y (waterline at y = 0).
function hullW(x, y) {
  let f = 1;
  // Bow entrance: fine at the waterline, strongly flared at deck level
  const ty = clamp01(y / 11.2), tu = clamp01((y + 12) / 12);
  const xs = y >= 0 ? lerp(HL - 80, HL - 60, ty) : lerp(HL - 95, HL - 80, tu);
  const pb = y >= 0 ? lerp(1.7, 2.4, ty) : lerp(1.3, 1.7, tu);
  const xe = stemX(y);
  if (x >= xe) f = 0;
  else if (x > xs) { const t = (x - xs) / (xe - xs); f = Math.pow(1 - Math.pow(t, pb), 1 / pb); }
  // Stern run up to a wide transom
  const xa = sternX(y);
  const xr = lerp(-HL + 75, -HL + 35, clamp01((y + 12) / 20));
  const ps = lerp(1.5, 3, clamp01((y + 4) / 12));
  let fs = 1;
  if (x < xr) { const t = clamp01((xr - x) / (xr - xa)); fs = t >= 1 ? 0 : Math.pow(1 - Math.pow(t, ps), 1 / ps); }
  fs = Math.max(fs, 0.82 * sm(0.5, 7, y));
  f *= fs;
  // Below the waterline: flat bottom and tight bilge amidships, V-sections at the ends
  if (y < 0) {
    const endB = clamp01((x - (HL - 90)) / 84), endS = clamp01((-HL + 70 - x) / 60);
    const n = lerp(10, 2.2, Math.max(Math.pow(endB, 1.3), endS));
    const s = clamp01(y / KEEL);
    f *= Math.pow(Math.max(0, 1 - Math.pow(s, n)), 1 / n);
  }
  let w = HB * f;
  // Bulbous bow
  const bx = (x - (HL - 9)) / 9, by = (y + 7.5) / 3.6;
  const bq = 1 - bx * bx - by * by;
  if (bq > 0) w = Math.max(w, 3.4 * Math.sqrt(bq));
  return w;
}

/* =====================================================================
   Ship model
   ===================================================================== */
function seeded(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function std(color, rough = 0.6, metal = 0.1, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
}
function shadowed(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
function box(w, h, d, mat, x, y, z, parent) {
  const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  m.position.set(x, y, z); parent.add(m); return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent, seg = 20) {
  const m = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat));
  m.position.set(x, y, z); parent.add(m); return m;
}

const GLSL_NOISE = `
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y); }
`;

// Painted steel with plate seams, tonal patches and rust streaks, driven by object-space position.
function paintedSteel(base, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.15, side: opts.side || THREE.FrontSide });
  const c = new THREE.Color(base);
  const rust = opts.rust ?? 0.6;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;\n' + GLSL_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 hc = vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)});
        ${opts.hull ? `
        float deckEdge = ${DECK.toFixed(1)} + 3.2 * smoothstep(${(HL - 24).toFixed(1)}, ${(HL - 2).toFixed(1)}, vP.x);
        if (vP.y > deckEdge - 0.55) hc = vec3(0.62, 0.62, 0.6);
        if (vP.y < 3.4) hc = vec3(0.36, 0.028, 0.022);` : ''}
        float sgn = vP.z > 0.0 ? 0.0 : 41.0;
        float fwY = fwidth(vP.y), fwX = fwidth(vP.x);
        float dy = abs(fract(vP.y / 2.6 + 0.5) - 0.5) * 2.6;
        float dx = abs(fract(vP.x / 11.0 + 0.5) - 0.5) * 11.0;
        float seam = max(1.0 - smoothstep(0.0, max(0.03, fwY * 1.5), dy), 1.0 - smoothstep(0.0, max(0.03, fwX * 1.5), dx));
        seam *= 1.0 - smoothstep(0.05, 0.25, max(fwY, fwX));
        hc *= 1.0 - 0.25 * seam;
        float patchN = vn(vec2(vP.x * 0.13 + sgn, vP.y * 0.3 + vP.z * 0.13));
        hc *= 0.84 + 0.3 * patchN;
        float st = vn(vec2(vP.x * 1.9 + vP.z * 1.9 + sgn, vP.y * 0.08));
        float st2 = vn(vec2(vP.x * 0.23 + vP.z * 0.23 + sgn, 5.0));
        float streak = smoothstep(0.7, 0.96, st) * smoothstep(0.3, 0.8, st2) * ${rust.toFixed(2)};
        ${opts.hull ? `streak *= smoothstep(-2.0, 7.0, vP.y) * step(3.4, vP.y);
        float hawse = exp(-pow((vP.x - ${(HL - 15).toFixed(1)}) / 0.8, 2.0)) * step(vP.y, 6.6) * smoothstep(-2.0, 6.6, vP.y);
        streak = max(streak, hawse * 0.7);
        float scuff = smoothstep(0.72, 0.95, vn(vec2(vP.x * 0.3 + sgn, vP.y * 1.1))) * (1.0 - smoothstep(3.4, 6.0, vP.y)) * step(3.4, vP.y);
        hc = mix(hc, vec3(0.11), scuff * 0.45);` : ''}
        hc = mix(hc, vec3(0.15, 0.065, 0.03), streak * 0.55);
        diffuseColor.rgb = hc;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(0.4 + 0.35 * vn(vec2(vP.x * 0.3, vP.y * 0.6 + vP.z * 0.3)) + 0.3 * streak, 0.0, 1.0);`);
  };
  return mat;
}

function buildShip(body) {
  const rand = seeded(7);
  const noAO = new THREE.Group(); body.add(noAO);   // rails and decals (left out of the AO pass)
  const railMat = railingMaterial();
  const rail = (pts, h = 1.1) => { const m = new THREE.Mesh(railStrip(pts, h), railMat); noAO.add(m); return m; };

  /* --- Hull: lofted sections --- */
  const hullMat = paintedSteel(0x34393f, { hull: true, rust: 0.22, side: THREE.DoubleSide });
  const N = 260, pos = [], idx = [];
  let R = 0;
  for (let i = 0; i <= N; i++) {
    const x = -HL + ((L + 0.4) * i) / N;
    const top = deckY(x), ys = [];
    for (let k = 0; k <= 9; k++) ys.push(top - (top * k) / 9);
    for (let k = 1; k <= 18; k++) ys.push(KEEL * Math.sin((k / 18) * Math.PI / 2));
    const side = ys.map((y) => [hullW(x, y), y]);
    const ring = side.map(([w, y]) => [x, y, w]);
    for (let k = side.length - 2; k >= 0; k--) ring.push([x, side[k][1], -side[k][0]]);
    R = ring.length;
    ring.forEach((p) => pos.push(...p));
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R - 1; j++) {
    const a = i * R + j, b = (i + 1) * R + j;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const c0 = pos.length / 3; pos.push(-HL, 5, 0);           // transom
  for (let j = 0; j < R - 1; j++) idx.push(c0, j, j + 1);
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hullGeo.setIndex(idx); hullGeo.computeVertexNormals();
  body.add(shadowed(new THREE.Mesh(hullGeo, hullMat)));

  // Main deck plating
  const dPos = [], dIdx = [];
  for (let i = 0; i <= N; i++) {
    const x = -HL + (L * i) / N, y = deckY(x), w = hullW(x, y);
    dPos.push(x, y - 0.02, w, x, y - 0.02, -w);
  }
  for (let i = 0; i < N; i++) { const a = i * 2; dIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3)); deckGeo.setIndex(dIdx); deckGeo.computeVertexNormals();
  body.add(shadowed(new THREE.Mesh(deckGeo, paintedSteel(0x3d4640, { rust: 0.5, side: THREE.DoubleSide }))));

  // Forecastle bulwark (continues the hull plating) and deck-edge railings
  const bPos = [], bIdx = [], bN = 40, bx0 = HL - 26;
  for (let i = 0; i <= bN; i++) {
    const x = bx0 + ((HL - 0.3 - bx0) * i) / bN, y = deckY(x), w = hullW(x, y);
    bPos.push(x, y, w, x, y + 1.6, w + 0.1, x, y, -w, x, y + 1.6, -w - 0.1);
  }
  for (let i = 0; i < bN; i++) { const a = i * 4, b = a + 4; bIdx.push(a, a + 1, b, a + 1, b + 1, b, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); }
  const bulGeo = new THREE.BufferGeometry();
  bulGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3)); bulGeo.setIndex(bIdx); bulGeo.computeVertexNormals();
  body.add(shadowed(new THREE.Mesh(bulGeo, paintedSteel(0xe6e4de, { rust: 0.2, side: THREE.DoubleSide }))));
  [1, -1].forEach((sd) => {
    const pts = [];
    for (let x = -HL + 0.4; x <= bx0 + 0.5; x += 2) pts.push([x, deckY(x), sd * (hullW(x, deckY(x)) - 0.15)]);
    rail(pts);
  });
  rail([[-HL + 0.4, DECK, hullW(-HL + 0.4, DECK) - 0.15], [-HL + 0.4, DECK, -hullW(-HL + 0.4, DECK) + 0.15]]);

  /* --- Hull markings: company name amidships and on the transom --- */
  const nameTex = textTexture('', 2048, 512, '800 400px "Manrope", "Segoe UI", Arial, sans-serif', '#ecebe6', 60);
  const decal = (w, h, tex) => new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const nameMat = decal(0, 0, nameTex);
  [1, -1].forEach((sd) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), nameMat);
    m.position.set(-8, 4.4, sd * (HB + 0.04)); if (sd < 0) m.rotation.y = Math.PI; noAO.add(m);
  });
  const stern = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), nameMat);
  stern.position.set(-HL - 0.06, 5.2, 0); stern.rotation.y = -Math.PI / 2; noAO.add(stern);

  /* --- Anchors in their hawse pockets --- */
  const anchorMat = std(0x1a1c1e, 0.55, 0.6), pocketMat = std(0x060708, 0.9, 0.1);
  [1, -1].forEach((sd) => {
    const x = HL - 15, y = 7.2, w = hullW(x, y), slope = (hullW(x + 1, y) - hullW(x - 1, y)) / 2;
    const g = new THREE.Group();
    g.position.set(x, y, sd * (w + 0.05));
    g.rotation.y = sd > 0 ? -Math.atan(slope) : Math.PI + Math.atan(slope);
    const pocket = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), pocketMat); pocket.scale.set(1.25, 1, 1); g.add(pocket);
    const shank = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.1, 0.35), anchorMat); shank.position.set(0, -0.6, 0.2); g.add(shank);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 0.45), anchorMat); crown.position.set(0, -1.65, 0.25); g.add(crown);
    [-1, 1].forEach((s) => { const fl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.4), anchorMat); fl.position.set(s * 0.75, -1.15, 0.3); fl.rotation.z = s * 0.35; g.add(fl); });
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    body.add(g);
  });

  /* --- Hatch covers, lashing bridges and containers --- */
  const hatchMat = paintedSteel(0x4f5a55, { rust: 0.8 }), lashMat = paintedSteel(0x6f767b, { rust: 0.5 });
  const palette = [
    [0xc23a2c, 3], [0x9e2f2f, 1.5], [0x1f5fae, 3], [0x2b4f8c, 1.5], [0xe2a62a, 2.6], [0xd5b04a, 1.2],
    [0x2f8a66, 1.6], [0x2f7f8e, 1.2], [0xd8692a, 1.8], [0xe2e0d8, 0.8], [0x7d8a94, 0.6]
  ];
  const totalW = palette.reduce((s, p) => s + p[1], 0);
  const pick = () => { let r = rand() * totalW; for (const [c, w] of palette) { if ((r -= w) <= 0) return c; } return palette[0][0]; };
  const tierProfile = [7, 7, 7, 7, 7, 7, 7, 6, 6, 6, 5, 5, 4];
  const c40 = [], c20 = [], posts = [];
  for (let i = 0; i < BAYS; i++) {
    const xc = BAY0 + i * BAYP;
    const w = Math.min(hullW(xc - CL / 2, deckY(xc - CL / 2)), hullW(xc + CL / 2, DECK)) - 0.7;
    const rows = Math.min(12, Math.floor((2 * w) / ROWP));
    box(CL + 0.5, 1.8, rows * ROWP + 0.6, hatchMat, xc, DECK + 0.9, 0, body);
    // lashing bridge in the gap aft of this bay
    const lx = xc - BAYP / 2;
    if (i > 0) {
      for (let r = 0; r <= rows; r++) posts.push([lx, (r - rows / 2) * ROWP]);
      [BASE + TIERP - 0.1, BASE + 2 * TIERP - 0.1].forEach((py) => {
        box(0.9, 0.12, rows * ROWP + 0.4, lashMat, lx, py, 0, body);
        [-0.42, 0.42].forEach((dx) => rail([[lx + dx, py, -rows * ROWP / 2], [lx + dx, py, rows * ROWP / 2]], 1.0));
      });
    }
    const maxTier = tierProfile[i];
    for (let r = 0; r < rows; r++) {
      const z = (r - (rows - 1) / 2) * ROWP;
      const edge = r === 0 || r === rows - 1;
      const tiers = maxTier - (rand() < 0.06 ? 1 : 0);
      for (let k = 0; k < tiers; k++) {
        const y = BASE + CH / 2 + k * TIERP;
        const shade = (0.84 + 0.16 * Math.pow((k + 1) / maxTier, 0.7)) * (edge ? 1.04 : 1);
        if (rand() < 0.2) {
          c20.push([xc - 3.05, y, z, pick(), shade, Math.floor(rand() * 4)]);
          c20.push([xc + 3.05, y, z, pick(), shade, Math.floor(rand() * 4)]);
        } else c40.push([xc, y, z, pick(), shade, Math.floor(rand() * 4)]);
      }
    }
  }
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 2 * TIERP + 1.8, 0.22), lashMat, posts.length);
  const m4 = new THREE.Matrix4();
  posts.forEach(([x, z], i) => postMesh.setMatrixAt(i, m4.makeTranslation(x, DECK + (2 * TIERP + 1.8) / 2, z)));
  body.add(shadowed(postMesh));

  const contTex = containerTextures();
  const contMat = new THREE.MeshStandardMaterial({ map: contTex.map, normalMap: contTex.normal, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.68, metalness: 0.12 });
  contMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVar;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.y += aVar * 0.25;\n#endif');
  };
  const col = new THREE.Color(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  [[c40, CL, false], [c20, CL20, true]].forEach(([list, len, is20]) => {
    const geo = containerGeometry(len, is20);
    const vars = new Float32Array(list.length);
    const mesh = new THREE.InstancedMesh(geo, contMat, list.length);
    list.forEach(([x, y, z, c, shade, v], i) => {
      mesh.setMatrixAt(i, m4.compose(pv.set(x, y, z), q, sc));
      col.set(c).multiplyScalar(shade * (0.95 + rand() * 0.1));
      mesh.setColorAt(i, col);
      vars[i] = v;
    });
    geo.setAttribute('aVar', new THREE.InstancedBufferAttribute(vars, 1));
    body.add(shadowed(mesh));
  });

  /* --- Forecastle: breakwater, mooring gear, foremast --- */
  const white = paintedSteel(0xd9d6cc, { rust: 0.35 }), steel = paintedSteel(0x2f3a40, { rust: 0.6 });
  const deckGrey = paintedSteel(0x5b625e, { rust: 0.5 }), dark = std(0x16191c, 0.6, 0.4);
  const fy = deckY(HL - 10);
  [1, -1].forEach((sd) => {
    const x0 = HL - 21, x1 = HL - 25.5, z1 = sd * (hullW(x1, DECK) - 0.6);
    const len = Math.hypot(x1 - x0, z1), ang = Math.atan2(z1, x1 - x0);
    const bw = box(len, 4.6, 0.3, white, (x0 + x1) / 2, deckY(x0) + 2.3, z1 / 2, body);
    bw.rotation.y = -ang;
    for (let s = 0.08; s < 1; s += 0.09) {
      const sx = x0 + (x1 - x0) * s - 0.35, sz = z1 * s;
      const rib = box(0.7, 4.4, 0.12, white, sx, deckY(sx) + 2.2, sz, body); rib.rotation.y = -ang;
    }
    // windlass, mooring winch, bollards
    cyl(0.8, 0.8, 1.6, steel, HL - 17, fy - 0.4 + 1.2, sd * 3.2, body, 24).rotation.x = Math.PI / 2;
    box(2.2, 1.0, 2.4, steel, HL - 17, fy - 0.4 + 0.5, sd * 3.2, body);
    const drum = cyl(0.7, 0.7, 2.2, std(0xb8a988, 0.9, 0), HL - 11, fy + 0.9, sd * 3.0, body, 24); drum.rotation.x = Math.PI / 2;
    box(1.6, 0.6, 3.2, steel, HL - 11, fy + 0.3, sd * 3.0, body);
    [HL - 7, HL - 23].forEach((bx) => {
      const bz = sd * (hullW(bx, deckY(bx)) - 1.4);
      [-0.45, 0.45].forEach((d) => cyl(0.28, 0.32, 0.9, dark, bx + d, deckY(bx) + 0.45, bz, body, 14));
    });
    // anchor chain from windlass to hawse pipe
    const ch = box(4.6, 0.2, 0.35, dark, HL - 14.4, fy + 0.05, sd * 4.9, body); ch.rotation.y = sd * 0.75;
  });
  cyl(0.18, 0.28, 11, white, HL - 3, deckY(HL - 3) + 5.5, 0, body, 12);
  box(0.12, 0.12, 2.4, white, HL - 3, deckY(HL - 3) + 8.5, 0, body);

  /* --- Aft mooring deck --- */
  [1, -1].forEach((sd) => {
    const d = cyl(0.7, 0.7, 2.2, std(0xb8a988, 0.9, 0), -HL + 9, DECK + 0.9, sd * 4, body, 24); d.rotation.x = Math.PI / 2;
    box(1.6, 0.6, 3.2, steel, -HL + 9, DECK + 0.3, sd * 4, body);
    [-HL + 3, -HL + 15].forEach((bx) => [-0.45, 0.45].forEach((dd) => cyl(0.28, 0.32, 0.9, dark, bx + dd, DECK + 0.45, sd * (hullW(bx, DECK) - 1.4), body, 14)));
  });

  /* --- Engine casing and funnel --- */
  const offWhite = paintedSteel(0xeeede8, { rust: 0.15 });
  const mastBlue = paintedSteel(0x1f4f9e, { rust: 0.1 });
  box(10, 20, 12, offWhite, -99, DECK + 10, 0, body);
  const fShape = roundedRect(9.5, 6.2, 2.2);
  const fH = FUN_TOP - (DECK + 20);
  const fGeo = new THREE.ExtrudeGeometry(fShape, { depth: fH, bevelEnabled: false, curveSegments: 10 });
  fGeo.rotateX(-Math.PI / 2);
  const fp = fGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setX(i, fp.getX(i) - fp.getY(i) * 0.1);   // rake aft
  fGeo.computeVertexNormals();
  const funMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.2 });
  funMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 fc = vec3(0.012, 0.03, 0.06);
        if (vH > ${(fH - 4.6).toFixed(2)} && vH < ${(fH - 2.6).toFixed(2)}) fc = vec3(0.55, 0.38, 0.11);
        if (vH > ${(fH - 1.4).toFixed(2)}) fc = vec3(0.012);
        diffuseColor.rgb = fc;`);
  };
  const funnel = shadowed(new THREE.Mesh(fGeo, funMat));
  funnel.position.set(FUN_X, DECK + 20, 0); body.add(funnel);
  const capX = FUN_X - fH * 0.1;
  box(9.0, 0.2, 5.8, std(0x0b0b0c, 0.9, 0.2), capX, FUN_TOP - 0.1, 0, body);
  [[-1.8, -1.2], [-1.8, 1.2], [0.6, 0]].forEach(([dx, dz], i) => cyl(0.45 + (i === 2 ? 0.2 : 0), 0.45 + (i === 2 ? 0.2 : 0), 2.4, std(0x2a2826, 0.7, 0.5), capX + dx, FUN_TOP + 1, dz, body, 16));
  const funLogo = decal(0, 0, textTexture('', 1024, 256, '800 190px "Manrope", "Segoe UI", Arial, sans-serif', '#d6ae55', 24));
  [1, -1].forEach((sd) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), funLogo);
    m.position.set(FUN_X - 9 * 0.1, DECK + 20 + 9, sd * 3.13); if (sd < 0) m.rotation.y = Math.PI;
    m.rotation.z = sd > 0 ? 0.1 : -0.1; noAO.add(m);
  });

  /* --- Accommodation block --- */
  const AXC = (AX0 + AX1) / 2, ALEN = AX1 - AX0;
  const fronts = [0, 1, 2].map((s) => levelTexture(14, 1024, 128, 11 + s, true));
  const sides = [0, 1, 2].map((s) => levelTexture(9, 1024, 160, 21 + s, false));
  const wallMat = (t) => new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.glow, emissive: 0xffd29a, emissiveIntensity: viewer ? 1.9 : 0.8, roughness: 0.62, metalness: 0.05 });
  const frontMats = fronts.map(wallMat), sideMats = sides.map(wallMat);
  const slabMat = paintedSteel(0xe2e0da, { rust: 0.2 });
  for (let k = 0; k < LEVELS; k++) {
    const y = DECK + k * LV + LV / 2;
    const mats = [frontMats[k % 3], sideMats[(k + 1) % 3], offWhite, offWhite, sideMats[k % 3], sideMats[(k + 2) % 3]];
    box(ALEN, LV, AW, mats, AXC, y, 0, body);
    if (k > 0) {
      const sy = DECK + k * LV, boatDeck = k === 2 || k === 3;
      box(ALEN + 0.6, 0.22, boatDeck ? AW + 0.3 : AW + 2.2, slabMat, AXC + 0.1, sy, 0, body);
      if (!boatDeck) [1, -1].forEach((sd) => rail([[AX0, sy + 0.11, sd * (AW / 2 + 1.0)], [AX1 + 0.3, sy + 0.11, sd * (AW / 2 + 1.0)]]));
    }
  }

  /* --- Lifeboats in davits --- */
  const boatGeo = lifeboatGeometry();
  const boatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.02 });
  [1, -1].forEach((sd) => {
    const boat = shadowed(new THREE.Mesh(boatGeo, boatMat));
    boat.position.set(-88, DECK + 2 * LV + 1.3, sd * (AW / 2 + 2.4)); body.add(boat);
    [-91.5, -84.5].forEach((dx) => {
      box(0.35, 4.2, 0.35, slabMat, dx, DECK + 2 * LV + 2.6, sd * (AW / 2 + 0.4), body);
      box(0.3, 0.3, 2.4, slabMat, dx, DECK + 2 * LV + 4.6, sd * (AW / 2 + 1.5), body);
    });
  });

  /* --- Navigation bridge with wings --- */
  const BW = HB * 2 - 0.6, BL = 9.5, BXC = AX1 + 0.8 - BL / 2;
  box(BL, 3.3, BW, offWhite, BXC, BRY + 1.65, 0, body);
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a141c, roughness: 0.04, metalness: 1, envMapIntensity: 1.2 });
  const gF = box(0.2, 1.7, BW - 0.6, glass, AX1 + 0.92, BRY + 1.95, 0, body); gF.rotation.z = -0.16;
  [1, -1].forEach((sd) => box(BL - 2, 1.7, 0.2, glass, BXC, BRY + 1.95, sd * (BW / 2 + 0.02), body));
  const mul = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.75, 0.12), offWhite, 40);
  let mi = 0;
  for (let z = -BW / 2 + 1.2; z <= BW / 2 - 1.2 && mi < 40; z += 1.75) mul.setMatrixAt(mi++, m4.makeTranslation(AX1 + 1.0, BRY + 1.95, z));
  mul.count = mi; body.add(mul);
  box(1.2, 0.16, BW + 0.4, offWhite, AX1 + 1.2, BRY + 3.0, 0, body);           // sun visor
  box(BL + 1, 0.3, BW + 0.6, slabMat, BXC, BRY + 3.45, 0, body);               // monkey island deck
  rail([[AX1 + 1.2, BRY + 3.6, -BW / 2], [AX1 + 1.2, BRY + 3.6, BW / 2]]);
  [1, -1].forEach((sd) => rail([[BXC - BL / 2, BRY + 3.6, sd * BW / 2], [AX1 + 1.2, BRY + 3.6, sd * BW / 2]]));

  // Mast, radars, satellite domes and antennas
  const MX = AX1 - 6, MY = BRY + 3.6;
  cyl(0.3, 0.5, 11, mastBlue, MX, MY + 5.5, 0, body, 14);
  box(0.2, 0.2, 7.5, mastBlue, MX, MY + 9.2, 0, body);
  box(0.2, 0.2, 5, mastBlue, MX, MY + 7.4, 0, body);
  box(2.6, 0.2, 7, mastBlue, MX + 1.1, MY + 4.4, 0, body);
  box(2.2, 2.4, 3.4, mastBlue, MX, MY + 1.2, 0, body);                         // mast house                     // radar platform
  const radars = [-2, 2].map((z, i) => {
    cyl(0.35, 0.45, 0.8, std(0xeeeeea, 0.4, 0.1), MX + 1.1, MY + 4.9, z, body, 16);
    const g = new THREE.Group(); g.position.set(MX + 1.1, MY + 5.45, z);
    const bar = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, i ? 3.9 : 2.6), std(0xf2f2ee, 0.35, 0.05)));
    g.add(bar); g.rotation.y = i * 1.3; body.add(g);
    return g;
  });
  [1, -1].forEach((sd) => {
    cyl(0.2, 0.2, 1.4, white, BXC - BL / 2 + 1.4, MY + 0.7, sd * 5, body, 10);
    const dome = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 16), std(0xf4f3ef, 0.5, 0)));
    dome.position.set(BXC - BL / 2 + 1.4, MY + 1.8, sd * 5); body.add(dome);
  });
  [[-2, 7.5], [-3, 9], [-1, -8], [-2.5, -10.5], [0.5, 11.5]].forEach(([dx, z]) => cyl(0.04, 0.06, 5, white, MX + dx, MY + 2.5, z, body, 6));

  // Navigation lights
  const lamp = (c, x, y, z, r = 0.25) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.position.set(x, y, z); body.add(m); };
  lamp(new THREE.Color(0xff3b30).multiplyScalar(4), AX1 - 2, BRY + 2.6, -(BW / 2 + 0.15));
  lamp(new THREE.Color(0x33ff8a).multiplyScalar(4), AX1 - 2, BRY + 2.6, BW / 2 + 0.15);
  lamp(new THREE.Color(0xfff3d6).multiplyScalar(4), MX, MY + 11.1, 0);
  lamp(new THREE.Color(0xfff3d6).multiplyScalar(4), HL - 3, deckY(HL - 3) + 11.1, 0);

  return { radars, noAO };
}

/* ---------- Geometry helpers ---------- */
function roundedRect(len, wid, r) {
  const s = new THREE.Shape(), x = -len / 2, y = -wid / 2;
  s.moveTo(x + r, y); s.lineTo(x + len - r, y); s.quadraticCurveTo(x + len, y, x + len, y + r);
  s.lineTo(x + len, y + wid - r); s.quadraticCurveTo(x + len, y + wid, x + len - r, y + wid);
  s.lineTo(x + r, y + wid); s.quadraticCurveTo(x, y + wid, x, y + wid - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// Box with UVs laid out on the container atlas: sides | 20 ft sides | roof | door end.
function containerGeometry(len, is20) {
  const g = new THREE.BoxGeometry(len, CH, CW);
  const uv = g.attributes.uv;
  const region = [[0.9, 0.1], [0.9, 0.1], [0.75, 0.15], [0.75, 0.15], is20 ? [0.5, 0.25] : [0, 0.5], is20 ? [0.5, 0.25] : [0, 0.5]];
  for (let f = 0; f < 6; f++) {
    const [u0, du] = region[f];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      let u = uv.getX(i);
      if (f === 5) u = 1 - u;   // keep markings the right way round on the far side
      uv.setXY(i, u0 + u * du, uv.getY(i) * 0.25);
    }
  }
  return g;
}

function lifeboatGeometry() {
  const len = 8.6, N = 24, S = 16, pos = [], cols = [], idx = [];
  const orange = new THREE.Color(0xe4581a), hullC = new THREE.Color(0xe9e6de);
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * 2 - 1, x = (t * len) / 2;
    const b = 1.55 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.45);
    for (let k = 0; k <= S; k++) {
      const th = (k / S) * Math.PI * 2;                     // full ring around the boat
      const s = Math.sin(th), c = Math.cos(th);
      const y = s < 0 ? s * 1.05 * (1 - 0.15 * Math.abs(t)) : s * 1.45 * (1 - 0.3 * t * t);
      const z = b * Math.sign(c) * Math.pow(Math.abs(c), 0.7);
      pos.push(x, y, z);
      const cc = y > 0.12 ? orange : hullC; cols.push(cc.r, cc.g, cc.b);
    }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) {
    const a = i * (S + 1) + k, b = a + S + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// A vertical strip along a polyline, textured with a stanchion-and-rail alpha map.
function railStrip(pts, h) {
  const pos = [], uv = [], idx = [];
  let dist = 0;
  pts.forEach((p, i) => {
    if (i) dist += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
    pos.push(p[0], p[1], p[2], p[0], p[1] + h, p[2]);
    uv.push(dist / 2.4, 0, dist / 2.4, 1);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function railingMaterial() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 9); g.fillRect(0, 52, 256, 6); g.fillRect(0, 92, 256, 6);
  for (let x = 0; x < 256; x += 128) g.fillRect(x, 0, 8, 128);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ color: 0xd8d6cf, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.2 });
}

/* ---------- Wake, bow wave and hull wash ---------- */
const NOISE = `
vec3 permute(vec3 x){return mod(((x*34.0)+1.0)*x,289.0);}
float snoise(vec2 v){const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod(i,289.0);
vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0);m=m*m;m=m*m;
vec3 x=2.0*fract(p*C.www)-1.0;vec3 h=abs(x)-0.5;vec3 ox=floor(x+0.5);vec3 a0=x-ox;
m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;
return 130.0*dot(m,g);}
float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<4;i++){v+=a*snoise(p);p*=2.03;a*=0.5;}return v;}
`;

function buildWake() {
  // Waterline half-breadth, sampled from the hull form, so foam hugs the real hull.
  const S = 512, data = new Uint8Array(S * 4);
  for (let i = 0; i < S; i++) {
    const x = -HL + ((L + 4) * i) / (S - 1);
    const v = Math.round(clamp01(hullW(x, 0.05) / HB) * 255);
    data[i * 4] = v; data[i * 4 + 3] = 255;
  }
  const hullTex = new THREE.DataTexture(data, S, 1);
  hullTex.minFilter = hullTex.magFilter = THREE.LinearFilter; hullTex.needsUpdate = true;

  const x0 = HL + 30, x1 = -HL - 620, zr = 320;
  const geo = new THREE.PlaneGeometry(x0 - x1, zr * 2, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, 0, 0);
  const uniforms = { uTime: { value: 0 }, uHull: { value: hullTex } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vLocal; varying vec2 vWorld;
      void main(){ vLocal = position.xz; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xz;
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `
      uniform float uTime; uniform sampler2D uHull; varying vec2 vLocal; varying vec2 vWorld;
      const float HL = ${HL.toFixed(1)}, HB = ${HB.toFixed(1)};
      void main(){
        float x = vLocal.x, z = abs(vLocal.y);
        float inHull = step(-HL, x) * step(x, HL + 4.0);
        float hw = inHull * texture2D(uHull, vec2((x + HL) / (2.0 * HL + 4.0), 0.5)).r * HB;
        float side = z - hw;
        if (inHull > 0.5 && side < 0.0) discard;
        vec2 w = vWorld;
        float n1 = fbm(w * 0.035 + vec2(uTime * 0.015, 0.0));
        float n2 = fbm(w * 0.11 - vec2(0.0, uTime * 0.05));
        float n3 = snoise(w * 0.3 + uTime * 0.4);
        float n4 = snoise(w * 0.9 - uTime * 0.6);
        float foam = 0.0, turb = 0.0;
        // wash along the hull, strongest at the bow
        float bowK = smoothstep(-60.0, HL - 10.0, x);
        float hullBand = step(-HL - 2.0, x) * step(x, HL + 2.0);
        float band = 1.0 - smoothstep(0.0, 1.2 + 5.0 * bowK, side);
        foam += hullBand * band * smoothstep(0.2, 0.75, 0.4 + 0.4 * bowK + 0.4 * n2 + 0.25 * n3 + 0.15 * n4);
        turb += hullBand * (1.0 - smoothstep(0.0, 6.0 + 6.0 * bowK, side)) * 0.4;
        // bow wave rolling off the stem
        float stem = 1.0 - smoothstep(0.0, 8.0, length(vec2((x - (HL - 7.0)) * 0.8, z)));
        foam += stem * smoothstep(0.25, 0.75, 0.5 + 0.45 * n3 + 0.35 * n4);
        // propeller wash behind the stern
        float s = -HL + 4.0 - x;
        if (s > 0.0) {
          float halfW = 10.0 + s * 0.06;
          float core = 1.0 - smoothstep(halfW * 0.4, halfW, z);
          float wide = 1.0 - smoothstep(halfW * 0.7, halfW * 1.7, z);
          float strength = mix(1.0, 0.2, 1.0 - exp(-s / 140.0));
          float mottle = strength + 0.5 * n1 + 0.35 * n2 + 0.15 * n4;
          foam += core * smoothstep(0.3, 0.85, mottle) * exp(-s / 420.0);
          turb += wide * exp(-s / 520.0);
        }
        // Kelvin wave arms from the bow
        float sb = HL - 6.0 - x;
        if (sb > 0.0) {
          float d = abs(z - sb * 0.354);
          float arm = 1.0 - smoothstep(0.0, 2.2 + sb * 0.025, d);
          float armFade = exp(-sb / 380.0) * smoothstep(0.0, 14.0, sb);
          foam += arm * armFade * smoothstep(0.25, 0.8, 0.5 + 0.5 * n2 + 0.25 * n3) * 0.6;
          turb += arm * armFade * 0.35;
        }
        float edge = (1.0 - smoothstep(${(zr - 70).toFixed(1)}, ${zr.toFixed(1)}, z)) * smoothstep(${x1.toFixed(1)}, ${(x1 + 160).toFixed(1)}, x);
        foam = clamp(foam, 0.0, 1.0) * edge;
        turb = clamp(turb, 0.0, 1.0) * edge;
        vec3 churn = vec3(0.12, 0.33, 0.38);
        vec3 white = vec3(1.25, 1.24, 1.2);
        vec3 col = mix(churn, white, smoothstep(0.0, 0.6, foam));
        float alpha = max(foam * 0.92, turb * 0.28);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.12;
  mesh.layers.set(1); // keep foam out of the water reflection
  mesh.renderOrder = 1;
  return { mesh, uniforms };
}

/* ---------- Exhaust haze ---------- */
/* Propeller and rudder: only seen from below, in the free view on the home page */
function buildSternGear(body) {
  const bronze = std(0xb08a4a, 0.32, 0.85), red = std(0x7a1f1a, 0.6, 0.1);
  const prop = new THREE.Group(); prop.position.set(-HL + 8.6, -7.4, 0); body.add(prop);
  const hub = cyl(0.5, 0.95, 3, bronze, 0, 0, 0, prop); hub.rotation.z = Math.PI / 2;
  const blade = new THREE.Shape();
  blade.moveTo(-0.35, 0.6); blade.bezierCurveTo(-1.7, 1.8, -1.6, 3.7, 0.1, 4); blade.bezierCurveTo(1.6, 3.6, 1.1, 1.7, 0.35, 0.6);
  const geo = new THREE.ExtrudeGeometry(blade, { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 14 });
  for (let i = 0; i < 5; i++) {
    const arm = new THREE.Group(); arm.rotation.x = i / 5 * Math.PI * 2; prop.add(arm);
    const m = shadowed(new THREE.Mesh(geo, bronze)); m.rotation.y = degToRad(52); arm.add(m);
  }
  const shaft = cyl(0.7, 1.1, 7, red, -HL + 13, -7.4, 0, body); shaft.rotation.z = Math.PI / 2;
  const fin = new THREE.Shape();
  fin.moveTo(-3.2, 0); fin.lineTo(2, 0); fin.lineTo(1.6, -9.6); fin.lineTo(-2.6, -9.6); fin.closePath();
  const rudder = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.5, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2 }), red));
  rudder.position.set(-HL + 4.2, -1.6, -0.25); body.add(rudder);
  return prop;
}

function buildSmoke(frame) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const group = new THREE.Group(); frame.add(group);
  const N = 28, LIFE = 10, parts = [];
  for (let i = 0; i < N; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: 0x8d8a86, transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(m); group.add(s);
    parts.push({ s, age: (i / N) * LIFE, z: (Math.random() - 0.5) * 2 });
  }
  const origin = new THREE.Vector3(FUN_X - 1.6, FUN_TOP + 2.4, 0);
  function update(dt) {
    parts.forEach((p) => {
      p.age += dt; if (p.age > LIFE) { p.age -= LIFE; p.z = (Math.random() - 0.5) * 2; }
      const a = p.age / LIFE;
      p.s.position.set(origin.x - p.age * 8, origin.y + p.age * 1.8 + Math.sqrt(p.age) * 1.5, p.z + p.age * 0.8);
      const sz = 3 + a * 24; p.s.scale.set(sz, sz, 1);
      p.s.material.opacity = Math.sin(Math.PI * Math.min(1, a * 1.15)) * 0.07;
    });
  }
  update(0);
  return { update, group };
}

/* ---------- Final grade: vignette and fine film grain ---------- */
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.42 }, uGrain: { value: 0.028 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVignette, uGrain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.31) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVignette * dot(d, d);
      c.rgb += (h(gl_FragCoord.xy) - 0.5) * uGrain;
      gl_FragColor = c;
    }`
};

/* ---------- Textures ---------- */
function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// Container atlas: 4 weathering variants stacked vertically; each row holds
// a 40 ft side, a 20 ft side, the roof and the door end. Albedo is light grey
// so each instance's colour tints it; a matching normal map adds corrugation.
function containerTextures() {
  const W = 2048, RH = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = RH * 4;
  const g = c.getContext('2d');
  const rnd = seeded(3);
  const code = () => {
    const pre = ['SEAU', 'SEAU', 'TRKU', 'OCNU', 'MRLU'][Math.floor(rnd() * 5)];
    return pre + ' ' + String(Math.floor(100000 + rnd() * 899999)) + ' ' + Math.floor(rnd() * 10);
  };
  for (let r = 0; r < 4; r++) {
    const y0 = (3 - r) * RH, wear = [0.05, 0.16, 0.32, 0.1][r];
    g.fillStyle = '#d3d3d0'; g.fillRect(0, y0, W, RH);
    // sides (40 ft and 20 ft)
    [[0, 1024, CL], [1024, 512, CL20]].forEach(([x0, w, len]) => {
      const ppm = w / len;
      for (let px = 0; px < w; px++) {
        const a = 0.11 * Math.cos((2 * Math.PI * (px / ppm)) / 0.278);
        g.fillStyle = a > 0 ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + (-a * 1.4).toFixed(3) + ')';
        g.fillRect(x0 + px, y0 + 15, 1, RH - 30);
      }
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x0, y0, w, 15); g.fillRect(x0, y0 + RH - 15, w, 15);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x0, y0, 13, RH); g.fillRect(x0 + w - 13, y0, 13, RH);
      weather(g, x0, y0, w, RH, wear, rnd);
      if (r !== 2) {
        g.fillStyle = 'rgba(248,248,244,0.92)'; g.font = 'bold 17px Arial, sans-serif';
        g.fillText(code(), x0 + w - 190, y0 + 40);
        g.font = 'bold 13px Arial, sans-serif'; g.fillText(len > 10 ? '45G1' : '22G1', x0 + w - 190, y0 + 58);
      }
    });
    // roof
    const tx = 1536, tw = 307;
    for (let px = 0; px < tw; px++) {
      const a = 0.06 * Math.cos((2 * Math.PI * px) / 14);
      g.fillStyle = a > 0 ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + (-a).toFixed(3) + ')';
      g.fillRect(tx + px, y0, 1, RH);
    }
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(tx, y0, tw, 10); g.fillRect(tx, y0 + RH - 10, tw, 10);
    weather(g, tx, y0, tw, RH, wear * 1.3 + 0.15, rnd, true);
    // door end
    const ex = 1843, ew = 205;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(ex, y0, ew, 15); g.fillRect(ex, y0 + RH - 15, ew, 15); g.fillRect(ex, y0, 11, RH); g.fillRect(ex + ew - 11, y0, 11, RH);
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(ex + ew / 2 - 1, y0 + 15, 2, RH - 30);
    [0.156, 0.352, 0.648, 0.844].forEach((f) => {
      const bx = ex + f * ew;
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(bx - 2, y0 + 12, 3, RH - 24);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(bx + 1, y0 + 12, 2, RH - 24);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(bx - 4, y0 + RH * 0.52, 9, 14);
    });
    weather(g, ex, y0, ew, RH, wear, rnd);
    if (r !== 2) { g.fillStyle = 'rgba(248,248,244,0.9)'; g.font = 'bold 12px Arial, sans-serif'; g.fillText(code(), ex + 108, y0 + 34); }
  }
  const map = canvasTex(c);

  // Normal map (one row, repeated for each variant)
  const NW = 2048, NH = 256, hgt = new Float32Array(NW * NH);
  const PI2 = Math.PI * 2;
  for (let j = 0; j < NH; j++) {
    const v = j / (NH - 1);
    for (let i = 0; i < NW; i++) {
      const u = i / (NW - 1);
      let hh;
      if (u < 0.75) {
        const len = u < 0.5 ? CL : CL20, x = u < 0.5 ? (u / 0.5) * len : ((u - 0.5) / 0.25) * len, ym = v * CH;
        if (ym < 0.15 || ym > CH - 0.15) hh = 0.95;
        else if (x < 0.15 || x > len - 0.15) hh = 1;
        else hh = 0.45 + 0.4 * clamp(1.8 * Math.sin((PI2 * x) / 0.278), -1, 1);
      } else if (u < 0.9) {
        const x = ((u - 0.75) / 0.15) * CL, zz = v * CW;
        hh = zz < 0.1 || zz > CW - 0.1 ? 0.9 : 0.5 + 0.12 * Math.sin((PI2 * x) / 0.55);
      } else {
        const zz = ((u - 0.9) / 0.1) * CW, ym = v * CH;
        if (ym < 0.15 || ym > CH - 0.15 || zz < 0.12 || zz > CW - 0.12) hh = 1;
        else if (Math.abs(zz - CW / 2) < 0.02) hh = 0;
        else if ([0.38, 0.86, 1.58, 2.06].some((b) => Math.abs(zz - b) < 0.04)) hh = 1;
        else hh = 0.5 + 0.08 * Math.sin((PI2 * zz) / 0.3);
      }
      hgt[j * NW + i] = hh;
    }
  }
  const data = new Uint8Array(NW * NH * 4), k = 3.2;
  for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
    const dx = hgt[j * NW + Math.min(NW - 1, i + 1)] - hgt[j * NW + Math.max(0, i - 1)];
    const dy = hgt[Math.min(NH - 1, j + 1) * NW + i] - hgt[Math.max(0, j - 1) * NW + i];
    let nx = -dx * k, ny = -dy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (j * NW + i) * 4;
    data[o] = (nx * 0.5 + 0.5) * 255; data[o + 1] = (ny * 0.5 + 0.5) * 255; data[o + 2] = (nz * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  const normal = new THREE.DataTexture(data, NW, NH);
  normal.wrapS = THREE.ClampToEdgeWrapping; normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(1, 4); normal.generateMipmaps = true; normal.minFilter = THREE.LinearMipmapLinearFilter;
  normal.magFilter = THREE.LinearFilter; normal.anisotropy = 8; normal.needsUpdate = true;
  return { map, normal };
}

// Rust spots with run-down streaks, grime at the bottom and faded patches.
function weather(g, x0, y0, w, h, wear, rnd, roof = false) {
  const grad = g.createLinearGradient(0, y0 + h * 0.55, 0, y0 + h);
  grad.addColorStop(0, 'rgba(60,45,30,0)'); grad.addColorStop(1, 'rgba(60,45,30,' + (0.12 + wear * 0.2).toFixed(2) + ')');
  g.fillStyle = grad; g.fillRect(x0, y0, w, h);
  const n = Math.floor(wear * (w / 14));
  for (let i = 0; i < n; i++) {
    const x = x0 + rnd() * w, y = y0 + rnd() * h, r = 1 + rnd() * 4;
    g.fillStyle = 'rgba(' + (95 + rnd() * 40 | 0) + ',' + (45 + rnd() * 20 | 0) + ',20,' + (0.25 + rnd() * 0.45).toFixed(2) + ')';
    g.beginPath(); g.ellipse(x, y, r * 1.4, r, 0, 0, Math.PI * 2); g.fill();
    if (!roof && rnd() < 0.6) {
      const sg = g.createLinearGradient(0, y, 0, y + 20 + rnd() * 70);
      sg.addColorStop(0, 'rgba(110,55,22,0.35)'); sg.addColorStop(1, 'rgba(110,55,22,0)');
      g.fillStyle = sg; g.fillRect(x - 1, y, 2 + rnd() * 2, 90);
    }
  }
  for (let i = 0; i < Math.floor(wear * 5); i++) {
    g.fillStyle = 'rgba(255,255,255,' + (0.04 + rnd() * 0.06).toFixed(3) + ')';
    g.fillRect(x0 + rnd() * w, y0 + rnd() * h * 0.6, 30 + rnd() * 140, 20 + rnd() * 70);
  }
}

// One deck level of the accommodation: windows (a few lit) and grime streaks.
function levelTexture(cols, w, h, seed, front) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const e = document.createElement('canvas'); e.width = w; e.height = h;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = '#f0efea'; g.fillRect(0, 0, w, h);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
  const rnd = seeded(seed), cw = w / cols;
  for (let k = 0; k < cols; k++) {
    if (rnd() < (front ? 0.05 : 0.15)) continue;
    const x = k * cw + cw * 0.27, y = h * 0.3, ww = cw * 0.46, hh = h * 0.36;
    g.fillStyle = '#b9b6ae'; g.fillRect(x - 3, y - 3, ww + 6, hh + 6);
    const lit = rnd() < (viewer ? 0.4 : 0.14);   // more cabin lights on at dusk
    const grad = g.createLinearGradient(0, y, 0, y + hh);
    grad.addColorStop(0, lit ? '#e8cf9c' : '#5d7385'); grad.addColorStop(0.45, lit ? '#d1a868' : '#24333f'); grad.addColorStop(1, lit ? '#a87d45' : '#111a21');
    g.fillStyle = grad; g.fillRect(x, y, ww, hh);
    if (lit) { ge.fillStyle = 'rgba(255,214,150,0.7)'; ge.fillRect(x, y, ww, hh); }
    const sg = g.createLinearGradient(0, y + hh, 0, h);
    sg.addColorStop(0, 'rgba(90,70,50,0.18)'); sg.addColorStop(1, 'rgba(90,70,50,0)');
    g.fillStyle = sg; g.fillRect(x + ww * 0.1 + rnd() * ww * 0.6, y + hh + 3, 2 + rnd() * 3, h);
  }
  g.fillStyle = 'rgba(60,55,50,0.12)'; g.fillRect(0, h - 6, w, 6);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = 'rgba(80,70,60,' + (0.03 + rnd() * 0.05).toFixed(3) + ')';
    g.fillRect(rnd() * w, 0, 20 + rnd() * 120, h);
  }
  const glow = new THREE.CanvasTexture(e); glow.colorSpace = THREE.SRGBColorSpace;
  return { map: canvasTex(c), glow };
}

function textTexture(text, w, h, font, color, spacing) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle';
  const chars = [...text];
  const total = chars.reduce((s, ch) => s + g.measureText(ch).width, 0) + spacing * (chars.length - 1);
  let x = (w - total) / 2;
  chars.forEach((ch) => { g.fillText(ch, x, h / 2 + h * 0.04); x += g.measureText(ch).width + spacing; });
  return canvasTex(c);
}

function proceduralWaterNormals() {
  // Tileable ripple normals, used until the high-detail normal map loads (or if it cannot).
  const S = 256, data = new Uint8Array(S * S * 4), hgt = new Float32Array(S * S), rnd = seeded(11), waves = [];
  for (let i = 0; i < 14; i++) waves.push([Math.round((rnd() - 0.5) * 14) || 1, Math.round((rnd() - 0.5) * 14), rnd() * 6.28, 0.3 + rnd()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0; waves.forEach(([kx, ky, ph, a]) => { v += (a / Math.hypot(kx, ky)) * Math.sin((2 * Math.PI * (kx * x + ky * y)) / S + ph); });
    hgt[y * S + x] = v;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = hgt[y * S + ((x + 1) % S)] - hgt[y * S + ((x - 1 + S) % S)];
    const dy = hgt[((y + 1) % S) * S + x] - hgt[((y - 1 + S) % S) * S + x];
    const n = new THREE.Vector3(-dx * 2.5, -dy * 2.5, 1).normalize();
    const o = (y * S + x) * 4;
    data[o] = (n.x * 0.5 + 0.5) * 255; data[o + 1] = (n.y * 0.5 + 0.5) * 255; data[o + 2] = (n.z * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

if (section && canvas && (viewer || !saveData)) {   // on the home page site.js has already asked
  try { init(); } catch (err) { section.classList.add('no-3d'); console.warn('3D voyage unavailable:', err); }
}
