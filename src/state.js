// What a visitor has opened and found. Kept in their own browser, nothing is sent anywhere.
const KEY = 'ravan-lock';
let data = { open: false, found: [] };
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) data = { open: !!d.open, found: Array.isArray(d.found) ? d.found : [] }; } catch { /* storage is off: progress lasts until reload */ }
const listeners = [];
function save(what) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* same */ }
  listeners.forEach((fn) => fn(what));
}
export const onChange = (fn) => listeners.push(fn);
export const isOpen = () => data.open;
export const openLock = () => { if (!data.open) { data.open = true; save('open'); } };
export const reset = () => { data = { open: false, found: [] }; save('reset'); };

// Only hashes of the flags live here (cyrb53): enough to check an answer, not to read it.
export function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
export const FLAGS = ['1bcqn1mkcdi', 'g7xndtf0r3', 'qhxtadb5p2', '8cxlabmiu7'];
export const foundList = () => FLAGS.map((f) => data.found.includes(f));
export const foundCount = () => foundList().filter(Boolean).length;
// 'new' | 'again' | 'wrong'
export function submit(text) {
  const h = hash(text.trim());
  if (!FLAGS.includes(h)) return 'wrong';
  if (data.found.includes(h)) return 'again';
  data.found.push(h); save('flag'); return 'new';
}
