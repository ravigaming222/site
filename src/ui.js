// Behaviour of the page around the 3D scenes.
import gsap from 'gsap';

const all = (s, root = document) => [...root.querySelectorAll(s)];

export function initUI({ reduced }) {
  // ---------- header: steps aside on the way down, returns on the way up ----------
  const head = document.querySelector('.site-head');
  let last = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - last) < 6) return;
    head.classList.toggle('is-away', y > last && y > 200 && !head.contains(document.activeElement));
    last = y;
  }, { passive: true });
  head.addEventListener('focusin', () => head.classList.remove('is-away'));

  // the dark pill marks the section on screen
  const pills = all('.site-nav .pill');
  const spy = new IntersectionObserver((es) => es.forEach((e) => {
    const pill = pills.find((p) => p.hash === '#' + e.target.id);
    if (e.isIntersecting) pill.setAttribute('aria-current', 'location'); else pill.removeAttribute('aria-current');
    const now = pills.find((p) => p.hasAttribute('aria-current')) || pills[0];
    pills.forEach((p) => p.classList.toggle('pill--solid', p === now));
  }), { rootMargin: '-45% 0px -55% 0px' });
  pills.forEach((p) => spy.observe(document.querySelector(p.hash)));

  // ---------- covers: the tool shows what it does on hover, or when centred on touch screens ----------
  const covers = all('.cover');
  const hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!reduced) {
    // src/covers.js runs them with the scroll
  } else if (!hover) {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-on', e.isIntersecting)), { rootMargin: '-38% 0px -38% 0px' });
    covers.forEach((c) => io.observe(c));
  } else {
    covers.forEach((c) => {
      c.addEventListener('pointerenter', () => c.classList.add('is-on'));
      c.addEventListener('pointerleave', () => c.classList.remove('is-on'));
      const project = c.closest('.project');
      project.addEventListener('focusin', () => c.classList.add('is-on'));
      project.addEventListener('focusout', () => c.classList.remove('is-on'));
    });
  }

  // ---------- keycaps: a real keyboard presses them too (R for Rust, C for C / C++ ...) ----------
  const caps = all('.keycap');
  const press = (cap, on) => cap.classList.toggle('is-down', on);
  const byLetter = new Map();
  caps.forEach((c) => { const k = c.textContent.trim()[0].toLowerCase(); if (!byLetter.has(k)) byLetter.set(k, c); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
    const c = byLetter.get(e.key.toLowerCase()); if (c) press(c, true);
  });
  addEventListener('keyup', (e) => { const c = byLetter.get(e.key.toLowerCase()); if (c) press(c, false); });
  addEventListener('blur', () => caps.forEach((c) => press(c, false)));
}
