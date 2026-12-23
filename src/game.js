// Ticking Tom's own rule, applied to the visitor: while you move or scroll, Tom runs;
// stand still and the fuse burns down. Both clips are recorded from the game.
import gsap from 'gsap';

const STILL_AFTER = 700;      // ms without movement before the fuse starts
const BOOM_AT = 3.15;         // second of the "still" clip where the bomb goes off

export function initGame(root, { reduced }) {
  if (reduced) return;                                   // the poster stays
  const stage = root.querySelector('.game__stage');
  const run = stage.querySelector('[data-clip="run"]'), still = stage.querySelector('[data-clip="still"]');
  let visible = false, state = '', moved = 0, boomed = false;

  const play = (v) => v.play().catch(() => {});          // autoplay refused: the poster stays
  function set(next) {
    if (state === next) return;
    state = next;
    if (next === 'run') { still.pause(); play(run); }
    else if (next === 'still') { run.pause(); boomed = false; still.currentTime = 0; play(still); }
    else { run.pause(); still.pause(); }
  }
  // show a clip only once it really has frames, so the change never flashes
  const drawn = (v, fn) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => requestAnimationFrame(fn)) : requestAnimationFrame(fn));
  [run, still].forEach((v) => { v.muted = true; v.addEventListener('playing', () => drawn(v, () => { if (state === v.dataset.clip) stage.dataset.state = state; })); });

  const move = () => { moved = performance.now(); if (visible) set('run'); };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerdown', move, { passive: true });
  addEventListener('scroll', move, { passive: true });
  setInterval(() => { if (visible && state === 'run' && performance.now() - moved > STILL_AFTER) set('still'); }, 120);

  still.addEventListener('timeupdate', () => {
    if (boomed || state !== 'still' || still.currentTime < BOOM_AT) return;
    boomed = true;
    gsap.fromTo(stage, { x: 0, y: 0 }, { keyframes: { x: [0, -14, 11, -8, 5, -2, 0], y: [0, 8, -7, 5, -3, 1, 0] }, duration: 0.55, ease: 'none', clearProps: 'transform' });
  });

  new IntersectionObserver(([e]) => { if (e.isIntersecting) { run.preload = still.preload = 'auto'; } }, { rootMargin: '600px 0px' }).observe(stage);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) move(); else set('off'); }, { threshold: 0.35 }).observe(stage);
}
