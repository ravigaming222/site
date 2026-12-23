// The hunt: four flags on the page, four pins that show how many are found.
import { foundCount, foundList, onChange } from './state.js';

export function initChallenge() {
  const pins = [...document.querySelectorAll('#flagPins .flag-pin')], count = document.getElementById('flagCount');
  const show = () => {
    const n = foundCount();
    foundList().forEach((on, i) => pins[i].classList.toggle('is-found', on));
    count.textContent = n === pins.length ? 'All four found. Nicely done.' : `${n} of ${pins.length} found`;
  };
  onChange(show); show();
  document.getElementById('flagStart').addEventListener('click', () => {
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => document.getElementById('termIn').focus({ preventScroll: true }), 60);   // after the jump, which moves the focus itself
  });

  // flag two waits here for whoever opens the console
  console.log('%cYou opened the console. Good instinct.', 'font: 600 20px sans-serif; color: #ff4b1f');
  console.log('This one is wrapped, the terminal on the page can unwrap it: ZmxhZ3tjb25zb2xlX2lzX2FfZG9vcl90b299');
}
