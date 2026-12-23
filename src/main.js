import gsap from 'gsap';
import Lenis from 'lenis';
import { initUI } from './ui.js';
import { initGame } from './game.js';
import { initTerminal } from './terminal.js';
import { initScroll } from './scroll.js';
import { initChallenge } from './challenge.js';
import { openLock } from './state.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);

// ---------- inertial scroll ----------
let lenis = null;
if (!reduced) {
  lenis = new Lenis({
    lerp: 0.1, anchors: true,
    prevent: (n) => n.matches?.('.term-out'),   // scrolls by itself
  });
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(500, 33);
}

// ---------- the reward: colour floods out of the lock and lifts off the projects ----------
// a visitor who scrolls by themselves after the unlock keeps control: no flood, no jump
let lastInput = 0;
['wheel', 'touchmove', 'keydown'].forEach((e) => addEventListener(e, () => { lastInput = performance.now(); }, { passive: true }));

function floodToProjects({ x, y, since }) {
  const cancelled = () => lastInput > since;
  if (cancelled()) return;
  const flood = $('flood');
  const target = $('projects');
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 40;
  const s = { r: 0, up: 0 };
  gsap.timeline({ onComplete() { flood.style.visibility = ''; } })
    .set(flood, { visibility: 'visible' })
    .to(s, { r, duration: 0.65, ease: 'power3.in', onUpdate() { flood.style.clipPath = `circle(${s.r}px at ${x}px ${y}px)`; } })
    .add(() => {
      if (cancelled()) return;
      if (lenis) lenis.scrollTo(target, { immediate: true, force: true });
      else target.scrollIntoView();
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    })
    .to(s, { up: 100, duration: 0.8, ease: 'power4.inOut', delay: 0.08, onUpdate() { flood.style.clipPath = `inset(0 0 ${s.up}% 0)`; } });
}

// ---------- the lock (Three.js) loads after the page itself is readable ----------
const start = () => import('./lock.js')
  .then(({ initLock }) => initLock({ stage: $('stage'), canvas: $('lock'), hint: $('hint'), reduced, onOpen: openLock, onUnlock: floodToProjects }))
  .catch((e) => console.warn('3D lock is unavailable, the still image stays', e));
requestAnimationFrame(() => setTimeout(start, 0));

initTerminal({ reduced });
initChallenge();
initUI({ reduced });
if (!reduced) initScroll({ lenis });
document.querySelectorAll('[data-game]').forEach((el) => initGame(el, { reduced }));

// ---------- the key in the contact block loads only when it is close ----------
const contact = $('contactStage');
const near = new IntersectionObserver(([e]) => {
  if (!e.isIntersecting) return;
  near.disconnect();
  import('./key.js')
    .then(({ initKey }) => initKey({ stage: contact, canvas: $('key'), rows: [...contact.querySelectorAll('a')], reduced }))
    .catch((err) => console.warn('3D key is unavailable', err));
}, { rootMargin: '900px 0px' });
near.observe(contact);
