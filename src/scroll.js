// Motion tied to the scroll. Nothing here runs under reduced motion, and without scripts everything simply stands in place.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initCovers } from './covers.js';

const all = (s, root = document) => [...root.querySelectorAll(s)];

// "Projects" -> letters that rise out of the line; screen readers keep the whole word
function split(el) {
  const text = [...el.childNodes].find((n) => n.nodeType === 3);
  const word = text.data.trim(), line = document.createElement('span'), sr = document.createElement('span');
  sr.className = 'visually-hidden'; sr.textContent = word;
  line.className = 'split'; line.setAttribute('aria-hidden', 'true');
  const letters = [...word].map((c) => { const s = document.createElement('span'); s.textContent = c; line.append(s); return s; });
  text.replaceWith(sr, line);
  return letters;
}

export function initScroll({ lenis }) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  lenis?.on('scroll', ScrollTrigger.update);
  const wide = matchMedia('(min-width: 45.01rem)').matches;
  const scrub = (trigger, start, end) => ({ trigger, start, end, scrub: true });

  // the hero sinks back as the page moves on
  gsap.to('.stage', { scale: 0.9, yPercent: 6, ease: 'none', scrollTrigger: scrub('.hero', 'top top', 'bottom top') });
  gsap.to('.hero h1', { xPercent: wide ? 6 : 0, ease: 'none', scrollTrigger: scrub('.hero', 'top top', 'bottom top') });

  // section names rise letter by letter
  all('main h2:not(.hunt__title)').forEach((h) => gsap.from(split(h), {
    yPercent: 115, rotation: 9, duration: 1, ease: 'expo.out', stagger: 0.035,
    scrollTrigger: { trigger: h, start: 'top 88%', once: true },
  }));

  // facts glide in from different distances, the terminal comes from the other side
  all('.now__facts > div').forEach((d, i) => gsap.from(d, { x: wide ? -90 - i * 70 : -40 - i * 24, opacity: 0.15, ease: 'none', scrollTrigger: scrub(d, 'top 100%', 'top 76%') }));
  gsap.from('.term', { y: 110, rotation: wide ? 2.5 : 0, ease: 'none', scrollTrigger: scrub('.now', 'top 100%', 'top 38%') });

  // software cards rise flat, the second one a step later; both are in line before they are read
  all('.group__list > .project:not(.project--game)').forEach((p, i) => {
    const lead = p.parentElement.children[wide ? 0 : i];
    gsap.from(p, { y: wide ? 70 + i * 90 : 50, ease: 'none', scrollTrigger: scrub(lead, 'top 100%', 'top 62%') });
  });

  // the game opens up like a gate
  all('.game__stage').forEach((s) => {
    const side = { v: wide ? 24 : 12 };
    gsap.to(side, { v: 0, ease: 'none', onUpdate() { s.style.clipPath = side.v > 0.02 ? `inset(${side.v * 0.45}% ${side.v}% round var(--radius-card))` : ''; }, scrollTrigger: scrub(s, 'top 96%', 'top 22%') });
  });
  // three story frames slide in one after another
  all('.strip').forEach((s) => gsap.from(s.children, { x: wide ? 260 : 70, rotation: wide ? 5 : 2, opacity: 0, ease: 'power2.out', stagger: 0.25, scrollTrigger: scrub(s, 'top 100%', 'top 55%') }));

  // keys drop onto the board
  gsap.from('.keycap', { y: -90, opacity: 0, duration: 0.7, ease: 'bounce.out', stagger: 0.06, clearProps: 'transform,opacity', scrollTrigger: { trigger: '.kit', start: 'top 78%', once: true } });

  initCovers();

  // the hunt: the line comes from the left, the pins drop into their holes
  gsap.from('.hunt__title', { x: wide ? -120 : -40, opacity: 0, ease: 'power2.out', scrollTrigger: scrub('.hunt', 'top 100%', 'top 60%') });
  gsap.from('.flag-slot', { y: -120, opacity: 0, duration: 0.8, ease: 'bounce.out', stagger: 0.09, clearProps: 'transform,opacity', scrollTrigger: { trigger: '.hunt__pins', start: 'top 85%', once: true } });

  // the last block rises over the page
  gsap.from('.contact__stage', { scale: 0.84, y: 90, ease: 'none', scrollTrigger: scrub('.contact', 'top 100%', 'top 25%') });
  gsap.from('.contact__list a', { x: -70, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.07, clearProps: 'transform,opacity', scrollTrigger: { trigger: '.contact__list', start: 'top 92%', once: true } });

  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}
