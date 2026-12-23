// The mini terminal. All facts come from SITE (index.html); this file holds only the commands.
import { foundCount, foundList, isOpen, onChange, reset, submit } from './state.js';

const $ = (id) => document.getElementById(id);
const external = (u) => /^https?:/i.test(u);
const pad = (s, n) => String(s).padEnd(n, ' ');
const later = (fn, ms) => setTimeout(fn, ms);
const born = performance.now();

export function initTerminal({ reduced }) {
  const box = $('term'), out = $('termOut'), inp = $('termIn'), ghost = $('termGhost'), quick = $('termQuick');
  if (!box) return;
  const PROMPT = 'visitor@ravan:~$ ';
  const hist = []; let hpos = 0, naughty = 0;
  let mode = null;                                       // a running game takes the input lines or the keys
  const typeLabel = Object.fromEntries(SITE.types.map((t) => [t.key, t.label]));

  // ---------- output ----------
  const bottom = () => { out.scrollTop = out.scrollHeight; };
  function push(node) { out.append(node); while (out.children.length > 200) out.firstChild.remove(); bottom(); return node; }
  // a part is a string, { href, text } or { c: class, text }
  function el(cls, parts) {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    parts.forEach((p) => {
      if (typeof p === 'string') return d.append(p);
      const n = document.createElement(p.href ? 'a' : 'span'); n.textContent = p.text;
      if (p.c) n.className = p.c;
      if (p.href) { n.href = p.href; if (external(p.href)) { n.target = '_blank'; n.rel = 'noopener noreferrer'; } }
      d.append(n);
    });
    return push(d);
  }
  const say = (t, cls) => el(cls, [t]);
  const row = (k, v, n = 11) => el('', [{ c: 'key', text: pad(k, n) }, v]);
  const uptime = () => { const s = Math.round((performance.now() - born) / 1000); return s < 60 ? s + 's' : Math.floor(s / 60) + 'm ' + (s % 60) + 's'; };

  const LOCK = ['     ______', '    /  __  \\', '   |  |  |  |', '  _|__|__|__|_', ' |            |', ' |     ()     |', ' |     ||     |', ' |            |', ' |____________|'].join('\n');
  function neofetch() {
    const wrap = document.createElement('div'); wrap.className = 'fetch';
    const art = document.createElement('pre'); art.textContent = LOCK; art.setAttribute('aria-hidden', 'true');
    const info = document.createElement('div');
    const lines = [
      ...SITE.meta.map((m) => [m.label, m.value]),
      ...SITE.toolkit.map((g) => [g.group, g.items.map((i) => i.name).join(', ')]),
      ['Projects', String(SITE.projects.length)],
      ['Uptime', uptime() + ' on this page'],
    ];
    const head = document.createElement('div'); head.className = 'key'; head.textContent = SITE.navName; info.append(head);
    lines.forEach(([k, v]) => { const d = document.createElement('div'), b = document.createElement('span'); b.className = 'dim'; b.textContent = k + ': '; d.append(b, v); info.append(d); });
    wrap.append(art, info); push(wrap);
  }

  // ---------- small security helpers: everything runs in the page ----------
  const defang = (s) => s.replace(/http/gi, (m) => (m === 'HTTP' ? 'HXXP' : 'hxxp')).replace(/\./g, '[.]').replace(/@/g, '[@]');
  const refang = (s) => s.replace(/hxxp/gi, 'http').replace(/\[\.\]|\(\.\)/g, '.').replace(/\[@\]/g, '@');
  const toB64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
  const fromB64 = (s) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
  async function sha256(s) {
    if (!crypto.subtle) return say('sha256: needs a secure (https) page', 'bad');
    const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
    say([...b].map((x) => x.toString(16).padStart(2, '0')).join(''));
  }
  function passgen(a) {
    const n = Math.min(64, Math.max(8, parseInt(a[0], 10) || 20));
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*+-=?@_';
    const limit = 256 - (256 % abc.length), buf = new Uint8Array(1);     // no modulo bias
    let s = '';
    while (s.length < n) { crypto.getRandomValues(buf); if (buf[0] < limit) s += abc[buf[0] % abc.length]; }
    say(s); say(`${n} characters, about ${Math.floor(n * Math.log2(abc.length))} bits. Made in your browser, sent nowhere.`, 'dim');
  }

  // ---------- game: crack the code ----------
  function crack() {
    const digits = [...'0123456789'].sort(() => Math.random() - 0.5).slice(0, 4).join('');
    let left = 8;
    say('A four-digit code, no digit repeats. You have 8 tries.', 'key');
    say('Type a guess, or "quit".', 'dim');
    mode = { line(raw) {
      const g = raw.trim().toLowerCase();
      if (g === 'quit' || g === 'q' || g === 'exit') { mode = null; return say('The code was ' + digits + '.', 'dim'); }
      if (!/^\d{4}$/.test(g) || new Set(g).size < 4) return say('Four different digits, for example 4071.', 'bad');
      const place = [...g].filter((c, i) => digits[i] === c).length, near = [...g].filter((c) => digits.includes(c)).length - place;
      left--;
      if (place === 4) { mode = null; say('Click. It is open, with ' + left + (left === 1 ? ' try' : ' tries') + ' to spare.', 'key'); return say('The big lock at the top is next: goto top', 'dim'); }
      say(`${g}   in place: ${place}   wrong place: ${near}   tries left: ${left}`);
      if (!left) { mode = null; say('Locked out. The code was ' + digits + '. Type "crack" to try again.', 'bad'); }
    } };
  }

  // ---------- game: snake ----------
  let best = 0;
  function snake() {
    const W = 32, H = 15, S = 16;
    const css = getComputedStyle(document.documentElement), hot = css.getPropertyValue('--color-accent'), pale = css.getPropertyValue('--color-on-stage'), dimc = css.getPropertyValue('--color-stage-2');
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; cv.className = 'snake'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Snake game');
    const info = say('Arrows or WASD, swipe on a phone. Esc quits.', 'dim');
    push(cv);
    const g = cv.getContext('2d');
    let body = [[8, 7], [7, 7], [6, 7]], dir = [1, 0], turns = [], score = 0, food, timer;
    const drop = () => { do food = [Math.floor(Math.random() * W), Math.floor(Math.random() * H)]; while (body.some(([x, y]) => x === food[0] && y === food[1])); };
    const cell = ([x, y], c, r) => { g.fillStyle = c; g.beginPath(); g.roundRect(x * S + 1, y * S + 1, S - 2, S - 2, r); g.fill(); };
    const draw = () => { g.fillStyle = dimc; g.fillRect(0, 0, cv.width, cv.height); cell(food, pale, S / 2); body.forEach((b, i) => cell(b, hot, i ? 4 : 6)); };
    const end = (msg) => { clearTimeout(timer); mode = null; best = Math.max(best, score); info.textContent = `${msg} Score ${score}, best ${best}. Type "snake" to play again.`; };
    const tick = () => {
      if (!cv.isConnected) return end('');
      if (turns.length) dir = turns.shift();
      const h = [(body[0][0] + dir[0] + W) % W, (body[0][1] + dir[1] + H) % H];
      if (body.some(([x, y]) => x === h[0] && y === h[1])) return end('Bitten.');
      body.unshift(h);
      if (h[0] === food[0] && h[1] === food[1]) { score++; info.textContent = 'Score ' + score + '. Esc quits.'; drop(); } else body.pop();
      draw(); timer = setTimeout(tick, Math.max(62, 130 - score * 4));
    };
    const turn = (d) => { const l = turns.at(-1) || dir; if (turns.length < 3 && (d[0] !== -l[0] || d[1] !== -l[1]) && (d[0] !== l[0] || d[1] !== l[1])) turns.push(d); };
    const KEYS = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    mode = {
      key(e) { const k = e.key.toLowerCase(); if (k === 'tab') return; e.preventDefault(); if (k === 'escape' || k === 'q') end('Stopped.'); else if (KEYS[k]) turn(KEYS[k]); },
      stop: () => end('Stopped.'),
    };
    let from = null;
    cv.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; if (Math.hypot(x, y) < 22) return; turn(Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]); from = [e.clientX, e.clientY]; });
    cv.addEventListener('pointerup', () => { from = null; });
    drop(); draw(); later(bottom, 0); timer = setTimeout(tick, 500);
  }

  // ---------- commands ----------
  const SECTIONS = { projects: '#projects', toolkit: '#toolkit', contact: '#contacts', top: '#top' };
  const HINTS = [
    'Flag 1: every page is a text file first. Read this one the way a browser does. Easier on a computer.',
    'Flag 2: developers leave messages where only developers look. Easier on a computer.',
    'Flag 3: "ls" does not show everything. It never did. The rest is a very old cipher.',
    'Flag 4: the biggest thing on this page is a lock. Open it and see what the terminal learns.',
  ];
  const FILES = {
    'readme.txt': () => say(SITE.bio),
    'toolkit.txt': () => CMDS.toolkit[1](),
    'contact.txt': () => CMDS.contact[1](),
    '.secret': () => { say('synt{qbgsvyrf_nyjnlf_gnyx}'); say('Caesar would be proud. Twice over.', 'dim'); },
  };
  const NICE = ['Nice try. ;)', 'Permission denied. Nice try, though.', 'Deleting everything... just kidding. Nice try!', 'Bold move. Access denied.'];
  function sudoJoke() {
    naughty++;
    say('[sudo] password for visitor: ********', 'dim');
    later(() => say('visitor is not in the sudoers file. This incident will be reported.', 'bad'), 450);
    later(() => say(naughty > 3 ? "Persistent, aren't you? Respect. Maybe check out the projects instead." : NICE[(naughty - 1) % NICE.length]), 950);
  }
  const need = (a, usage, fn) => (a.length ? fn(a.join(' ')) : say('usage: ' + usage, 'bad'));

  // name: [description, handler, group]; no group = hidden from help
  const CMDS = {
    help: ['show this list', () => {
      ['About', 'Hunt', 'Security', 'Games', 'Shell'].forEach((g) => {
        say(g, 'key');
        Object.entries(CMDS).filter(([, v]) => v[2] === g).forEach(([k, v]) => el('', ['  ' + pad(k, 11), { c: 'dim', text: v[0] }]));
      });
      say('psst: there are a few hidden ones.', 'dim');
    }, 'Shell'],
    neofetch: ['everything at a glance', neofetch, 'About'],
    whoami: ['who is this', () => say(SITE.navName + ': ' + SITE.bio), 'About'],
    about: ['status and what I am up to', () => SITE.meta.forEach((m) => row(m.label.toLowerCase(), m.value)), 'About'],
    projects: ['list my projects', () => {
      SITE.projects.forEach((p) => el('', [{ c: 'dim', text: pad('[' + (typeLabel[p.type] || p.type) + ']', 12) }, { href: p.links[0].url, text: p.title }, p.status ? ' (' + p.status + ')' : '']));
      say('tip: "open log sanitizer" or "goto projects"', 'dim');
    }, 'About'],
    toolkit: ['languages and tools', () => SITE.toolkit.forEach((g) => row(g.group, g.items.map((i) => i.name).join(', '), 17)), 'About'],
    contact: ['how to reach me', () => SITE.contacts.forEach((c) => el('', [{ c: 'key', text: pad(c.label.toLowerCase(), 11) }, { href: c.url, text: c.value }])), 'About'],
    open: ['open a project: open ticking tom', (a) => need(a, 'open <project>', (q) => {
      const p = SITE.projects.find((x) => x.title.toLowerCase().includes(q.toLowerCase()));
      if (!p) return say('open: no project called "' + q + '"', 'bad');
      say('opening ' + p.links[0].url, 'dim'); window.open(p.links[0].url, '_blank', 'noopener,noreferrer');
    }), 'About'],

    flag: ['hand in a flag: flag flag{...}', (a) => need(a, 'flag flag{...}', (s) => {
      const r = submit(s), n = foundCount();
      if (r === 'wrong') return say('Not a flag. Keep digging.', 'bad');
      if (r === 'again') return say('You already have this one. ' + n + ' of 4.', 'dim');
      say('Correct. ' + n + ' of 4.', 'key');
      if (n === 4) el('', ['That is all of them. You would fit in here: ', { href: '#contacts', text: 'say hi' }, '.']);
    }), 'Hunt'],
    flags: ['how many you have', () => {
      foundList().forEach((on, i) => el('', [{ c: on ? 'key' : 'dim', text: (on ? '[x] ' : '[ ] ') + 'flag ' + (i + 1) }]));
      if (foundCount() < 4) say('Stuck? "hint 1" to "hint 4". "flags reset" starts over.', 'dim');
    }, 'Hunt'],
    hint: ['a nudge: hint 2', (a) => {
      const i = a.length ? parseInt(a[0], 10) - 1 : foundList().indexOf(false);
      if (i === -1 && !a.length) return say('You have them all.', 'dim');
      say(HINTS[i] || 'usage: hint 1|2|3|4', HINTS[i] ? '' : 'bad');
    }, 'Hunt'],
    vault: ['', () => {
      if (!isOpen()) return say('vault: sealed. The big lock at the top of the page is still shut.', 'bad');
      say('The vault swings open. One thing inside:', 'key'); say(atob('ZmxhZ3tmaXZlX3BpbnNfb25lX2tleX0='));
    }],

    defang: ['make a link safe to share', (a) => need(a, 'defang <url or text>', (s) => say(defang(s))), 'Security'],
    refang: ['turn it back', (a) => need(a, 'refang <url or text>', (s) => say(refang(s))), 'Security'],
    sha256: ['hash some text', (a) => need(a, 'sha256 <text>', sha256), 'Security'],
    passgen: ['random password: passgen 24', passgen, 'Security'],
    base64: ['encode, or decode with -d', (a) => {
      if (a[0] !== '-d') return need(a, 'base64 [-d] <text>', (s) => say(toB64(s)));
      need(a.slice(1), 'base64 -d <text>', (s) => { try { say(fromB64(s)); } catch { say('base64: this is not valid base64 text', 'bad'); } });
    }, 'Security'],
    rot13: ['the classic', (a) => need(a, 'rot13 <text>', (s) => say(s.replace(/[a-z]/gi, (c) => String.fromCharCode((c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26)))), 'Security'],

    crack: ['guess the four-digit code', crack, 'Games'],
    snake: ['you know this one', snake, 'Games'],
    tom: ['play Ticking Tom! on itch.io', () => CMDS.open[1](['ticking', 'tom']), 'Games'],

    goto: ['jump to a section: goto projects', (a) => {
      const t = SECTIONS[(a[0] || '').toLowerCase()];
      if (!t) return say('usage: goto projects|toolkit|contact|top', 'bad');
      document.querySelector(t).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    }, 'Shell'],
    ls: ['list files', (a) => (a[0] || '').replace(/\/$/, '') === 'projects' ? SITE.projects.forEach((p) => say(p.title)) : say('projects/  ' + Object.keys(FILES).filter((f) => f[0] !== '.' || /^-\w*a/i.test(a[0] || '')).join('  ')), 'Shell'],
    cat: ['read a file: cat readme.txt', (a) => Object.hasOwn(FILES, a[0] || '') ? FILES[a[0]]() : say('cat: ' + (a[0] || '') + ': No such file or directory', 'bad'), 'Shell'],
    date: ['current date in Baku', () => say(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Baku', dateStyle: 'full', timeStyle: 'medium' }) + ' (AZT)'), 'Shell'],
    uptime: ['how long you have been here', () => say('up ' + uptime()), 'Shell'],
    history: ['what you typed', () => hist.forEach((l, i) => say(pad(i + 1, 4) + l)), 'Shell'],
    echo: ['print text', (a) => say(a.join(' ')), 'Shell'],
    clear: ['clear the screen (or Ctrl+L)', () => { out.textContent = ''; }, 'Shell'],
    // ----- hidden -----
    pwd: ['', () => say('/home/visitor')],
    cd: ['', () => say('cd: nowhere to go. Try "goto projects".', 'dim')],
    sudo: ['', (a) => (a.length ? sudoJoke() : say('usage: sudo <command>'))],
    rm: ['', (a) => {
      if (!a.length) return say('rm: missing operand', 'bad');
      naughty++;
      say("rm: it is dangerous to operate recursively on '/'", 'bad');
      say('rm: use --no-preserve-root to override this failsafe', 'dim');
      later(() => say(naughty > 3 ? "Persistent, aren't you? Respect." : NICE[(naughty - 1) % NICE.length]), 600);
    }],
    vim: ['', () => say("Ah, a person of culture. (It's Neovim here, and no, you can't exit.)")],
    nvim: ['', () => say('Ah, a person of culture. You can :q, but not from here.')],
    ':q': ['', () => say('That worked? No. It did not.')],
    nmap: ['', () => say('Scanning is fine on machines you own or have permission to test. This one is neither.')],
    hack: ['', () => say('Ethical only. For a legit conversation: "contact". To practise: "crack".')],
    exit: ['', () => say('There is no escape. (Close the tab like everyone else.)')],
  };
  { const show = CMDS.flags[1]; CMDS.flags[1] = (a) => (a[0] === 'reset' ? (reset(), say('Clean slate. The lock is shut and all flags are hidden again.', 'dim')) : show()); }
  const NAMES = Object.keys(CMDS).filter((k) => CMDS[k][2]);

  function run(raw) {
    const line = raw.trim();
    el('cmd', [{ c: 'prompt', text: PROMPT }, raw]);
    if (mode?.line) return mode.line(raw);
    if (!line) return;
    hist.push(line); hpos = hist.length;
    const [name, ...args] = line.split(/\s+/), key = name.toLowerCase();
    if (Object.hasOwn(CMDS, key)) return CMDS[key][1](args);
    const close = NAMES.find((k) => k.startsWith(key.slice(0, 2)));
    say('bash: ' + name + ": command not found. Type 'help'" + (close ? ", or did you mean '" + close + "'?" : '.'), 'bad');
  }

  // ---------- input ----------
  const match = () => { const v = inp.value.toLowerCase(); return !mode && v && !/\s/.test(v) ? NAMES.find((k) => k.startsWith(v) && k !== v) : ''; };
  const hintGhost = () => { const m = match(); ghost.textContent = m ? inp.value + m.slice(inp.value.length) : ''; };
  const setValue = (v) => { inp.value = v; hintGhost(); };
  inp.addEventListener('input', hintGhost);
  inp.addEventListener('keydown', (e) => {
    if (mode?.key) return mode.key(e);
    const atEnd = inp.selectionStart === inp.value.length;
    if (e.key === 'Enter') { const v = inp.value; setValue(''); run(v); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (hpos > 0) setValue(hist[--hpos]); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); hpos = Math.min(hist.length, hpos + 1); setValue(hist[hpos] || ''); }
    else if (((e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && atEnd)) && match()) { e.preventDefault(); setValue(match() + ' '); }   // otherwise Tab moves on as usual
    else if (e.key === 'Escape') inp.blur();
    else if (e.key.toLowerCase() === 'l' && e.ctrlKey) { e.preventDefault(); out.textContent = ''; }
  });
  inp.addEventListener('blur', () => mode?.stop?.());      // a game never runs without its player
  box.addEventListener('click', (e) => { if (!e.target.closest('a, button') && !getSelection().toString()) inp.focus({ preventScroll: true }); });

  const touch = matchMedia('(pointer: coarse)').matches;
  ['help', 'flags', 'projects', 'crack', 'snake'].forEach((c) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'term-chip'; b.textContent = c;
    b.addEventListener('pointerdown', (e) => e.preventDefault());                   // keep the focus where it is
    b.addEventListener('click', () => { booted = true; mode?.stop?.(); mode = null; setValue(''); run(c); if (!touch || c === 'crack') inp.focus({ preventScroll: true }); });
    quick.append(b);
  });

  onChange((what) => { if (what === 'open') { say('* The big lock is open. The terminal learned a new word: vault', 'key'); } });

  // ---------- first screen: the terminal types its own first command ----------
  let booted = false;
  say('Welcome. Type "help" to see what this thing can do.', 'dim');
  if (reduced) { neofetch(); return; }
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const word = 'neofetch'; let i = 0;
    const type = () => {
      if (booted || document.activeElement === inp || inp.value !== word.slice(0, i)) { booted = true; return; }
      if (i < word.length) { inp.value = word.slice(0, ++i); return later(type, 55); }
      booted = true; later(() => { if (inp.value === word) { inp.value = ''; run(word); } }, 260);
    };
    later(type, 450);
  }, { threshold: 0.45 });
  io.observe(box);
}
