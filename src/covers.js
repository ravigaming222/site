// The software covers do their tool's job when the visitor reaches them, and once more on hover.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const all = (s, root) => [...root.querySelectorAll(s)];
// where the cover stands on the page, without the shift of its own entrance
const middle = (n) => { let y = n.offsetHeight / 2; for (let e = n; e; e = e.offsetParent) y += e.offsetTop; return y; };
const el = (cls, text = '') => { const e = document.createElement('span'); e.className = cls; e.textContent = text; return e; };

// IOC Extractor: every indicator lights up, leaves the report and lands in the list
function extractor(cover) {
  const hits = all('.hit', cover), lines = all('.cover__line', cover);
  const list = document.createElement('div'); list.className = 'cover__list';
  const rows = hits.map((hit) => { const row = el('cover__row'), type = el('cover__type', hit.dataset.type), value = el('cover__value', hit.textContent); row.append(type, value); list.append(row); return { type, value }; });
  cover.append(list);
  const css = getComputedStyle(cover), hot = css.getPropertyValue('--color-accent').trim(), ink = css.getPropertyValue('--color-accent-ink').trim();
  return () => {
    const tl = gsap.timeline({ paused: true });
    // everything lights up at once, the words around it go, then all of it moves into the list together
    tl.to(hits, { backgroundColor: hot, color: ink, duration: 0.35, ease: 'power2.out' }, 0)
      .to(lines, { color: 'rgba(0,0,0,0)', duration: 0.35 }, 0.65);
    hits.forEach((hit, i) => {
      const { type, value } = rows[i];
      const from = hit.getClientRects()[0], to = value.getBoundingClientRect(), pad = parseFloat(getComputedStyle(hit).paddingLeft);
      tl.to(hit, { opacity: 0, duration: 0.15 }, 1)
        .fromTo(value, { opacity: 0, backgroundColor: hot, color: ink }, { opacity: 1, duration: 0.12 }, 0.95)
        .fromTo(value, { x: from.left + pad - to.left, y: from.top - to.top }, { x: 0, y: 0, duration: 0.8, ease: 'power3.inOut' }, 1)
        .fromTo(type, { opacity: 0 }, { opacity: 1, duration: 0.35 }, 1.65)
        .to(value, { backgroundColor: 'rgba(0,0,0,0)', color: hot, duration: 0.35 }, 1.85);
    });
    return tl;
  };
}

// Log Sanitizer: the labels slide over all secrets at once
const sanitizer = (cover) => () => gsap.timeline({ paused: true })
  .fromTo(all('.hit', cover), { '--mask': 0 }, { '--mask': 1, duration: 0.8, ease: 'power3.inOut' }, 0.35);

export function initCovers() {
  const hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  all('.cover', document).forEach((cover) => {
    const build = (cover.classList.contains('cover--ioc') ? extractor : sanitizer)(cover);
    let tl = build(), on = false;
    cover.classList.add('is-scrolled');
    // plays once the cover is in view, runs back when the visitor scrolls up past it
    const set = (next) => { on = next; if (on) tl.timeScale(1).play(); else tl.timeScale(2).reverse(); };
    ScrollTrigger.create({ trigger: cover, start: () => middle(cover) - innerHeight * 0.7, end: 'max', onEnter: () => set(true), onLeaveBack: () => set(false) });
    // sizes changed: measure the flights again from the untouched text
    let width = cover.clientWidth;
    const rebuild = () => { const at = tl.progress(); tl.progress(0).kill(); tl = build(); tl.progress(at); set(on); };
    new ResizeObserver(() => { if (cover.clientWidth === width) return; width = cover.clientWidth; rebuild(); }).observe(cover);
    document.fonts?.ready.then(rebuild);
    if (hover) cover.addEventListener('pointerenter', () => { if (on && tl.progress() === 1) tl.restart(); });
  });
}
