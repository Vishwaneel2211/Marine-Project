/* Home hero: the ship film, reframed.
   The film shows the ship in the middle, right where the headline goes. This draws it on a canvas instead:
   - the ship moves to the right half, and the open sea and sky continue to the left (a mirror image of the film's edge)
   - each frame is sharpened and the sunset keeps its colour, because the film is only 1280 x 720
   - where the film starts again, the last picture melts into the first, so there is no jump
   Without WebGL, or when the page is opened straight from disk, the plain film shows (see ".hero__video" in site.css). */
(function () {
  'use strict';
  var box = document.querySelector('.hero--home .hero__media');
  var film = box && box.querySelector('video');
  if (!film) return;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var MELT = 1.4;                                      /* seconds */
  var BOW = 0.25, STERN = 0.79, RATIO = 1280 / 720;    /* where the ship is in the film, as a share of its width */

  var canvas = document.createElement('canvas');
  canvas.className = 'hero__film';
  var gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  var seen = true, before = -1, melt = 0, spot, now, last, frame;

  function settle() { if (calm.matches) film.pause(); else if (seen) { var p = film.play(); if (p) p.catch(function () {}); } }
  if (!gl) { settle(); return; }

  function shader(type, code) {
    var s = gl.createShader(type);
    gl.shaderSource(s, code); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function texture() {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
      .forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([16, 36, 46]));
    return t;
  }

  function setup() {
    var prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 a; varying vec2 p; void main() { p = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, [
      'precision highp float; varying vec2 p; uniform sampler2D now, last; uniform vec4 spot; uniform float melt;',
      'vec3 at(vec2 u) { u = clamp(abs(mod(u + 1., 2.) - 1.), .002, .998); return mix(texture2D(now, u).rgb, texture2D(last, u).rgb, melt); }',
      'void main() {',
      '  vec2 u = (p - spot.xy) / spot.zw;',
      '  if (u.x < 0.) u.x = u.x / (1. - 2.4 * u.x);',   /* stretch the mirrored sea, so the bow never shows twice */
      '  float up = max(0., -u.y);',                     /* above the film: a little stretched sky that darkens into dusk */
      '  if (u.y < 0.) u.y = u.y / (1. - 8. * u.y);',
      '  vec2 s = vec2(1. / 1280., 1. / 720.);',
      '  vec3 c = at(u);',
      '  vec3 soft = (at(u + vec2(s.x, 0.)) + at(u - vec2(s.x, 0.)) + at(u + vec2(0., s.y)) + at(u - vec2(0., s.y))) * .25;',
      '  c += clamp((c - soft) * .9, -.12, .12);',
      '  float g = dot(c, vec3(.2126, .7152, .0722));',
      '  c = mix(vec3(g), c, 1.22);',
      '  c = mix(c, c * c * (3. - 2. * c), .32);',
      '  c = mix(c * 1.06, vec3(.12, .19, .26), .94 * smoothstep(0., .42, up));',
      '  gl_FragColor = vec4(c, 1.);',
      '}'].join('\n')));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    var corner = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    spot = { place: gl.getUniformLocation(prog, 'spot'), melt: gl.getUniformLocation(prog, 'melt') };
    gl.uniform1i(gl.getUniformLocation(prog, 'now'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'last'), 1);
    now = texture(); last = texture();
  }

  /* Where the film sits, in shares of the canvas: left, top, width, height */
  function place() {
    var w = box.clientWidth, h = box.clientHeight, k = Math.min(window.devicePixelRatio || 1, 1920 / w, 2);
    if (!w || !h) return;
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    gl.viewport(0, 0, canvas.width, canvas.height);
    var wide = w / h > 1.2, x, y, fw, fh;
    if (wide && w / h < 1.55) {
      fw = 0.86;                                        /* small landscape screens: the ship sits low, under the headline */
      fh = fw * w / RATIO / h;
      x = 0.53 - BOW * fw;
      y = 1 - fh;
    } else if (wide) {
      fw = Math.max(0.92, h * 0.86 * RATIO / w);        /* the last bit of sea at the bottom may be mirrored too */
      fh = fw * w / RATIO / h;
      x = Math.min(0.5, 1.01 - (STERN - BOW) * fw) - BOW * fw;
      y = Math.min(0, (1 - fh) * 0.35);
      if (fh < 1) y = 0;
    } else {
      fw = 0.96 / (STERN - BOW);                        /* narrow: the whole ship, side to side, along the bottom */
      fh = fw * w / RATIO / h;
      x = 0.5 - (BOW + STERN) / 2 * fw;
      y = 1 - fh;
    }
    gl.uniform4f(spot.place, x, y, fw, fh);
    draw();
  }

  function draw() {
    gl.uniform1f(spot.melt, melt * melt * (3 - 2 * melt));
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, last);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, now);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function grab() {
    if (film.readyState < 2) return;
    var t = film.currentTime;
    if (t < before - 1) { var keep = now; now = last; last = keep; melt = 1; }
    else if (melt > 0) melt = Math.max(0, 1 - t / MELT);
    before = t;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, now);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, film);
    draw();
    canvas.classList.add('is-ready');
  }

  function loop() {
    frame = 0;
    if (!seen || canvas.lost) return;
    try { grab(); } catch (e) { canvas.lost = true; canvas.remove(); return; }
    if (!film.paused) next();
  }
  function next() {
    if (frame) return;
    frame = 1;
    if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
  }

  try { setup(); } catch (e) { settle(); return; }
  box.append(canvas);
  canvas.addEventListener('webglcontextlost', function () { canvas.lost = true; canvas.remove(); });
  place();
  if (window.ResizeObserver) new ResizeObserver(place).observe(box); else window.addEventListener('resize', place);
  film.addEventListener('play', next);
  film.addEventListener('loadeddata', loop);
  /* Off the screen: stop the film and the drawing */
  if (window.IntersectionObserver) new IntersectionObserver(function (list) {
    seen = list[list.length - 1].isIntersecting;
    if (seen) settle(); else film.pause();
  }).observe(box);
  calm.addEventListener('change', settle);
  settle();
  loop();
})();
