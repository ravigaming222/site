import {
  CatmullRomCurve3, Color, CylinderGeometry, Group, LatheGeometry, Mesh, Path, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster,
  Scene, ShaderMaterial, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { addLight, clamp, damp, extrude as extrudeShape, isSmall, makeMaterials, makeRenderer } from './kit3d.js';

// Local space of the lock: y = 0 is the shear line, the cylinder turns around y = AXIS.
const AXIS = -1.2, R = 1.2, REST = -1.25, PITCH = 1.15, PIN_R = 0.27, TOP = 1.95, BOTTOM = -2.9;
const DRIVER_H = 0.62, CHAMBER_TOP = 1.5, TIP_LOW = REST - 0.12;
const NEEDS = { 5: [0.42, 0.26, 0.55, 0.33, 0.48], 3: [0.42, 0.55, 0.3] };

export async function initLock({ stage, canvas, hint, reduced, onOpen, onUnlock }) {
  const small = isSmall();
  const N = small ? 3 : 5;
  const W = ((N - 1) / 2) * PITCH + 1.25;             // half width of the housing
  const needs = NEEDS[N];

  const renderer = makeRenderer(canvas, { shadows: !small, maxDpr: small ? 1.5 : 1.75 });
  let dpr = renderer.getPixelRatio();

  const scene = new Scene();
  scene.background = new Color('#12161a');
  const camera = new PerspectiveCamera(18, 1, 1, 60);

  addLight(scene, renderer, { shadows: !small });
  const flash = new PointLight(0xff5a2a, 0, 16, 1.4);
  flash.position.set(0, AXIS, 3.2);

  const mat = makeMaterials();
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => {
    const o = new Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  };

  // glow behind the lock, turns hot on unlock
  const glow = new ShaderMaterial({
    depthWrite: false,
    uniforms: { hot: { value: 0 }, base: { value: new Color('#12161a') }, lit: { value: new Color('#36424b') }, fire: { value: new Color('#ff4b1f') } },
    vertexShader: 'varying vec2 u; void main(){ u = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform float hot; uniform vec3 base, lit, fire;
      void main(){ float d = smoothstep(1., 0., length(u)); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)-.5;
      vec3 c = mix(base, mix(lit, fire, hot), d*d*(.8+.2*hot)); gl_FragColor = vec4(c + n/255., 1.);
      #include <colorspace_fragment>
      }`,
  });
  const back = new Mesh(new PlaneGeometry(26, 17), glow);
  back.position.set(0, 0.4, -6); scene.add(back);

  // ---------- geometry ----------
  const rounded = (x0, y0, x1, y1, r, S = Shape) => {
    const s = new S();
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
    s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
    return s;
  };
  const extrude = (shape, depth, bevel) => extrudeShape(shape, depth, bevel, small);
  const xs = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * PITCH);
  const CH = PIN_R + 0.07;                             // half width of a pin chamber
  const right = W - 0.5;                               // where the bore ends

  const lock = new Group(); scene.add(lock);
  lock.add(flash);

  // housing: one plate whose outline includes the bore and the chambers, with a solid back
  {
    const r = 0.7, s = new Shape();
    s.moveTo(-W, 0.05); s.lineTo(-W, TOP - r); s.quadraticCurveTo(-W, TOP, -W + r, TOP);
    s.lineTo(W - r, TOP); s.quadraticCurveTo(W, TOP, W, TOP - r);
    s.lineTo(W, BOTTOM + r); s.quadraticCurveTo(W, BOTTOM, W - r, BOTTOM);
    s.lineTo(-W + 0.36, BOTTOM); s.quadraticCurveTo(-W, BOTTOM, -W, BOTTOM + 0.36);   // tighter: the bore opens just above
    s.lineTo(-W, AXIS * 2 - 0.05); s.lineTo(right, AXIS * 2 - 0.05); s.lineTo(right, 0.05);
    for (let i = N - 1; i >= 0; i--) {
      const x = xs[i], q = 0.16;
      s.lineTo(x + CH, 0.05); s.lineTo(x + CH, CHAMBER_TOP - q); s.quadraticCurveTo(x + CH, CHAMBER_TOP, x + CH - q, CHAMBER_TOP);
      s.lineTo(x - CH + q, CHAMBER_TOP); s.quadraticCurveTo(x - CH, CHAMBER_TOP, x - CH, CHAMBER_TOP - q); s.lineTo(x - CH, 0.05);
    }
    s.closePath();
    add(lock, extrude(s, 1, 0.07), mat.shell);
    add(lock, extrude(rounded(-W, BOTTOM, W, TOP, r), 1.1, 0.12), mat.shell, 0, 0, -1);
    const wall = add(lock, new PlaneGeometry(W * 2 - 1, CHAMBER_TOP + 0.1), mat.dark, 0, CHAMBER_TOP / 2, -0.94);
    wall.castShadow = false;
  }

  // cylinder: a black section face in front, a hot round back that shows when it turns
  const plug = new Group(); plug.position.y = AXIS; lock.add(plug);
  {
    const x0 = -W - 0.3, x1 = right - 0.06, y0 = -R, y1 = R, kTop = 0.2, kBot = -0.85, g = 0.06;
    const shapes = [];
    let from = x0;
    [...xs, null].forEach((x) => { const to = x === null ? x1 : x - CH; shapes.push(rounded(from, kTop, to, y1, g)); if (x !== null) from = x + CH; });
    const floor = new Shape();
    floor.moveTo(x0, y0); floor.lineTo(x1, y0); floor.lineTo(x1, kTop + 0.1); floor.lineTo(xs[N - 1] + 0.62, kTop + 0.1); floor.lineTo(xs[N - 1] + 0.62, kBot); floor.lineTo(x0, kBot); floor.closePath();
    shapes.push(floor);
    add(plug, extrude(shapes, 0.42, 0.03), mat.gloss);
    const half = (r, len, x, z) => {
      const c = new CylinderGeometry(r, r, len, small ? 40 : 72, 1, false, Math.PI / 2, Math.PI); c.rotateZ(Math.PI / 2);
      return add(plug, c, mat.hot, x, 0, z);
    };
    half(R - 0.04, x1 - x0 - 0.02, (x0 + x1) / 2, -0.12);
    half(1.42, 0.3, x0 + 0.13, -0.3);
    add(plug, new PlaneGeometry(0.3, 2.84), mat.hot, x0 + 0.13, 0, -0.3);
    const b = add(plug, new PlaneGeometry(x1 - x0 - 0.1, R * 2 - 0.1), mat.dark, (x0 + x1) / 2, 0, -0.4); b.castShadow = false;
  }

  // pins
  const capsule = (h, r, tip) => {                     // lathe, origin at the bottom
    const p = [new Vector2(0, 0)];
    for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; p.push(new Vector2(r * (0.25 + 0.75 * Math.sin(a)), tip * (1 - Math.cos(a)))); }
    p.push(new Vector2(r, h - 0.05), new Vector2(r - 0.015, h - 0.015), new Vector2(r - 0.05, h), new Vector2(0, h));
    return new LatheGeometry(p, small ? 24 : 40);
  };
  const helix = (len, r, turns, wire) => {
    const pts = Array.from({ length: turns * 12 + 1 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return new Vector3(Math.cos(a) * r, (i / (turns * 12)) * len, Math.sin(a) * r); });
    return new TubeGeometry(new CatmullRomCurve3(pts), turns * (small ? 14 : 22), wire, 6);
  };
  const springGeo = helix(1, PIN_R - 0.06, 6, 0.032);
  const driverGeo = capsule(DRIVER_H, PIN_R, 0.06);
  const pins = xs.map((x, i) => {
    const len = -REST - needs[i];
    const m = mat.hot.clone(); m.emissive = new Color(0xff3300); m.emissiveIntensity = 0;
    return {
      x, need: needs[i], len, m, l: 0, v: 0, d: 0, dv: 0, set: false,
      key: add(plug, capsule(len, PIN_R, 0.2), m, x, 0, -0.08),
      driver: add(lock, driverGeo, mat.shell, x, 0, -0.08),
      spring: add(lock, springGeo, mat.chrome, x, 0, -0.08),
    };
  });

  // pick: its tip is the origin
  const pick = new Group(); lock.add(pick);
  {
    const p = [[-14, -0.6], [-6, -0.6], [-1.2, -0.6], [-0.45, -0.59], [-0.13, -0.48], [-0.02, -0.24], [0, -0.06]].map(([x, y]) => new Vector3(x, y, 0));
    add(pick, new TubeGeometry(new CatmullRomCurve3(p, false, 'catmullrom', 0.3), small ? 40 : 80, 0.062, 8), mat.chrome);
    add(pick, new SphereGeometry(0.066, 12, 10), mat.chrome, 0, -0.05);
    add(pick, new RoundedBoxGeometry(5, 0.42, 0.26, 4, 0.12), mat.hot, -W - 5.6, -0.6);
  }
  const tip = { x: -W - 0.6, y: TIP_LOW };

  // ---------- small objects around: spare parts and game pieces ----------
  const cells = (list) => { const g = new Group(); const b = new RoundedBoxGeometry(0.5, 0.5, 0.5, 3, 0.09); const cx = list.reduce((a, c) => a + c[0], 0) / list.length, cy = list.reduce((a, c) => a + c[1], 0) / list.length; return (m) => { list.forEach(([x, y]) => add(g, b, m, (x - cx) * 0.5, (y - cy) * 0.5)); return g; }; };
  const one = (geo, m) => { const g = new Group(); geo.center(); add(g, geo, m); return g; };
  const keyGeo = () => {
    const s = new Shape(); s.absarc(0, 0, 0.42, 0.32, Math.PI * 2 - 0.32, false);
    s.lineTo(0.75, -0.13); s.lineTo(0.82, -0.27); s.lineTo(0.96, -0.27); s.lineTo(1.02, -0.13); s.lineTo(1.12, -0.32); s.lineTo(1.28, -0.32); s.lineTo(1.34, -0.13); s.lineTo(1.5, 0); s.lineTo(1.36, 0.13); s.closePath();
    const h = new Path(); h.absarc(-0.12, 0, 0.16, 0, Math.PI * 2, true); s.holes.push(h);
    return extrude(s, 0.18, 0.045);
  };
  // home: fractions of the visible half width / half height, then depth
  const T = [[0, 0], [1, 0], [2, 0], [1, 1]], L = [[0, 0], [0, 1], [0, 2], [1, 0]], S = [[0, 0], [1, 0], [1, 1], [2, 1]];
  const defs = small ? [
    [cells(T)(mat.hot), 0.62, 0.84, 0.4, 0.62], [one(keyGeo(), mat.chrome), -0.6, 0.84, 0.6, 0.7],
    [cells(S)(mat.gloss), -0.62, -0.8, 0.5, 0.62], [one(new SphereGeometry(0.26, 24, 18), mat.pearl), 0.84, -0.72, 0.8, 0.26],
    [one(capsule(0.9, 0.24, 0.18), mat.shell), 0.08, 0.92, 0, 0.45],
  ] : [
    [cells(T)(mat.hot), 0.74, 0.56, 0.4, 0.75], [cells(L)(mat.shell), -0.82, 0.5, -0.4, 0.8],
    [cells(S)(mat.gloss), 0.86, -0.42, 0.9, 0.75], [one(keyGeo(), mat.chrome), -0.62, 0.74, 0.8, 0.75],
    [one(keyGeo(), mat.hot), 0.63, -0.72, 0.6, 0.75], [one(capsule(1, 0.27, 0.2), mat.shell), 0.93, 0.16, -0.6, 0.5],
    [one(helix(1, 0.24, 6, 0.045), mat.chrome), -0.92, -0.05, 0.2, 0.55], [one(new SphereGeometry(0.34, 32, 24), mat.pearl), -0.7, -0.78, 1, 0.34],
    [one(new SphereGeometry(0.2, 24, 18), mat.hot), 0.6, 0.86, 1.2, 0.2], [one(capsule(0.8, 0.24, 0.2), mat.gloss), -0.88, -0.62, -0.3, 0.45],
  ];
  const bits = defs.map(([o, fx, fy, z, r], i) => {
    scene.add(o);
    o.rotation.set(i * 1.3, i * 0.9 + 0.4, i * 2.1);
    return { o, fx, fy, r, home: new Vector3(0, 0, z), p: new Vector3(), v: new Vector3(), w: new Vector3(0.12, 0.16, 0.08).multiplyScalar(i % 2 ? 1 : -1), ph: i * 1.7, m: r * r * 3 };
  });

  // ---------- layout ----------
  const view = { w: 1, h: 1 };
  let lockScreen = { x: 0, y: 0 };
  let placed = false;
  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const halfTan = Math.tan((camera.fov * Math.PI) / 360);
    const needH = small ? 7.2 : 5.7, needW = W * 2 + (small ? 0.9 : 1.6);
    const dist = Math.max(needH / 2 / halfTan, needW / 2 / halfTan / camera.aspect);
    camera.position.set(0, 0, dist);
    camera.updateProjectionMatrix();
    view.h = dist * halfTan; view.w = view.h * camera.aspect;
    bits.forEach((b) => { b.home.x = b.fx * Math.min(view.w, 9.5); b.home.y = b.fy * view.h; if (!placed) b.p.copy(b.home); });
    placed = true;
    dirty = true;
  }

  // ---------- pointer ----------
  const ray = new Raycaster(), ndc = new Vector2(9, 9), o3 = new Vector3(), d3 = new Vector3();
  const ptr = { on: false, x: 0, y: 0, wx: 0, wy: 0, vx: 0, vy: 0, engaged: -1, col: -1 };
  let touched = false, unlocked = false, auto = null, dirty = true;
  const look = { x: 0, y: 0 };

  function local(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    o3.copy(ray.ray.origin); d3.copy(ray.ray.direction).add(o3);
    lock.worldToLocal(o3); lock.worldToLocal(d3); d3.sub(o3);
    const t = -o3.z / d3.z;
    return { x: o3.x + d3.x * t, y: o3.y + d3.y * t };
  }
  const column = (x) => { const i = Math.round(x / PITCH + (N - 1) / 2); return i >= 0 && i < N && Math.abs(x - xs[i]) < 0.46 ? i : -1; };
  function touch() { if (!touched) { touched = true; hint.classList.add('is-spent'); } }

  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const p = local(e);
    ptr.x = p.x; ptr.y = p.y; ptr.on = true;
    const c = p.y < 1.6 && p.y > BOTTOM ? column(p.x) : -1;
    if (c !== ptr.col) { ptr.col = c; ptr.engaged = -1; if (c >= 0 && !pins[c].set) pins[c].v += 1.1; }
    // the pick catches a pin from below, the way a real one does
    if (c >= 0 && p.y < REST + 0.5) ptr.engaged = c;
  }, { passive: true });
  stage.addEventListener('pointerleave', () => { ptr.on = false; ptr.col = ptr.engaged = -1; });
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return;
    const p = local(e);
    if (Math.abs(p.x) > W + 0.2 || p.y > TOP + 0.2 || p.y < BOTTOM - 0.2) return shove(e);
    push(clamp(Math.round(p.x / PITCH + (N - 1) / 2), 0, N - 1));
  });
  hint.addEventListener('click', () => push(pins.findIndex((p) => !p.set)));

  // a tap on empty space still moves the small objects
  function shove(e) {
    if (reduced) return;
    const r = canvas.getBoundingClientRect();
    const x = (((e.clientX - r.left) / r.width) * 2 - 1) * view.w, y = -(((e.clientY - r.top) / r.height) * 2 - 1) * view.h;
    bits.forEach((b) => { const dx = b.p.x - x, dy = b.p.y - y, d = Math.hypot(dx, dy) || 1; if (d < 3) { const f = (1 - d / 3) * 7 / d; b.v.x += dx * f; b.v.y += dy * f; b.w.x += dy; b.w.y += dx; } });
  }

  function push(i) {
    if (i < 0 || unlocked || pins[i].set) return;
    touch();
    if (reduced) { const p = pins[i]; p.l = p.need; p.d = p.need; setPin(p); tip.x = p.x; tip.y = TIP_LOW; dirty = true; return; }
    auto = { i, t: 0 };
  }
  function setPin(p) {
    p.set = true; p.v = 0; p.dv = 2.2;
    if (!reduced) gsap.fromTo(p.m, { emissiveIntensity: 1.6 }, { emissiveIntensity: 0.22, duration: 0.9, ease: 'power2.out' });
    else p.m.emissiveIntensity = 0.22;
    if (pins.every((q) => q.set)) unlock();
  }

  function unlock() {
    unlocked = true; auto = null;
    onOpen?.();
    if (reduced) { plug.rotation.x = Math.PI; glow.uniforms.hot.value = 0.5; pick.visible = false; dirty = true; return; }
    const since = performance.now();
    gsap.timeline()
      .to(tip, { x: -W - 7, duration: 0.55, ease: 'power2.in' }, 0.12)
      .to(lock.position, { x: 0.05, duration: 0.05, repeat: 5, yoyo: true }, 0.42)
      .add(() => bits.forEach((b) => { const d = Math.hypot(b.p.x, b.p.y) || 1; b.v.x += (b.p.x / d) * 7; b.v.y += (b.p.y / d) * 7; b.w.set(b.p.y, b.p.x, 3); }), 0.95)
      .to(plug.rotation, { x: Math.PI, duration: 1.05, ease: 'back.inOut(1.5)' }, 0.5)
      .to(flash, { intensity: 26, duration: 0.3, ease: 'power2.in' }, 0.85)
      .to(glow.uniforms.hot, { value: 1, duration: 0.45, ease: 'power2.out' }, 0.95)
      .to(flash, { intensity: 5, duration: 0.7, ease: 'power2.out' }, 1.15)
      .add(() => { const r = canvas.getBoundingClientRect(); if (visible) onUnlock({ since, x: r.left + lockScreen.x * r.width, y: r.top + lockScreen.y * r.height }); }, 1.6);
  }
  function reset() {
    unlocked = false; pick.visible = true;
    pins.forEach((p) => { p.set = false; p.l = p.v = p.d = p.dv = 0; p.m.emissiveIntensity = 0; });
    plug.rotation.x = 0; flash.intensity = 0; glow.uniforms.hot.value = 0; lock.position.x = 0; tip.x = -W - 0.6; tip.y = TIP_LOW;
  }

  // ---------- simulation ----------
  let time = 0, lastY = scrollY, away = 0;
  function moveTip(dt) {
    if (unlocked) return;
    let tx, ty = TIP_LOW;
    if (auto) {
      const p = pins[auto.i]; auto.t += dt; tx = p.x;
      if (Math.abs(tip.x - tx) < 0.1) ty = REST + p.need + 0.12;
      if (p.set || auto.t > 2.5) auto = null;
    } else if (ptr.on && ptr.x > -W - 2.5 && ptr.x < W + 1.2 && ptr.y > BOTTOM - 0.8 && ptr.y < TOP + 0.5) {
      const c = ptr.engaged;
      tx = c >= 0 ? xs[c] : clamp(ptr.x, -W - 1, xs[N - 1] + 0.4);
      if (c >= 0 && !pins[c].set) { if (Math.abs(tip.x - tx) < 0.14) ty = clamp(ptr.y, TIP_LOW, REST + pins[c].need + 0.12); } else ty = clamp(ptr.y, TIP_LOW - 0.03, TIP_LOW);
    } else tx = xs[0] - 0.75 + Math.sin(time * 0.9) * 0.12;
    // never drag the tip sideways through a pin
    if (tip.y > TIP_LOW + 0.05 && Math.abs(tip.x - tx) > 0.14) { ty = TIP_LOW; tx = tip.x; }
    tip.x = damp(tip.x, tx, auto ? 13 : 16, dt); tip.y = damp(tip.y, ty, auto ? 11 : 18, dt);
  }
  function movePins(dt) {
    pins.forEach((p, i) => {
      if (!p.set) {
        const near = ptr.on ? clamp(1 - Math.hypot(ptr.x - p.x, (ptr.y + 0.8) * 0.8) / 2, 0, 1) : 0;
        const wave = Math.max(0, Math.sin(time * 1.5 - i * 0.75)) ** 8 * 0.07;
        const want = Math.min(near * near * 0.13 + wave, p.need * 0.6);
        p.v += ((want - p.l) * 190 - p.v * 13) * dt; p.l += p.v * dt;
        const contact = Math.abs(tip.x - p.x) < 0.3 ? tip.y - REST : 0;
        if (contact > 0.02) touch();
        const floor = Math.max(0, contact);
        if (p.l < floor) { p.l = floor; if (p.v < 0) p.v *= -0.25; }
        if (contact >= p.need) { p.l = p.need; setPin(p); }
        else if (p.l > p.need * 0.92 && contact < p.need) { p.l = p.need * 0.92; p.v = Math.min(p.v, 0); }
        p.d = p.l;
      } else {                                         // the driver rings above the shear line
        p.l = p.need; p.dv += ((p.need - p.d) * 260 - p.dv * 9) * dt; p.d += p.dv * dt;
        if (p.d < p.need) { p.d = p.need; p.dv *= -0.35; }
      }
    });
  }
  const c3 = new Vector3();
  function moveBits(dt) {
    ray.setFromCamera(ndc, camera);
    bits.forEach((b, i) => {
      const { p, v, home } = b;
      v.x += (home.x + Math.sin(time * 0.5 + b.ph) * 0.12 - p.x) * 3.2 * dt;
      v.y += (home.y + Math.cos(time * 0.6 + b.ph) * 0.14 - p.y) * 3.2 * dt;
      v.z += (home.z - p.z) * 3.2 * dt;
      if (ptr.on) {
        const k = (p.z - ray.ray.origin.z) / ray.ray.direction.z;
        c3.copy(ray.ray.direction).multiplyScalar(k).add(ray.ray.origin);
        const dx = p.x - c3.x, dy = p.y - c3.y, d = Math.hypot(dx, dy) || 0.001, reach = b.r + 0.9;
        if (d < reach) { const f = (1 - d / reach) * 46 * dt / d; v.x += dx * f; v.y += dy * f; v.z -= 6 * (1 - d / reach) * dt; b.w.x -= dy * f * 0.9; b.w.y += dx * f * 0.9; }
      }
      for (let j = i + 1; j < bits.length; j++) {
        const q = bits[j]; c3.subVectors(p, q.p); const d = c3.length(), min = b.r + q.r;
        if (d < min && d > 0.001) {
          c3.divideScalar(d); const s = min - d, t = b.m + q.m; p.addScaledVector(c3, (s * q.m) / t); q.p.addScaledVector(c3, (-s * b.m) / t);
          const rel = c3.dot(v) - c3.dot(q.v);
          if (rel < 0) { const im = (-1.5 * rel) / (1 / b.m + 1 / q.m); v.addScaledVector(c3, im / b.m); q.v.addScaledVector(c3, -im / q.m); }
        }
      }
      // the housing is solid
      const nx = clamp(p.x, -W, W), ny = clamp(p.y, -2.4, 2.4), dx = p.x - nx, dy = p.y - ny, d = Math.hypot(dx, dy);
      if (d < b.r) {
        if (d > 0.001) { const ux = dx / d, uy = dy / d; p.x = nx + ux * b.r; p.y = ny + uy * b.r; const vn = v.x * ux + v.y * uy; if (vn < 0) { v.x -= 1.5 * vn * ux; v.y -= 1.5 * vn * uy; } }
        else if (W - Math.abs(p.x) < 2.4 - Math.abs(p.y)) v.x += Math.sign(p.x) * 20 * dt; else v.y += Math.sign(p.y) * 20 * dt;
      }
      v.multiplyScalar(Math.exp(-1.7 * dt)); const sp = v.length(); if (sp > 14) v.multiplyScalar(14 / sp);
      p.addScaledVector(v, dt);
      b.w.multiplyScalar(Math.exp(-0.9 * dt)); if (b.w.length() < 0.2) b.w.setLength(0.2);
      b.o.rotation.x += b.w.x * dt; b.o.rotation.y += b.w.y * dt; b.o.rotation.z += b.w.z * dt;
    });
  }
  function apply() {
    pins.forEach((p) => {
      p.key.position.y = REST + p.l - AXIS;
      const base = REST + p.d + p.len;
      p.driver.position.y = base + 0.012;
      p.spring.position.y = base + DRIVER_H + 0.02; p.spring.scale.y = CHAMBER_TOP - 0.02 - p.spring.position.y;
    });
    pick.position.set(tip.x, tip.y, -0.08);
    bits.forEach((b) => b.o.position.copy(b.p));
    const s = reduced ? 0 : 1;
    lock.rotation.y = (small ? 0.24 : 0.36) + look.x * 0.16 - away * 0.55 + Math.sin(time * 0.55) * 0.05 * s;
    lock.rotation.x = 0.13 - look.y * 0.09 + away * 0.38 + Math.sin(time * 0.7 + 1) * 0.025 * s;
    lock.rotation.z = Math.sin(time * 0.45) * 0.012 * s;
    lock.position.y = 0.42 + Math.sin(time * 0.8) * 0.06 * s;
    c3.set(0, AXIS, 0); lock.updateMatrixWorld(); lock.localToWorld(c3).project(camera);
    lockScreen = { x: (c3.x + 1) / 2, y: (1 - c3.y) / 2 };
    if (!touched) {                                    // the hint sits in the keyway, right under the pins
      c3.set(small ? 0.55 : PITCH * 1.1, -1.72, 0); lock.localToWorld(c3).project(camera);
      hint.style.transform = `translate(${((c3.x + 1) / 2) * stage.clientWidth}px, ${((1 - c3.y) / 2) * stage.clientHeight}px) translate(-50%, -50%)`;
    }
  }

  // ---------- loop: runs only while the stage is on screen; lowers resolution if frames are slow ----------
  let visible = true, slow = 0, frames = 0;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (!visible && unlocked) { gsap.killTweensOf([tip, plug.rotation, flash, glow.uniforms.hot, lock.position]); reset(); dirty = true; }
  }).observe(stage);
  new ResizeObserver(layout).observe(stage);

  function frame(_, ms) {
    if (!visible) return;
    if (reduced) { if (dirty) { dirty = false; apply(); renderer.render(scene, camera); } return; }
    const dt = Math.min(ms / 1000, 0.05);
    time += dt;
    look.x = damp(look.x, ptr.on ? clamp(ndc.x, -1, 1) : 0, 3.5, dt); look.y = damp(look.y, ptr.on ? clamp(ndc.y, -1, 1) : 0, 3.5, dt);
    moveTip(dt);
    const steps = Math.ceil(dt / 0.009);
    for (let i = 0; i < steps; i++) movePins(dt / steps);
    // scrolling leaves the loose parts behind for a moment and tips the lock over
    const dy = clamp(scrollY - lastY, -90, 90); lastY = scrollY;
    if (dy) bits.forEach((b, i) => { b.v.y -= dy * (0.016 + (i % 3) * 0.008); b.w.x += dy * 0.02; });
    away = damp(away, clamp(scrollY / (stage.clientHeight || 1), 0, 1), 9, dt);
    moveBits(dt); apply();
    renderer.render(scene, camera);
    if (++frames > 60) { slow = ms > 21 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; renderer.setPixelRatio(dpr); layout(); } }
  }

  layout(); apply();
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  canvas.addEventListener('webglcontextlost', () => { stage.classList.remove('is-live'); gsap.ticker.remove(frame); });
  gsap.ticker.add(frame);
  stage.classList.add('is-live');
  hint.hidden = false;
}
