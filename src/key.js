// The key in the contact block: hangs on a spring, follows the pointer, turns when a contact is chosen.
import { Group, Mesh, Path, PerspectiveCamera, Scene, Shape } from 'three';
import gsap from 'gsap';
import { isOpen, onChange } from './state.js';
import { addLight, clamp, damp, extrude, isSmall, makeMaterials, makeRenderer } from './kit3d.js';

export async function initKey({ stage, canvas, rows, reduced }) {
  const small = isSmall();
  const renderer = makeRenderer(canvas, { shadows: !small, maxDpr: small ? 1.5 : 1.75, alpha: true });
  const scene = new Scene(), camera = new PerspectiveCamera(18, 1, 1, 60);
  addLight(scene, renderer, { shadows: !small, reach: 5 });
  const mat = makeMaterials();
  Object.assign(mat.chrome, { roughness: 0.42, metalness: 0.55 }); mat.chrome.color.set(0xe3e9ec);   // brushed: it has to read on a dark block
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };

  // a key cut for the lock in the hero: five notches, five pins
  const key = new Group(); scene.add(key);
  {
    const s = new Shape(), w = 0.36, tip = -3.1, top = 0.55;
    s.moveTo(-w, top); s.lineTo(-w, tip + 0.3); s.lineTo(0, tip); s.lineTo(w * 0.7, tip + 0.3);
    [0.42, 0.26, 0.55, 0.33, 0.48].forEach((cut, i) => { const y = tip + 0.46 + i * 0.5; s.lineTo(w, y); s.lineTo(w + 0.24 - cut * 0.7, y + 0.16); s.lineTo(w + 0.24 - cut * 0.7, y + 0.27); s.lineTo(w, y + 0.4); });
    s.lineTo(w, top); s.closePath();
    add(key, extrude(s, 0.3, 0.05, small), mat.chrome, 0, 0, 0.15);
    const R = 1.15, bow = new Shape(); bow.absarc(0, 0, R, 0, Math.PI * 2, false);
    const hole = new Path(); hole.absarc(0, 0.42, 0.36, 0, Math.PI * 2, true); bow.holes.push(hole);
    add(key, extrude(bow, 0.62, 0.16, small, small ? 28 : 48), mat.hot, 0, 1.5, 0.31);
    const collar = new Shape(); collar.moveTo(-0.52, 0); collar.lineTo(0.52, 0); collar.lineTo(0.52, 0.34); collar.lineTo(-0.52, 0.34); collar.closePath();
    add(key, extrude(collar, 0.5, 0.07, small), mat.shell, 0, 0.12, 0.25);
  }

  // once the big lock has been opened, the key wears the other colours: a hot blade and a pale bow
  const colours = { hot: mat.hot.color.clone(), chrome: mat.chrome.color.clone() };
  function paint(now) {
    const open = isOpen(), pairs = [[mat.hot.color, open ? colours.chrome : colours.hot], [mat.chrome.color, open ? colours.hot : colours.chrome]];
    pairs.forEach(([c, to]) => (now || reduced ? c.copy(to) : gsap.to(c, { r: to.r, g: to.g, b: to.b, duration: 0.8 })));
    dirty = true;
  }

  let view = { w: 1, h: 1 }, home = { x: 0, y: 0 }, dirty = true, visible = false;
  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const halfTan = Math.tan((camera.fov * Math.PI) / 360);
    const dist = 6.7 / 2 / halfTan;
    camera.position.set(0, 0, dist); camera.updateProjectionMatrix();
    view = { h: 3.35, w: 3.35 * camera.aspect };
    home = { x: small ? 0 : view.w * 0.56, y: 0.1 };
    dirty = true;
  }

  const ptr = { on: false, x: 0, y: 0, vx: 0, vy: 0 };
  const rot = { x: 0.12, y: -0.55, z: 0.5, vx: 0, vy: 0, vz: 0, turn: 0, vt: 0 };
  let turnTo = 0, time = 0, lastY = scrollY;
  stage.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    if (e.pointerType !== 'touch') { rot.vy += clamp(e.movementX, -40, 40) * 0.012; rot.vz -= clamp(e.movementY, -40, 40) * 0.004; }
    ptr.on = true;
  }, { passive: true });
  stage.addEventListener('pointerleave', () => { ptr.on = false; });
  const turn = (on) => { turnTo = on ? Math.PI : 0; dirty = true; };
  rows.forEach((a) => {
    a.addEventListener('pointerenter', () => turn(true)); a.addEventListener('pointerleave', () => turn(false));
    a.addEventListener('focus', () => turn(true)); a.addEventListener('blur', () => turn(false));
  });

  function apply() {
    const s = reduced ? 0 : 1;
    key.position.set(home.x, home.y + Math.sin(time * 0.8) * 0.08 * s, 0);
    key.rotation.set(rot.x + Math.sin(time * 0.6) * 0.05 * s, 0, rot.z);
    key.rotateY(rot.y + rot.turn);
  }
  function frame(_, ms) {
    if (!visible) return;
    if (reduced) { if (dirty) { dirty = false; apply(); renderer.render(scene, camera); } return; }
    const dt = Math.min(ms / 1000, 0.05); time += dt;
    const dy = clamp(scrollY - lastY, -80, 80); lastY = scrollY; rot.vy += dy * 0.045; rot.vz += dy * 0.006;   // the scroll swings it
    const n = Math.ceil(dt / 0.012), h = dt / n;
    for (let i = 0; i < n; i++) {
      rot.vy += ((-0.55 + (ptr.on ? ptr.x * 0.35 : 0) - rot.y) * 14 - rot.vy * 3.2) * h; rot.y += rot.vy * h;
      rot.vz += ((0.5 + (ptr.on ? ptr.x * -0.08 : 0) - rot.z) * 18 - rot.vz * 4) * h; rot.z += rot.vz * h;
      rot.vt += ((turnTo - rot.turn) * 42 - rot.vt * 8.5) * h; rot.turn += rot.vt * h;
    }
    rot.x = damp(rot.x, 0.12 - (ptr.on ? ptr.y * 0.18 : 0), 3, dt);
    apply(); renderer.render(scene, camera);
  }

  paint(true); onChange((what) => { if (what !== 'flag') paint(); });
  layout(); apply();
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  let greeted = false;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting; dirty = true;
    if (visible && !greeted && !reduced) { greeted = true; rot.turn = -Math.PI * 1.5; }     // it turns once as the block arrives
  }, { threshold: 0.2 }).observe(canvas);
  new ResizeObserver(layout).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => { stage.classList.remove('is-live'); gsap.ticker.remove(frame); });
  gsap.ticker.add(frame);
  stage.classList.add('is-live');
}
