/* Home page: a fan of glass cards, drawn with Three.js.
   The pictures are assets/img/hero-cards/1.webp to 5.webp (left to right, shape 3:4).
   - Loads only after the page and its text are ready.
   - Draws only while something moves and the hero is on screen.
   - Shows a still picture when WebGL is missing, something fails, or the visitor prefers reduced motion. */
(function () {
  'use strict';
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.min.js';
  var box = document.querySelector('[data-hero-cards]');
  if (!box) return;
  var base = box.getAttribute('data-hero-cards');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var scene3d = null;
  var nextFrame = window.siteFrame || window.requestAnimationFrame.bind(window);   /* the page's one shared loop, from site.js */

  function showStill() {
    if (scene3d) { scene3d.stop(); scene3d = null; }
    if (box.querySelector('img')) return;
    var img = new Image();
    img.className = 'hero__still';
    img.alt = '';
    img.width = 1000; img.height = 626;
    box.classList.remove('is-ready');
    img.onload = function () { box.classList.add('is-ready'); };
    img.src = base + 'still.webp';
    box.replaceChildren(img);
  }

  function hasWebGL() {
    try {
      var gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }

  function start() {
    /* Opened straight from disk, browsers do not let WebGL read the pictures */
    if (calm.matches || location.protocol === 'file:' || !hasWebGL()) { showStill(); return; }
    import(THREE_URL).then(build).then(function (s) {
      if (calm.matches) { s.stop(); showStill(); return; }
      scene3d = s;
      waitForIntro(s.open);
    }).catch(showStill);
  }

  /* The intro film covers the page at first: open the fan once it has gone */
  function waitForIntro(done) {
    if (document.querySelector('.mni-overlay') || document.documentElement.classList.contains('has-intro')) setTimeout(waitForIntro, 200, done);
    else done();
  }

  function whenIdle(fn) { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 200); }
  if (document.readyState === 'complete') whenIdle(start);
  else window.addEventListener('load', function () { whenIdle(start); }, { once: true });
  calm.addEventListener('change', function () { if (calm.matches) showStill(); });

  async function build(THREE) {
    var W = 1.5, H = 2, DEPTH = 0.11, RADIUS = 0.13, RIM = 0.05;
    var renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);

    /* Soft reflections: a small dark studio with a few light panels */
    var studio = new THREE.Scene();
    studio.background = new THREE.Color(0x0b1a22);
    [[-4.4, 1.6, 4, 1.7, 3.6, 1.5], [5, 1, 3, 1.2, 6, 3], [0, 6, 0, 8, 3, 3], [0, -5, 3, 8, 1, .8]].forEach(function (p) {
      var panel = new THREE.Mesh(new THREE.PlaneGeometry(p[3], p[4]), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf6fbfd).multiplyScalar(p[5]), side: THREE.DoubleSide }));
      panel.position.set(p[0], p[1], p[2]);
      panel.lookAt(0, 0, 0);
      studio.add(panel);
    });
    var pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(studio, 0.035).texture;
    pmrem.dispose();

    function roundedPath(path, w, h, r) {
      var x = w / 2, y = h / 2;
      path.moveTo(-x + r, -y);
      path.lineTo(x - r, -y); path.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
      path.lineTo(x, y - r); path.absarc(x - r, y - r, r, 0, Math.PI / 2);
      path.lineTo(-x + r, y); path.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
      path.lineTo(-x, -y + r); path.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
      return path;
    }

    /* Shapes shared by every card */
    var bevel = 0.016;
    var slabGeo = new THREE.ExtrudeGeometry(roundedPath(new THREE.Shape(), W - bevel * 2, H - bevel * 2, RADIUS), { depth: DEPTH - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 14 });
    slabGeo.translate(0, 0, -DEPTH / 2 + bevel);
    var iw = W - RIM * 2, ih = H - RIM * 2;
    var picGeo = new THREE.ShapeGeometry(roundedPath(new THREE.Shape(), iw, ih, RADIUS - RIM * 0.6), 14);
    var pos = picGeo.attributes.position, uv = picGeo.attributes.uv;
    for (var i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / iw + 0.5, pos.getY(i) / ih + 0.5);
    var sheetGeo = new THREE.ShapeGeometry(roundedPath(new THREE.Shape(), W - bevel, H - bevel, RADIUS), 14);
    var ring = roundedPath(new THREE.Shape(), W, H, RADIUS);
    ring.holes.push(roundedPath(new THREE.Path(), W - 0.018, H - 0.018, RADIUS - 0.009));
    var ringGeo = new THREE.ShapeGeometry(ring, 14);

    var face = new THREE.MeshBasicMaterial({ color: 0xc9d8df, transparent: true, opacity: 0.16 });
    var side = new THREE.MeshPhysicalMaterial({ color: 0xc9d8df, roughness: 0.12, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.62, envMapIntensity: 1.1 });
    /* Adds only reflected light, so the picture under the glass keeps its own colours */
    var shine = new THREE.MeshPhysicalMaterial({
      color: 0x000000, roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.25, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
    });
    /* Edge highlight: brightest at the top left, where the light comes from */
    var light = { value: new THREE.Vector2(-0.6, 0.8) };
    var edge = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uLight: light, uColor: { value: new THREE.Color(0xf6fbfd) } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy / vec2(' + (W / 2).toFixed(3) + ',' + (H / 2).toFixed(3) + '); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec2 uLight; uniform vec3 uColor; varying vec2 vP; void main(){ float d = dot(normalize(vP), normalize(uLight)); gl_FragColor = vec4(uColor, mix(0.28, 1.0, smoothstep(-0.1, 1.0, d))); \n#include <colorspace_fragment>\n }'
    });

    var loader = new THREE.TextureLoader();
    var textures = await Promise.all([1, 2, 3, 4, 5].map(function (n) { return loader.loadAsync(base + n + '.webp'); }));

    var fan = new THREE.Group();
    scene.add(fan);
    var cards = textures.map(function (tex, n) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      /* Fill the card without stretching, whatever the picture's shape */
      var a = (tex.image.width / tex.image.height) / (iw / ih);
      if (a > 1) { tex.repeat.x = 1 / a; tex.offset.x = (1 - 1 / a) / 2; } else { tex.repeat.y = a; tex.offset.y = (1 - a) / 2; }
      var k = n - 2, order = (2 - Math.abs(k)) * 10, card = new THREE.Group();
      [[slabGeo, [face, side], 0, 1], [picGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true }), DEPTH / 2 + 0.002, 2], [sheetGeo, shine, DEPTH / 2 + 0.004, 3], [ringGeo, edge, DEPTH / 2 + 0.005, 4]].forEach(function (p) {
        var m = new THREE.Mesh(p[0], p[1]);
        m.position.z = p[2];
        m.renderOrder = order + p[3];
        card.add(m);
      });
      fan.add(card);
      return { g: card, k: k };
    });

    /* t = 0: one stack. t = 1: the open fan. */
    function pose(t) {
      cards.forEach(function (c) {
        var k = c.k, a = Math.abs(k);
        c.g.position.set(k * 0.66 * t, -a * a * 0.055 * t, -a * (0.1 + 0.32 * t));
        c.g.rotation.set(0, -k * 0.26 * t, -k * 0.085 * t);
      });
    }

    var canvas = renderer.domElement, turn = { x: 0, y: 0, tx: 0, ty: 0 }, openAt = 0, raf = 0, onScreen = true, dead = false, last = 0;

    function size() {
      var w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      /* Step back until the open fan fits the box both ways */
      var half = Math.tan(camera.fov * Math.PI / 360);
      camera.position.z = Math.max(1.32 / half, 2.16 / (half * camera.aspect)) + 0.4;
      camera.updateProjectionMatrix();
      wake();
    }
    function wake() { if (!raf && onScreen && !document.hidden && !dead) { last = 0; raf = 1; nextFrame(frame); } }
    function frame(now) {
      raf = 0;
      if (dead || !onScreen) return;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      var t = 0;
      if (openAt) { t = Math.min((now - openAt) / 1500, 1); t = t < 0 ? 0 : 1 - Math.pow(1 - t, 4); }
      pose(t);
      var ease = 1 - Math.exp(-dt * 5);
      turn.x += (turn.tx - turn.x) * ease;
      turn.y += (turn.ty - turn.y) * ease;
      fan.rotation.set(0.03 + turn.y * 0.16, -0.36 + turn.x * 0.3, 0.02);
      fan.position.x = -0.12;
      light.value.set(-0.6 + turn.x * 0.9, 0.8 - turn.y * 0.5);
      renderer.render(scene, camera);
      var moving = (openAt && t < 1) || Math.abs(turn.tx - turn.x) + Math.abs(turn.ty - turn.y) > 0.002;
      if (moving && onScreen && !document.hidden && !dead) { raf = 1; nextFrame(frame); } else last = 0;
    }

    /* The fan leans towards the pointer; on touch screens it turns as you scroll */
    var hero = box.closest('.hero') || box;
    function onPointer(e) {
      if (e.pointerType === 'touch') return;
      turn.tx = (e.clientX / window.innerWidth) * 2 - 1;
      turn.ty = (e.clientY / window.innerHeight) * 2 - 1;
      wake();
    }
    function onScroll() {
      if (window.matchMedia('(hover: hover)').matches || !onScreen) return;
      turn.tx = Math.min(window.scrollY / window.innerHeight, 1) * 1.4;
      wake();
    }
    hero.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', wake);
    var seen = new IntersectionObserver(function (entries) { onScreen = entries[entries.length - 1].isIntersecting; if (onScreen) wake(); });
    seen.observe(box);
    var sized = new ResizeObserver(size);
    sized.observe(box);
    canvas.addEventListener('webglcontextlost', function () { if (!dead) showStill(); });

    box.replaceChildren(canvas);
    size();

    return {
      open: function () { openAt = performance.now(); box.classList.add('is-ready'); wake(); },
      stop: function () {
        dead = true;
        seen.disconnect(); sized.disconnect();
        hero.removeEventListener('pointermove', onPointer);
        window.removeEventListener('scroll', onScroll);
        document.removeEventListener('visibilitychange', wake);
        renderer.dispose();
      }
    };
  }
})();
