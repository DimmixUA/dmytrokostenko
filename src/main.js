// Dmytro Kostenko: minimal pixel worlds. No libraries, every pixel drawn in code.

const C = {
  k: '#0A0A0A', w: '#FFFFFF', g: '#D6D6D6', d: '#8A8A8A',
  o: '#D97757', r: '#E8432E', b: '#1D9BF0', y: '#FFC400', f: '#FF6A00', p: '#7C5CFF',
  t: '#2AABEE', L: '#0A66C2',
  R: '#EA4335', B: '#4285F4', G: '#34A853', Y: '#FBBC04', D: '#C5221F',
  M: '#22B14C', Z: '#FFF200',
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FPS = 24;          // draws per second
const STEPS = 3;         // logic steps per draw: 72 steps/s, 6x the first drafts
const steps = hot => STEPS + (hot ? 1 : 0);
const HI = 1 / 3;        // the hand-drawn people and the bill use a pixel three times finer than the scene grid
// logic steps for this draw of a scene that runs `rate` steps a second. Counted from real time,
// so the speed is the same when a browser draws fewer frames (Safari gives embedded pages 30 a second)
function pace(scene, rate, hot, t) {
  const dt = scene.last === undefined ? 0 : Math.min(0.1, Math.max(0, t - scene.last));
  scene.last = t;
  scene.acc = (scene.acc || 0) + rate * (hot ? 1.33 : 1) * dt;
  const n = Math.floor(scene.acc);
  scene.acc -= n;
  return n;
}
const GREY = [196, 196, 196], PURPLE = [124, 92, 255];
const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- pixel canvas ---------- */
class Pix {
  constructor(canvas, sizeFn) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.sizeFn = sizeFn; this.resize(); }
  resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = r.width; this.h = r.height;
    this.c.width = Math.max(1, Math.round(r.width * dpr));
    this.c.height = Math.max(1, Math.round(r.height * dpr));
    this.P = this.sizeFn(r.width, r.height);
    this.k = dpr * this.P;
    this.cols = Math.floor(r.width / this.P);
    this.rows = Math.floor(r.height / this.P);
    this.ctx.setTransform(dpr * this.P, 0, 0, dpr * this.P, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }
  clear() { this.ctx.clearRect(0, 0, this.cols + 2, this.rows + 2); }
  px(x, y, c) { this.ctx.fillStyle = C[c] || c; this.ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  rect(x, y, w, h, c) { this.ctx.fillStyle = C[c] || c; this.ctx.fillRect(Math.round(x), Math.round(y), w, h); }
  // draw a sprite; `tint` paints every filled pixel in one color
  spr(rows, x, y, flip = false, tint = null) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[flip ? row.length - 1 - i : i];
        if (ch !== '.') this.px(x + i, y + j, tint || ch);
      }
    }
  }
  // a rectangle in grid units, snapped to screen pixels so the edges stay hard
  box(x, y, w, h, c) {
    const k = this.k, r = v => Math.round(v * k) / k, x0 = r(x), y0 = r(y);
    this.ctx.fillStyle = C[c] || c;
    this.ctx.fillRect(x0, y0, r(x + w) - x0, r(y + h) - y0);
  }
  // a sprite drawn with the fine pixel (HI of a grid cell)
  hi(rows, x, y, flip = false, tint = null) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j], n = row.length;
      for (let i = 0; i < n;) {
        const ch = row[flip ? n - 1 - i : i];
        let m = 1;
        while (i + m < n && row[flip ? n - 1 - i - m : i + m] === ch) m++;
        if (ch !== '.') this.box(x + i * HI, y + j * HI, m * HI, HI, tint || ch);
        i += m;
      }
    }
  }
}

/* ---------- sprites ---------- */
// people and the bill are drawn by hand (pixil file), one character per fine pixel
const HEAD = Array.from({ length: 9 }, (_, j) => (j === 3 ? 'kkkkkkwkk' : 'kkkkkkkkk'));
const person = (body, legs, mouth) => [
  ...HEAD.map((r, j) => (mouth && (j === 6 || j === 7) ? 'kkkkkkk..' : r)),
  '...kkk...', '...kkk...', ...Array(11).fill(body.repeat(9)), ...Array(6).fill(legs),
];
const S = {
  bird: [
    ['......bb..', '.....bbkb.', 'b...bbbbby', 'bbbbbbbbb.', '.bbbbbbb..', '..bbbbb...', '...y.y....'],
    ['..b...bb..', '..bb.bbkb.', 'b..bbbbbby', 'bbbbbbbbb.', '.bbbbbbb..', '..bbbbb...', '...y.y....'],
  ],
  birdFly: [
    ['.bb.......', '..bb..bb..', '...bbbbkby', 'bbbbbbbb..', '..bbbbb...', '...y.y....'],
    ['..........', '......bb..', 'bbbbbbbkby', '..bbbbbb..', '.bb.bb....', '...y.y....'],
  ],
  clawd: [
    ['..oooo..', '.oooooo.', '.okooko.', 'oooooooo', '.oooooo.', '.o.o.o.o'],
    ['..oooo..', '.oooooo.', '.oooooo.', 'oooooooo', '.oooooo.', '.o.o.o.o'],
    ['o.oooo.o', 'oooooooo', '.okooko.', '.oooooo.', '.oooooo.', '.o.o.o.o'],
  ],
  gpt: [
    ['...k...', '.kkkkk.', 'kwwwwwk', 'kwkwkwk', 'kwwwwwk', '.kkkkk.', '.k...k.'],
    ['...k...', '.kkkkk.', 'kwwwwwk', 'kwwwwwk', 'kwwwwwk', '.kkkkk.', '.k...k.'],
    ['...y...', '.kkkkk.', 'kwwwwwk', 'kwkwkwk', 'kwwkwwk', '.kkkkk.', '.k...k.'],
  ],
  crab: [
    ['r.......r', 'rr.....rr', '.rrkrkrr.', 'rrrrrrrrr', '.rrrrrrr.', 'r.r...r.r'],
    ['rr.....rr', 'r.......r', '.rrkrkrr.', 'rrrrrrrrr', '.rrrrrrr.', '.r.r.r.r.'],
    ['.r.....r.', 'rr.....rr', 'rrrkrkrrr', '.rrrrrrr.', '.rrrrrrr.', 'r.r...r.r'],
  ],
  mini: [
    '....dddd....', '....dddd....', '....dddd....', '....dddd....', '.....dd.....', '...dddddd...', 'dddddddddddd', 'dddddddddddd',
    '...dddddd...', '...dddddd...', '...dddddd...', '...dd..dd...', '...dd..dd...', '...dd..dd...', '...dd..dd...',
  ],
  // people face right; flip to face left. Frames: [stand, legs together]; the creator: [quiet, talking]
  man: [person('k', 'kkk...kkk'), person('k', '...kkk...')],
  creator: [person('p', 'kkk...kkk'), person('p', 'kkk...kkk', true)],
  bill: ['MMMMMZMMMMM', 'MZMMZZZMMMM', 'MZMMZMMMMZM', 'MMMMZZZMMZM', 'MMMMMZMMMMM'],
  scroll: ['wwww', 'kkkw', 'wwww'],
  cube: ['yy', 'yy'],
  bulb: ['.yy.', 'yyyy', '.yy.', '.kk.'],
  post: ['kkkkkk', 'kbwwwk', 'kwkkwk', 'kkkkkk'],
  // platform marks, pixel style
  tg: [
    '.......tttttt.......', '.....tttttttttt.....', '...tttttttttttttt...', '..tttttttttttttttt..',
    '..tttttttttttttttt..', '.tttttttttttttttttt.', '.tttttttttttwwwtttt.', 'tttttttttwwwwwwttttt',
    'ttttttwwwwwwtwwttttt', 'ttttwwwwwwwtwwwttttt', 'ttttttwwwwtwwwtttttt', 'tttttttttwwwwwtttttt',
    'tttttttttwwwwwtttttt', '.tttttttttwwwwttttt.', '.ttttttttttwwtttttt.', '..tttttttttttttttt..',
    '..tttttttttttttttt..', '...tttttttttttttt...', '.....tttttttttt.....', '.......tttttt.......',
  ],
  li: [
    '.LLLLLLLLLLLLLLLL.', 'LLLLLLLLLLLLLLLLLL', 'LLLLLLLLLLLLLLLLLL', 'LLLwwwLLLLLLLLLLLL', 'LLLwwwLLLLLLLLLLLL',
    'LLLwwwLLLLLLLLLLLL', 'LLLLLLLLLLLLLLLLLL', 'LLLwwwLwwwwwwwLLLL', 'LLLwwwLwwwwwwwwLLL', 'LLLwwwLwwwLLwwwLLL',
    'LLLwwwLwwwLLwwwLLL', 'LLLwwwLwwwLLwwwLLL', 'LLLwwwLwwwLLwwwLLL', 'LLLwwwLwwwLLwwwLLL', 'LLLwwwLwwwLLwwwLLL',
    'LLLLLLLLLLLLLLLLLL', 'LLLLLLLLLLLLLLLLLL', '.LLLLLLLLLLLLLLLL.',
  ],
  gm: [
    'DDDwwwwwwwwwwwwwwYYY', 'DDDwwwwwwwwwwwwwwYYY', 'DDDRwwwwwwwwwwwwRYYY', 'DDDRRwwwwwwwwwwRRYYY', 'BBBRRRwwwwwwwwRRRGGG',
    'BBBRRRRwwwwwwRRRRGGG', 'BBBwRRRRRwwRRRRRwGGG', 'BBBwwRRRRRRRRRRwwGGG', 'BBBwwwRRRRRRRRwwwGGG', 'BBBwwwwRRRRRRwwwwGGG',
    'BBBwwwwwwRRwwwwwwGGG', 'BBBwwwwwwwwwwwwwwGGG', 'BBBwwwwwwwwwwwwwwGGG', 'BBBwwwwwwwwwwwwwwGGG', 'BBBwwwwwwwwwwwwwwGGG',
  ],
};
const BRAND = { tg: 't', li: 'L', gm: 'R' };
// platformer bits for the Links level
Object.assign(S, {
  qblock: ['yyyyyyy', 'yykkkyy', 'yyyykyy', 'yyykyyy', 'yyyyyyy', 'yyykyyy', 'yyyyyyy'],
  ublock: ['ddddddd', 'dgggggd', 'dgggggd', 'dgggggd', 'dgggggd', 'dgggggd', 'ddddddd'],
  brick: ['kkkwkkk', 'kkkwkkk', 'kkkwkkk', 'wwwwwww', 'kkkkkkk', 'kkkkkkk', 'kkkkkkk'],
  tgS: ['...ttttt...', '.ttttttttt.', '.ttttttttt.', 'ttttttttwwt', 'tttttwwwwtt', 'ttwwwwtwwtt', 'ttttwwwwttt', 'tttttwwwttt', '.tttttwttt.', '.ttttttttt.', '...ttttt...'],
  liS: ['.LLLLLLLLL.', 'LLLLLLLLLLL', 'LLwwLLLLLLL', 'LLwwLLLLLLL', 'LLLLLLLLLLL', 'LLwwLwwwwLL', 'LLwwLwwLwwL', 'LLwwLwwLwwL', 'LLwwLwwLwwL', 'LLLLLLLLLLL', '.LLLLLLLLL.'],
  gmS: ['DDgggggggYY', 'DDRwwwwwRYY', 'BBRRwwwRRGG', 'BBwRRwRRwGG', 'BBwwRRRwwGG', 'BBwwwRwwwGG', 'BBwwwwwwwGG', 'BBgggggggGG'],
});


/* ---------- shared drawing ---------- */
function fire(p, x, y, w, h) {
  p.rect(x - Math.ceil(w / 2) - 1, y + 1, w + 2, 1, 'k');
  for (let j = 0; j < h; j++) {
    const rw = Math.max(1, Math.round(w * (1 - j / h)));
    for (let i = 0; i < rw; i++) {
      if (Math.random() < 0.9 - (j / h) * 0.55) {
        const core = j < h * 0.45 && i > rw * 0.25 && i < rw * 0.75;
        p.px(x - Math.floor(rw / 2) + i, y - j, core ? 'y' : 'f');
      }
    }
  }
  if (Math.random() < 0.5) p.px(x + Math.round((Math.random() - 0.5) * w), y - h - 1 - Math.floor(Math.random() * 3), 'y');
}

function genTree(cx, base, height, seed) {
  const R = rng(seed), wood = [], leaves = [];
  let top = { x: cx, y: base };
  function branch(x, y, ang, len, depth, ord) {
    for (let s = 0; s < len; s++) {
      x += Math.cos(ang); y -= Math.sin(ang);
      wood.push({ x: Math.round(x), y: Math.round(y), o: ord + s, t: depth > 3 ? 2 : 1 });
      if (y < top.y) top = { x: Math.round(x), y: Math.round(y) };
    }
    ord += len;
    if (depth > 0) {
      const n = depth > 3 ? 2 : 2 + (R() < 0.35 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const spread = 0.32 + R() * 0.32;
        const a = ang + (i - (n - 1) / 2) * spread * 1.6 + (R() - 0.5) * 0.2;
        branch(x, y, a, Math.max(2, Math.round(len * (0.68 + R() * 0.12))), depth - 1, ord);
      }
    } else {
      const rad = 2 + Math.round(R() * 1.5);
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        if (dx * dx + dy * dy <= rad * rad && R() < 0.55) leaves.push({ x: Math.round(x + dx), y: Math.round(y + dy), o: ord + Math.abs(dx) + Math.abs(dy), blue: R() < 0.12 });
      }
    }
  }
  branch(cx, base, Math.PI / 2, Math.round(height * 0.3), 6, 0);
  const max = Math.max(...wood.map(w => w.o), ...leaves.map(l => l.o));
  return { wood, leaves, max, top };
}

function drawTree(p, tree, grown, twinkle) {
  for (const w of tree.wood) if (w.o <= grown) { p.px(w.x, w.y, 'k'); if (w.t === 2) p.px(w.x + 1, w.y, 'k'); }
  for (const l of tree.leaves) if (l.o <= grown) {
    const blink = l.blue && (twinkle ? Math.random() < 0.8 : Math.random() < 0.3);
    p.px(l.x, l.y, blink ? 'b' : 'k');
  }
}

// dotted ground, aligned to one lattice across every canvas on the page
// a hand-drawn person: x is the left edge of the body, the feet stand on row gy, `arm` fine pixels reach forward
function drawMan(p, spr, x, gy, face, arm = 0, armColor = 'k') {
  const y = gy - spr.length * HI;
  p.hi(spr, x, y, face < 0);
  if (arm > 0) p.box(face > 0 ? x + 3 : x - arm * HI, y + 12 * HI, arm * HI, 1, armColor);
}

/* ---------- X: the bird carries people to the tree ---------- */
function carry(p, o) {
  const lv = o.tree.leaves;
  let minX = Infinity, maxX = -Infinity;
  for (const l of lv) { if (l.x < minX) minX = l.x; if (l.x > maxX) maxX = l.x; }
  let spots = [];
  for (let bx = minX + 1; bx + 3 <= maxX; bx += 4) {
    let top = Infinity;
    for (const l of lv) if (l.x >= bx && l.x < bx + 3 && l.y < top) top = l.y;
    if (top === Infinity || Math.abs(bx + 1 - o.tree.top.x) < 7) continue; // keep the bird's own perch free
    spots.push({ x: bx, y: top - 4, taken: false });
  }
  while (spots.length > o.max) spots.splice(Math.floor(Math.random() * spots.length), 1);
  const n = spots.length;
  const people = Array.from({ length: n }, (_, i) => ({ x: -6 - i * o.dx, tx: o.x0 + (n - 1 - i) * o.dx, y: o.gy - 5, state: 'ground' }));
  const perch = { x: o.tree.top.x - 5, y: o.tree.top.y - 8 };
  return { ...o, spots, people, perch, bird: { x: perch.x, y: perch.y, state: 'rest', k: 10, dir: 1 }, blue: [], step: 0, frame: 0 };
}

function stepCarry(st, hot) {
  st.step++;
  const b = st.bird, v = hot ? 4.5 : 2.6;
  for (const h of st.people) if (h.state === 'ground' && h.x < h.tx) h.x = Math.min(h.tx, h.x + 1.2);
  const fly = (tx, ty) => {
    const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.5) b.dir = dx > 0 ? 1 : -1;
    if (d <= v) { b.x = tx; b.y = ty; return true; }
    b.x += dx / d * v; b.y += dy / d * v; return false;
  };
  if (b.state === 'rest') {
    if (--b.k <= 0) {
      const ready = st.people.filter(h => h.state === 'ground' && h.x >= h.tx);
      if (ready.length) { b.target = ready.reduce((a, c) => (c.x > a.x ? c : a)); b.state = 'go'; }
      else b.k = 4;
    }
  } else if (b.state === 'go') {
    if (fly(b.target.x - 3, b.target.y - 6)) {
      b.target.state = 'carried';
      const free = st.spots.filter(s => !s.taken);
      b.spot = free[Math.floor(Math.random() * free.length)]; b.spot.taken = true;
      b.state = 'bring';
    }
  } else if (b.state === 'bring') {
    if (fly(b.spot.x - 3, b.spot.y - 6)) {
      const h = b.target; h.state = 'tree'; h.x = b.spot.x; h.y = b.spot.y;
      if (st.people.some(q => q.state === 'ground')) { b.state = 'rest'; b.k = hot ? 1 : 3; }
      else b.state = 'home';
    }
  } else if (b.state === 'home') {
    if (fly(st.perch.x, st.perch.y)) { b.state = 'full'; b.k = 24; }
  } else if (b.state === 'full') {
    if (--b.k <= 0) {
      // followers become part of the tree, a new crowd walks in
      for (const h of st.people) for (let i = 0; i < 4; i++) st.blue.push({ x: h.x + i, y: h.y + 5 + (i % 2) });
      if (st.blue.length > 90) st.blue.splice(0, st.blue.length - 90);
      st.spots.forEach(s => { s.taken = false; });
      st.people.forEach((h, i) => { h.state = 'ground'; h.x = -6 - i * st.dx; h.y = st.gy - 5; });
      b.state = 'rest'; b.k = 8;
    }
  }
}

function drawCarry(p, st, t) {
  for (const q of st.blue) p.px(q.x, q.y, 'b');
  const b = st.bird, fr = ++st.frame;
  for (const h of st.people) {
    if (h.state === 'carried') continue;
    const walking = h.state === 'ground' && h.x < h.tx;
    const tint = h.state === 'tree' && b.state === 'full' && b.k < 10 ? 'b' : '#9A9A9A';
    p.hi(S.mini, h.x, h.y + (walking && fr % 2 ? -1 : 0), false, tint);
  }
  const perched = b.x === st.perch.x && b.y === st.perch.y && (b.state === 'rest' || b.state === 'full');
  if (perched) p.spr(S.bird[Math.floor(t * 1.5) % 6 === 0 ? 1 : 0], b.x, b.y);
  else {
    p.spr(S.birdFly[fr % 2], b.x, b.y + 1, b.dir < 0);
    if (b.state === 'bring') p.hi(S.mini, b.x + 3, b.y + 7, false, '#9A9A9A');
  }
}

/* ---------- AI crew: three camps, and somebody always starts a fight ---------- */
function aiCrew(p, opt) {
  const xs = opt.xs, y = opt.y;
  const crews = opt.crews.map((crew, ci) => {
    const agents = crew.names.map((name, i) => {
      const side = i % 2 === 0 ? -1 : 1, k = Math.floor(i / 2);
      const c = k % opt.perRow, r = Math.floor(k / opt.perRow);
      const off = 6 + c * (crew.w + 2) + r * 3;
      const hx = Math.round(side < 0 ? xs[ci] - off - crew.w : xs[ci] + off);
      const hy = Math.round(y + 1 - crew.h - r * (crew.h + 4) - c);
      return { hx, hy, x: hx, y: hy, w: crew.w, h: crew.h, spr: crew.spr, name, ci, ph: Math.random() * 10 };
    });
    return { ...crew, agents };
  });
  return { xs, y, crews, agents: crews.flatMap(c => c.agents), phase: 'idle', k: 8, fireK: [1, 1, 1], step: 0, frame: 0, f: null };
}

function moveTo(a, tx, ty, v) {
  const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
  a.moved = d > 0.01;
  if (d <= v) { a.x = tx; a.y = ty; return true; }
  a.x += dx / d * v; a.y += dy / d * v; return false;
}

function stepCrew(st) {
  st.step++;
  for (const a of st.agents) a.moved = false;
  const f = st.f;
  if (st.phase === 'idle') {
    if (--st.k <= 0) {
      const a = Math.floor(Math.random() * 3);
      const b = a === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
      const A = st.crews[a], B = st.crews[b], dir = a < b ? 1 : -1;
      const pick = (list, right) => list.reduce((m, q) => ((right ? q.hx > m.hx : q.hx < m.hx) ? q : m));
      const off = pick(A.agents, dir > 0);            // the one closest to the other camp
      const victim = pick(B.agents, dir < 0);         // the one he sneaks up behind
      const edgeL = Math.min(...B.agents.map(q => q.hx)), edgeR = Math.max(...B.agents.map(q => q.hx + q.w));
      st.f = { a, b, dir, off, victim, sx: dir > 0 ? edgeL - 2 - off.w : edgeR + 2, sy: st.y + 1 - off.h, in: [], run: [], queue: [], end: 0 };
      st.phase = 'approach';
    }
  } else if (st.phase === 'approach') {
    if (moveTo(f.off, f.sx, f.sy, 1.6)) { st.phase = 'pee'; st.k = 0; }
  } else if (st.phase === 'pee') {
    st.k++;
    st.fireK[f.b] = Math.max(0.3, st.fireK[f.b] - 0.016);
    if (st.k > 46) {
      const tx = f.dir > 0 ? f.off.x + f.off.w + 1 : f.off.x - f.victim.w - 1;
      if (moveTo(f.victim, tx, st.y + 1 - f.victim.h, 2)) {
        f.cx = f.off.x + f.off.w / 2 + f.dir * 4; f.cy = st.y - 3;
        f.in = [f.off, f.victim];
        const rest = [...st.crews[f.b].agents, ...st.crews[f.a].agents].filter(q => q !== f.off && q !== f.victim);
        rest.sort((m, n) => Math.abs(m.hx - f.cx) - Math.abs(n.hx - f.cx));
        f.queue = rest;
        st.phase = 'fight'; st.k = 0;
      }
    }
  } else if (st.phase === 'fight') {
    st.k++;
    if (st.k > 16 && st.k % 5 === 0 && f.queue.length) f.run.push(f.queue.shift());
    f.run = f.run.filter(q => { if (moveTo(q, f.cx - q.w / 2, f.cy - q.h / 2 + 2, 3)) { f.in.push(q); return false; } return true; });
    const R = Math.min(13, 3 + f.in.length * 0.9);
    for (const q of f.in) {
      q.x = f.cx - q.w / 2 + (Math.random() - 0.5) * R * 1.6;
      q.y = f.cy - q.h / 2 + 1 + (Math.random() - 0.5) * R * 0.8;
      q.moved = true;
    }
    f.R = R;
    if (!f.queue.length && !f.run.length && ++f.end > 50) { st.phase = 'calm'; st.k = 0; }
  } else if (st.phase === 'calm') {
    st.k++;
    let home = true;
    for (const q of st.agents) if (!moveTo(q, q.hx, q.hy, 2.2)) home = false;
    st.fireK[f.b] = Math.min(1, st.fireK[f.b] + 0.04);
    if (home && st.fireK[f.b] >= 1) { st.phase = 'idle'; st.k = 26; }
  }
}

function drawCrew(p, st, t, opt = {}) {
  const f = st.f, fight = st.phase === 'fight', fr = ++st.frame;
  st.xs.forEach((x, i) => {
    fire(p, x, st.y + 1, opt.fireW || 7, Math.max(2, Math.round((opt.fireH || 12) * st.fireK[i])));
    if (st.fireK[i] < 1 && st.phase === 'pee') for (let s = 0; s < 3; s++) p.px(x + (Math.random() - 0.5) * 6, st.y - 4 - Math.random() * 10, 'g');
  });

  // dust cloud under the fighters
  if (fight) for (let i = 0; i < 8 + f.in.length * 4; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * (f.R + 3);
    p.rect(f.cx + Math.cos(a) * r * 1.3, f.cy + 1 + Math.sin(a) * r * 0.7, 2, 2, 'g');
  }

  for (const a of st.agents) {
    const inFight = fight && f.in.includes(a);
    let frame = Math.floor(t * 3 + a.ph) % 9 === 0 ? 1 : 0;
    if (inFight) frame = Math.random() < 0.6 ? 2 : 0;
    let dy = a.moved && !inFight && fr % 2 ? -1 : 0;
    // the camp that is not involved watches and jumps
    if (fight && a.ci !== f.a && a.ci !== f.b && (fr + a.hx) % 7 < 2) { dy = -2; frame = 2; }
    if (a === st.hover) dy -= 2;
    p.spr(S[a.spr][frame], a.x, a.y + dy);
    if (st.phase === 'calm' && f.in.includes(a) && (a.x !== a.hx || st.k < 30)) {
      const an = fr * 0.9 + a.ph;
      p.px(a.x + a.w / 2 + Math.cos(an) * 3, a.y - 3 + Math.sin(an), 'y');
      p.px(a.x + a.w / 2 - Math.cos(an) * 3, a.y - 3 - Math.sin(an), 'y');
    }
  }

  if (st.phase === 'pee') {
    // the stream: a high arc over the heads, right into their fire. It sways, wiggles and carries drops
    const x0 = f.off.x + (f.dir > 0 ? f.off.w : -1), y0 = f.off.y + 3;
    const x1 = st.xs[f.b] + Math.sin(fr * 0.9) * 1.5, y1 = st.y - 1;
    const span = Math.abs(x1 - x0), n = Math.round(span * 2);
    const H = (4 + span * 0.35) * (1 + 0.12 * Math.sin(fr * 0.7));
    const grown = Math.min(1, st.k / 10);
    for (let i = 0; i <= n * grown; i++) {
      const q = i / n;
      const wob = Math.sin(i * 0.5 - fr * 1.3) * 0.8 * q;
      const x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q - Math.sin(q * Math.PI) * H + wob;
      if ((((i - fr * 3) % 9) + 9) % 9 < 2) p.rect(x, y, 2, 2, 'y'); else p.px(x, y, 'y');
    }
    if (grown === 1) for (let i = 0; i < 5; i++) p.px(x1 + (Math.random() - 0.5) * 8, y1 - Math.random() * 6, 'y');
    if (st.k > 26) { const v = f.victim; p.rect(v.x + v.w / 2, v.y - 7, 1, 3, 'r'); p.px(v.x + v.w / 2, v.y - 3, 'r'); }
  }

  if (fight) {
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2, r = f.R + 2 + Math.random() * 3;
      const x = Math.round(f.cx + Math.cos(a) * r * 1.3), y = Math.round(f.cy + Math.sin(a) * r * 0.7);
      p.rect(x - 1, y, 3, 1, 'y'); p.rect(x, y - 1, 1, 3, 'y');
    }
    for (let i = 0; i < 4 + f.in.length; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * (f.R + 2);
      p.px(f.cx + Math.cos(a) * r * 1.3, f.cy + 1 + Math.sin(a) * r * 0.7, 'd');
    }
  }
}

/* ---------- influencer: I pay the creator → the creator talks → the crowd turns purple ---------- */
function funnel(p, o) {
  const crowd = [];
  for (let r = 0; r < o.rowsN; r++) {
    for (let x = o.cx0 + (r % 2) * Math.floor(o.dx / 2); x <= o.cx1 - 4; x += o.dx) {
      crowd.push({ x, y: o.gy - 5 - r * o.dy, c: 0, hit: false, targeted: false, hop: 0 });
    }
  }
  crowd.sort((a, b) => a.x - b.x);
  return { ...o, crowd, order: [...crowd].sort((a, b) => a.y - b.y), shots: [], phase: 'walk', k: 0, clientX: -8, face: -1, step: 0, frame: 0 };
}

const GIVE_SLOW = 1.25;  // the hand-off takes about a quarter of a second
function stepFunnel(st) {
  st.step++;
  const stopX = st.infX - 13;       // close enough for the two arms and the bill to meet
  if (st.phase === 'walk') {
    st.clientX += st.walk;
    if (st.clientX >= stopX) { st.clientX = stopX; st.phase = 'give'; st.k = 0; }
  } else if (st.phase === 'give') {
    if (++st.k > 42 * GIVE_SLOW) { st.phase = 'talk'; st.k = 0; st.face = 1; }
  } else if (st.phase === 'talk') {
    st.k++;
    const free = st.crowd.filter(c => !c.targeted);
    // the word spreads through the crowd over about 0.8 s instead of hitting everyone at once
    st.emit = free.length ? (st.emit || 0) + st.crowd.length / 170 : 0;
    for (; st.emit >= 1 && free.length; st.emit--) {
      const person = free.splice(Math.floor(Math.random() * Math.min(free.length, 8)), 1)[0];
      person.targeted = true;
      st.shots.push({ x: st.infX + 4, y: st.gy - 7, person });
    }
    if (st.crowd.every(c => c.c >= 1)) { st.phase = 'party'; st.k = 0; }
  } else if (st.phase === 'party') {
    if (++st.k > 24) { st.phase = 'reset'; st.k = 0; st.face = -1; }
  } else if (st.phase === 'reset') {
    st.clientX -= 1.5;
    let clear = true;
    for (const c of st.crowd) { c.c = Math.max(0, c.c - 0.12); c.hit = false; c.targeted = false; if (c.c > 0) clear = false; }
    if (clear && st.clientX < -8) { st.phase = 'walk'; st.clientX = -8; }
  }
  st.shots = st.shots.filter(s => {
    const dx = s.person.x + 2 - s.x, dy = s.person.y + 2 - s.y, d = Math.hypot(dx, dy);
    if (d < 3.6) { s.person.hit = true; s.person.hop = 2; return false; }
    s.px = s.x; s.py = s.y;
    s.x += dx / d * 1.6; s.y += dy / d * 1.6;
    return true;
  });
  let done = 0;
  for (const c of st.crowd) {
    if (c.hit && c.c < 1) c.c = Math.min(1, c.c + 0.03);      // each person takes the colour gradually
    if (c.c >= 1) done++;
    if (c.hop > 0) c.hop--;
  }
  if (st.onProgress && st.phase !== 'reset') st.onProgress(done / st.crowd.length);
}

function drawFunnel(p, st) {
  const fr = ++st.frame, beat = Math.floor(fr / 5) % 2;      // drawn 60 times a second, limbs change 6 times a second
  for (const c of st.order) {
    let hop = c.hop > 0 ? -1 : 0;
    if (st.phase === 'party') hop = (st.k + Math.floor(c.x / 3)) % 8 < 2 ? -1 : 0;
    p.hi(S.mini, c.x, c.y + hop, false, mix(GREY, PURPLE, c.c));
  }
  // the client walks up empty-handed and holds out one bill; the creator reaches, takes it and puts it away
  const k = st.phase === 'give' ? st.k / GIVE_SLOW : -1;
  const ramp = (a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));
  const give = k < 0 ? 0 : ramp(0, 8) * (1 - ramp(26, 34));      // the client's arm, 0..1
  const take = k < 0 ? 0 : ramp(8, 16) * (1 - ramp(22, 34));     // the creator's arm, 0..1
  const cx = st.clientX, ix = st.infX, armY = st.gy - 16 * HI;
  if (k >= 2 && k < 40) {
    let bx = cx + 4 + give * 8 * HI;                              // one cell ahead of the client's hand
    if (k >= 22) bx = ix - take * 8 * HI - 11 * HI;               // now it travels in the creator's hand
    if (k >= 34) bx += ramp(34, 40) * 10 * HI;                    // and slides behind the creator
    p.hi(S.bill, bx, armY - HI);
  }
  const moving = st.phase === 'walk' || st.phase === 'reset';
  drawMan(p, S.man[moving ? beat : 0], cx, st.gy, st.phase === 'reset' ? -1 : 1, give * 8, 'k');
  drawMan(p, S.creator[st.phase === 'talk' && beat ? 1 : 0], ix, st.gy, st.face, take * 8, 'p');
  for (const s of st.shots) { if (s.px !== undefined) p.px(s.px, s.py, '#C9BCFF'); p.px(s.x, s.y, 'p'); }
}

/* ---------- scenes ---------- */
const scenes = {
  x: {
    setup(p) {
      this.base = p.rows - 4;
      this.tree = genTree(Math.round(p.cols * 0.82), this.base, Math.min(p.rows * 0.42, 34), 7);
      this.st = carry(p, { tree: this.tree, gy: this.base + 1, x0: 4, dx: 5, max: 7 });
    },
    draw(p, t, hot) {
      drawTree(p, this.tree, this.tree.max, hot);
      for (let i = 0; i < steps(hot); i++) stepCarry(this.st, false);
      drawCarry(p, this.st, t);
    },
  },

  ai: {
    setup(p) {
      this.st = aiCrew(p, {
        xs: [0.14, 0.5, 0.86].map(v => Math.round(p.cols * v)), y: p.rows - 6, perRow: 1,
        crews: [
          { spr: 'clawd', w: 8, h: 6, names: ['a', 'b'] },
          { spr: 'gpt', w: 7, h: 7, names: ['a', 'b'] },
          { spr: 'crab', w: 9, h: 6, names: ['a', 'b'] },
        ],
      });
    },
    draw(p, t, hot) { for (let i = 0; i < steps(hot); i++) stepCrew(this.st); drawCrew(p, this.st, t, { fireW: 5, fireH: 7 }); },
  },

  influencer: {
    setup(p) {
      this.st = funnel(p, { gy: p.rows - 3, infX: 26, cx0: 42, cx1: p.cols - 3, rowsN: 2, dx: 5, dy: 6, walk: 1 });
    },
    fps: 'raf',
    draw(p, t, hot) { for (let i = 0, n = pace(this, 216, hot, t); i < n; i++) stepFunnel(this.st); drawFunnel(p, this.st); },
  },

  // a small platformer level: three floors, three "?" blocks, one platform icon in each
  links: {
    size: (w, h) => Math.max(2, Math.min(Math.round(w / 150), Math.floor(h / 80))),
    fps: 'raf',
    setup(p) {
      const W = p.cols, cr = p.c.getBoundingClientRect();
      // he stands on the same height as the people in the neighbour cells, which use a coarser grid
      const H = homeSize(cr.width);
      const gyPx = (Math.floor(cr.height / H) - 3) * H;
      const G = Math.floor(gyPx / p.P);
      // the word LINKS carries the top floor: find where its capitals start
      const lab = p.c.parentElement.querySelector('.label');
      const lr = lab.getBoundingClientRect(), cs = getComputedStyle(lab), fs = parseFloat(cs.fontSize);
      const mc = document.createElement('canvas').getContext('2d');
      mc.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const tm = mc.measureText(lab.textContent);
      const fa = tm.fontBoundingBoxAscent || fs * 0.97, fd = tm.fontBoundingBoxDescent || fs * 0.24;
      const capPx = lr.top - cr.top + (lr.height - (fa + fd)) / 2 + fa - (tm.actualBoundingBoxAscent || fs * 0.73);
      const lx0 = Math.floor((lr.left - cr.left) / p.P), lx1 = Math.ceil((lr.right - cr.left) / p.P);
      const F3 = Math.max(30, Math.floor(capPx / p.P) - 3);     // top floor, sits on the word
      const L2 = Math.round((G + F3) / 2) + 2;                   // middle floor, a ledge on the right
      const sx0 = lx0 - 2, sx1 = lx1 + 2;
      const r0 = Math.max(sx1 + 4, Math.min(W - 34, lx1 + 8));
      const fallX = Math.max(1, sx0 - 8);
      const bx1 = Math.max(2, Math.min(Math.round(lx0 * 0.45), fallX - 16));
      const bx2 = Math.min(W - 15, Math.round((r0 + 16 + W) / 2) - 3);
      const bx3 = Math.round((lx0 + lx1) / 2) - 3;
      this.G = G;
      this.floors = [{ y: F3, x0: sx0, x1: sx1 }, { y: L2, x0: r0, x1: W + 2 }];
      const blk = (x, floor, icon) => ({ x, y: floor - 20, icon, used: false, bump: 0, st: 'off', k: 0 });
      this.blocks = [blk(bx1, G, 'tgS'), blk(bx2, L2, 'liS'), blk(bx3, F3, 'gmS')];
      const sp = this.springs = [{ x: r0 - 14, y: G, k: 0 }, { x: r0 + 1, y: L2, k: 0 }];
      this.man = { x: fallX, y: G - 10, dir: -1, air: false, walk: false };
      // times are in logic steps, 600 a second: running is fast, but every jump and every hit keeps its frames
      this.ops = [
        ['run', bx1], ['hit', 0],
        ['run', sp[0].x - 8], ['jump', sp[0].x, G - 14, 3, 40], ['boing', 0], ['jump', r0 + 10, L2 - 10, 6, 110],
        ['run', bx2], ['hit', 1],
        ['run', sp[1].x + 8], ['jump', sp[1].x, L2 - 14, 3, 40], ['boing', 1], ['jump', sx1 - 8, F3 - 10, 6, 115],
        ['run', bx3], ['hit', 2], ['fade'], ['wait', 60],
        ['run', fallX], ['fall', G - 10], ['wait', 20],
      ];
      this.fades = [];
      this.i = 0; this.k = 0; this.frame = 0; this.bits = []; this.from = { x: 0, y: 0 }; this.vy = 0;
    },
    puff(x, y, n, c, up) {
      for (let i = 0; i < n; i++) this.bits.push({ x, y, vx: (Math.random() - 0.5) * 1.1, vy: -Math.random() * up, life: 10 + Math.random() * 10, c });
    },
    step() {
      const m = this.man, op = this.ops[this.i];
      const next = () => { this.i = (this.i + 1) % this.ops.length; this.k = 0; };
      this.k++; this.n = (this.n || 0) + 1;
      m.walk = op[0] === 'run';
      if (op[0] === 'run') {
        const d = op[1] - m.x, v = 0.5;                        // 300 cells a second
        if (Math.abs(d) <= v) { m.x = op[1]; next(); } else { m.dir = d < 0 ? -1 : 1; m.x += m.dir * v; }
      } else if (op[0] === 'jump') {
        if (this.k === 1) { this.from = { x: m.x, y: m.y }; if (op[1] !== m.x) m.dir = op[1] < m.x ? -1 : 1; }
        const q = Math.min(1, this.k / op[4]), f = this.from;
        m.x = f.x + (op[1] - f.x) * q;
        m.y = f.y + (op[2] - f.y) * (1 - (1 - q) ** 2) - Math.sin(q * Math.PI) * op[3];
        m.air = q < 1;
        if (q === 1) next();
      } else if (op[0] === 'boing') {
        const s = this.springs[op[1]];
        if (this.k === 1) s.k = 90;                            // squashed for 30 steps, then it kicks
        m.y = s.y - 12;
        if (this.k >= 30) next();
      } else if (op[0] === 'hit') {
        const b = this.blocks[op[1]], D = 84;                  // 0.14 s: up, head on the block, down
        if (this.k === 1) this.from = { x: m.x, y: m.y };
        m.y = this.from.y - Math.sin(Math.min(1, this.k / D) * Math.PI) * 3.6;
        m.air = this.k < D;
        if (this.k === D / 2) { b.used = true; b.bump = 60; b.st = 'rise'; b.k = 0; this.puff(b.x + 3, b.y, 6, 'y', 0.9); }
        if (this.k >= D) { m.y = this.from.y; next(); }
      } else if (op[0] === 'fade') {
        // the icons go in the order they came, while he is already on his way down
        this.fades = this.blocks.map((b, i) => ({ b, at: this.n + 50 + i * 55 }));
        next();
      } else if (op[0] === 'fall') {
        const D = 115;
        if (this.k === 1) this.from = { x: m.x, y: m.y };
        const q = Math.min(1, this.k / D);
        m.y = this.from.y + (op[1] - this.from.y) * q * q; m.air = q < 1;
        if (q === 1) { this.puff(m.x + 3, m.y + 9, 6, 'd', 0.4); next(); }
      } else if (this.k >= op[1]) next();
      this.fades = this.fades.filter(f => { if (this.n < f.at) return true; f.b.st = 'fade'; f.b.k = 0; return false; });
      for (const b of this.blocks) {
        if (b.bump > 0) b.bump--;
        b.k++;
        if (b.st === 'rise' && b.k >= 80) b.st = 'on';
        if (b.st === 'fade' && b.k >= 100) { b.st = 'off'; b.used = false; b.bump = 40; }
      }
      for (const s of this.springs) if (s.k > 0) s.k--;
    },
    draw(p, t, hot) {
      for (let i = 0, n = pace(this, 600, hot, t); i < n; i++) this.step();
      this.frame++;
      this.bits = this.bits.filter(b => { b.x += b.vx; b.y += b.vy; b.vy += 0.06; return --b.life > 0; });
      for (const f of this.floors) p.rect(f.x0, f.y, f.x1 - f.x0, 1, 'k');
      for (const s of this.springs) {
        const py = s.y - (s.k > 60 ? 2 : s.k > 20 ? 6 : 4);
        p.rect(s.x - 1, py, 8, 1, 'k');
        for (let y = py + 1; y < s.y; y++) p.rect(s.x + ((y - py) % 2 ? 1 : 3), y, 2, 1, 'k');
      }
      this.blocks.forEach((b, i) => {
        const ic = S[b.icon], iw = ic[0].length, ih = ic.length;
        if (b.st !== 'off') {
          const q = b.st === 'rise' ? 1 - (1 - Math.min(1, b.k / 80)) ** 3 : 1;
          const bob = b.st === 'on' ? Math.round(Math.sin(this.frame * 0.25 + i * 2)) : 0;
          const x0 = b.x + Math.floor((7 - iw) / 2), y0 = Math.round(b.y - (ih + 2) * q) + bob;
          const gone = b.st === 'fade' ? b.k / 100 : 0;      // pixels drop out one by one
          for (let j = 0; j < ih; j++) for (let x = 0; x < iw; x++) {
            const ch = ic[j][x];
            if (ch !== '.' && ((x * 7 + j * 13 + i * 5) % 11) / 11 >= gone) p.px(x0 + x, y0 + j, ch);
          }
        }
        p.spr(S.brick, b.x - 7, b.y); p.spr(S.brick, b.x + 7, b.y);
        p.spr(b.used ? S.ublock : S.qblock, b.x, b.y - (b.bump > 30 ? 2 : b.bump > 0 ? 1 : 0));
      });
      for (const b of this.bits) p.px(b.x, b.y, b.c);
      const m = this.man;
      // the logic keeps a 6x10 box for him; the hand-drawn man is 3 cells wide and stands in its middle
      drawMan(p, S.man[m.air ? 1 : m.walk ? Math.floor(t * 14) % 2 : 0], m.x + 1.5, m.y + 10, m.dir);
    },
  },

  'x-big': {
    setup(p) {
      this.base = p.rows - 4;
      this.tree = genTree(Math.round(p.cols * 0.66), this.base, Math.min(p.rows * 0.62, 90), 11);
      this.st = carry(p, { tree: this.tree, gy: this.base + 1, x0: 6, dx: 6, max: 10 });
      this.t0 = null; this.followers = [];
    },
    draw(p, t) {
      if (this.t0 === null) this.t0 = t;
      const k = Math.min(1, (t - this.t0) / 0.6);
      drawTree(p, this.tree, (1 - Math.pow(1 - k, 3)) * this.tree.max, k === 1);
      if (k === 1) {
        for (let i = 0; i < STEPS; i++) stepCarry(this.st, false);
        drawCarry(p, this.st, t);
        if (Math.random() < 0.3) {
          const l = this.tree.leaves[Math.floor(Math.random() * this.tree.leaves.length)];
          this.followers.push({ x: l.x, y: l.y });
        }
      }
      this.followers = this.followers.filter(f => (f.y -= 0.7) > 0);
      for (const f of this.followers) p.px(f.x, f.y, 'b');
    },
  },

  'ai-big': {
    setup(p) {
      const y = Math.round(p.rows * 0.84);
      this.st = aiCrew(p, {
        xs: [0.18, 0.5, 0.82].map(v => Math.round(p.cols * v)), y, perRow: 3,
        crews: [
          { spr: 'clawd', w: 8, h: 6, names: ['Claude · personal agent: tasks + thoughts', 'Claude · project per direction', 'Claude · content project', 'Claude · animation workflow', 'Claude · video edit workflow'] },
          { spr: 'gpt', w: 7, h: 7, names: ['GPT · research', 'GPT · ideas', 'GPT · second opinion'] },
          { spr: 'crab', w: 9, h: 6, names: ['OpenClaw · research', 'OpenClaw · trends', 'OpenClaw · analysis', 'OpenClaw · hooks', 'OpenClaw · copy', 'OpenClaw · visuals', 'OpenClaw · video', 'OpenClaw · editor', 'OpenClaw · supervisor', 'OpenClaw · orchestrator'] },
        ],
      });
      const xs = this.st.xs;
      this.labels = [
        { x: xs[0], y: y + 6, text: 'CLAUDE ×5', color: 'var(--claude)' },
        { x: xs[1], y: y + 6, text: 'GPT ×3', color: 'var(--ink)' },
        { x: xs[2], y: y + 6, text: 'OPENCLAW ×10', color: 'var(--claw)' },
      ];
    },
    draw(p, t) { this.st.hover = this.hover; for (let i = 0; i < STEPS; i++) stepCrew(this.st); drawCrew(p, this.st, t, { fireW: 7, fireH: 12 }); },
    pick(gx, gy) {
      return this.st.agents.find(a => gx >= a.x - 1 && gx <= a.x + a.w + 1 && gy >= a.y - 3 && gy <= a.y + a.h + 1) || null;
    },
  },

  'inf-big': {
    setup(p) {
      const gy = p.rows - 6, infX = Math.max(28, Math.round(p.cols * 0.22));
      const cx0 = Math.round(p.cols * 0.36);
      const rowsN = Math.max(3, Math.min(6, Math.floor(p.rows * 0.5 / 6)));
      this.st = funnel(p, { gy, infX, cx0, cx1: p.cols - 3, rowsN, dx: 6, dy: 6, walk: 1.5 });
      const el = document.getElementById('users');
      this.st.onProgress = f => { if (el) el.textContent = Math.round(f * 90000).toLocaleString('en-US'); };
      this.labels = [
        { x: infX - 11.5, y: gy + 3, text: 'ME', color: 'var(--ink)' },
        { x: infX + 1.5, y: gy + 3, text: 'CREATOR', color: 'var(--inf)' },
        { x: (cx0 + p.cols - 3) / 2, y: gy + 3, text: 'THEIR AUDIENCE → USERS', color: 'var(--dim)' },
      ];
    },
    fps: 'raf',
    draw(p, t) { for (let i = 0, n = pace(this, 216, false, t); i < n; i++) stepFunnel(this.st); drawFunnel(p, this.st); },
  },

  // one tile on the Links page: pixels fly into the logo and come back in its color
  logo: {
    setup(p) {
      this.kind = p.c.dataset.logo;
      this.w = S[this.kind][0].length; this.h = S[this.kind].length;
      this.packets = []; this.step = 0; this.hop = 0;
    },
    draw(p, t, hot) {
      this.step++;
      const cx = p.cols / 2, cy = p.rows / 2, far = Math.max(p.cols, p.rows) * 0.75;
      const edge = () => { const a = Math.random() * Math.PI * 2; return { x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far }; };
      if (this.step % (hot ? 1 : 2) === 0) this.packets.push({ e: edge(), q: 0, back: false });
      this.packets = this.packets.filter(k => {
        k.q += hot ? 0.33 : 0.21;
        if (k.q >= 1) { if (k.back) return false; k.back = true; k.q = 0; k.e = edge(); this.hop = 2; }
        const q = k.back ? 1 - k.q : k.q;
        p.rect(k.e.x + (cx - k.e.x) * q, k.e.y + (cy - k.e.y) * q, 1, 1, k.back ? BRAND[this.kind] : 'k');
        return true;
      });
      const hop = this.hop > 0 ? (this.hop--, -1) : 0;
      p.spr(S[this.kind], Math.round(cx - this.w / 2), Math.round(cy - this.h / 2) + hop);
    },
  },
};

/* ---------- runtime ---------- */
const homeSize = w => Math.max(4, Math.round(w / 110));
const bigSize = w => Math.max(4, Math.round(w / 230));
const tileSize = (w, h) => Math.max(3, Math.floor(Math.min(w, h) / 30));
let active = [];

function mount(canvas, key, sizeFn) {
  const pix = new Pix(canvas, sizeFn);
  const scene = Object.create(scenes[key]);
  scene.setup(pix);
  return { pix, scene, hot: false, key };
}

function hoverable(el, m) {
  el._m = m;
  if (el._wired) return;
  el._wired = true;
  const set = v => () => { if (el._m) el._m.hot = v; };
  el.addEventListener('mouseenter', set(true));
  el.addEventListener('mouseleave', set(false));
  el.addEventListener('focus', set(true));
  el.addEventListener('blur', set(false));
}

function mountHome() {
  return [...document.querySelectorAll('#home .cell')].map(cell => {
    const m = mount(cell.querySelector('canvas'), cell.dataset.scene, scenes[cell.dataset.scene].size || homeSize);
    hoverable(cell, m);
    return m;
  });
}

function mountPage(view) {
  const out = [];
  const c = view.querySelector('canvas[data-scene]');
  if (c) {
    const m = mount(c, c.dataset.scene, bigSize);
    if (c.dataset.scene === 'ai-big') wireTips(c, m);
    placeLabels(m);
    out.push(m);
  }
  view.querySelectorAll('canvas[data-logo]').forEach(lc => {
    const m = mount(lc, 'logo', tileSize);
    hoverable(lc.closest('a'), m);
    out.push(m);
  });
  return out;
}

// text labels pinned to spots inside a scene
function placeLabels(m) {
  const hero = m.pix.c.parentElement;
  hero.querySelectorAll('.cv-label').forEach(e => e.remove());
  for (const l of m.scene.labels || []) {
    const d = document.createElement('span');
    d.className = 'cv-label px'; d.textContent = l.text; d.style.color = l.color;
    d.style.left = l.x * m.pix.P + 'px';
    d.style.top = l.y * m.pix.P + 'px';
    hero.appendChild(d);
  }
}

function wireTips(canvas, m) {
  const tip = document.getElementById('tip');
  canvas.onmousemove = e => {
    const r = canvas.getBoundingClientRect();
    const a = m.scene.pick((e.clientX - r.left) / m.pix.P, (e.clientY - r.top) / m.pix.P);
    m.scene.hover = a;
    if (a) {
      tip.hidden = false; tip.textContent = a.name;
      tip.style.left = (a.x + a.w / 2) * m.pix.P + 'px';
      tip.style.top = (a.y - 4) * m.pix.P + 'px';
    } else tip.hidden = true;
  };
  canvas.onmouseleave = () => { tip.hidden = true; m.scene.hover = null; };
}

function frame(now) {
  const t = now / 1000;
  for (const m of active) {
    // 'raf' scenes are drawn on every screen frame; the rest keep their chunky 24 a second
    const tick = !reduce && m.scene.fps === 'raf' ? now : Math.floor(t * (reduce ? 1 : m.scene.fps || FPS));
    if (tick !== m.tick) { m.tick = tick; m.pix.clear(); m.scene.draw(m.pix, t, m.hot); }
  }
  drawFx(now);
  requestAnimationFrame(frame);
}

/* ---------- cursor + transitions ---------- */
const fx = document.getElementById('fx');
const fctx = fx.getContext('2d');
let trail = [], mouse = null, cursorColor = C.k, trans = null;
function sizeFx() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  fx.width = innerWidth * dpr; fx.height = innerHeight * dpr;
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
const colorFor = { x: C.b, ai: C.o, influencer: C.p, links: C.t };
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const G = 8, x = Math.floor(e.clientX / G) * G, y = Math.floor(e.clientY / G) * G;
  const cell = e.target.closest && e.target.closest('.cell');
  cursorColor = cell ? colorFor[cell.dataset.scene] : C.k;
  if (!mouse || mouse.x !== x || mouse.y !== y) trail.push({ x, y, life: 1, c: cursorColor });
  mouse = { x, y };
});
document.addEventListener('pointerleave', () => { mouse = null; });

function drawFx(now) {
  fctx.clearRect(0, 0, innerWidth, innerHeight);
  trail = trail.filter(d => (d.life -= 0.06) > 0);
  for (const d of trail) { fctx.globalAlpha = d.life * 0.6; fctx.fillStyle = d.c; fctx.fillRect(d.x + 2, d.y + 2, 4, 4); }
  fctx.globalAlpha = 1;
  if (mouse && !xWand) { fctx.fillStyle = cursorColor; fctx.fillRect(mouse.x, mouse.y, 8, 8); }
  if (trans) {
    const k = Math.min(1, (now - trans.start) / trans.dur);
    const n = Math.floor(k * trans.cells.length);
    fctx.fillStyle = C.k;
    if (trans.phase === 'in') { for (let i = 0; i < n; i++) { const c = trans.cells[i]; fctx.fillRect(c[0], c[1], trans.G, trans.G); } }
    else { for (let i = n; i < trans.cells.length; i++) { const c = trans.cells[i]; fctx.fillRect(c[0], c[1], trans.G, trans.G); } }
    if (k === 1) {
      if (trans.phase === 'in') { trans.done(); trans.phase = 'out'; trans.start = now; }
      else trans = null;
    }
  }
}

function pixelTransition(done) {
  if (reduce) { done(); return; }
  const G = 32, cells = [];
  for (let y = 0; y < innerHeight; y += G) for (let x = 0; x < innerWidth; x += G) cells.push([x, y]);
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  trans = { cells, G, dur: 320, start: performance.now(), phase: 'in', done };
}

/* ---------- counters ---------- */
function runCounters(view) {
  view.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, fmt = el.dataset.fmt, suf = el.dataset.suffix || '';
    const t0 = performance.now(), dur = 450;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), v = to * (1 - Math.pow(1 - k, 4));
      el.textContent = fmt === 'k' ? (v >= 1000 ? Math.round(v / 1000) + 'K' : Math.round(v)) : Math.round(v) + suf;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const deal = view.querySelector('#deal');
  if (deal) {
    clearInterval(deal._iv);
    const run = () => {
      const t0 = performance.now();
      const step = now => {
        const k = Math.min(1, (now - t0) / 350);
        const v = Math.round(400 - 380 * (1 - Math.pow(1 - k, 3)));
        deal.textContent = '$' + (k < 1 && Math.random() < 0.15 ? Math.floor(Math.random() * 400) : v);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    run(); deal._iv = setInterval(run, 1500);
  }
}

/* ---------- X page: BEFORE / AFTER phones (draft, X-page thread owns this block) ---------- */
const X_LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
const X_ICO = {
  reply: '<path d="M4 5h16v11H9l-4 4V5z"/>',
  rt: '<path d="M6 8h11l-3-3M18 16H7l3 3"/>',
  like: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  views: '<path d="M5 20V12M10 20V6M15 20v-9M20 20V9"/>',
};
const xIco = k => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8">${X_ICO[k]}</svg>`;
const X_FEED = {
  before: {
    tag: 'BEFORE', name: 'Your Brand', handle: 'yourbrand', badge: false,
    bio: 'Building the future of web3 🚀 | NFA | DMs open',
    following: '312', followers: '87',
    caption: 'probably your X right now',
    posts: [
      ['gm', 0, 0, 1, 14],
      ['Big things coming soon. Stay tuned 👀', 0, 0, 2, 31],
      ['We are excited to announce our partnership with [partner] 🤝', 0, 1, 3, 48],
      ['Like and RT if you are bullish 🔥🔥🔥', 1, 0, 0, 22, true],
      ['gm again. who is building this weekend?', 0, 0, 1, 9],
      ['Thread 🧵 1/12 why our token is different', 0, 0, 2, 40],
      ['Giveaway! Follow + RT + tag 3 friends 🎁', 2, 1, 4, 66],
    ],
    end: 'LAUGHING CAT · SOUND',
  },
  after: {
    tag: 'AFTER', name: 'Your Brand', handle: 'yourbrand', badge: true,
    bio: 'The app everyone on your timeline is talking about.',
    following: '412', followers: '150K',
    caption: 'your X after we work together',
    posts: [
      ['Everyone said organic on X is dead. Here is how we got 1M site visits in 3 months 🧵', '1.2K', '4.8K', '21K', '2.1M'],
      ['This chart is why we stopped paying for ads', '640', '2.3K', '12K', '980K', true],
      ['Nobody believed this would work. Day 30:', '410', '1.1K', '8.7K', '640K'],
      ['We asked 10,000 users one question. The answers surprised us', '890', '3.0K', '15K', '1.4M', true],
      ['Ship it ugly, fix it live. Our launch in 1 post', '220', '760', '5.9K', '410K'],
    ],
    end: 'ZOOLANDER COAL MINE CLIP',
  },
};
function xPost(f, p) {
  const [text, rep, rt, like, views, media] = p;
  return `<article class="xp">
    <i class="xav"></i>
    <div class="xbody">
      <p class="xmeta"><b>${f.name}</b>${f.badge ? '<span class="xbadge"></span>' : ''}<span>@${f.handle} · 1h</span></p>
      <p class="xtext">${text}</p>
      ${media ? '<div class="xmedia"></div>' : ''}
      <p class="xacts"><span>${xIco('reply')}${rep}</span><span>${xIco('rt')}${rt}</span><span>${xIco('like')}${like}</span><span>${xIco('views')}${views}</span></p>
    </div>
  </article>`;
}
function xSide(mode) {
  const f = X_FEED[mode];
  return `<div class="xb-side" data-mode="${mode}">
    <p class="px xb-tag">${f.tag}</p>
    <div class="iphone">
      <i class="btn b-act"></i><i class="btn b-up"></i><i class="btn b-down"></i><i class="btn b-pow"></i>
      <div class="phone">
        <div class="screen">
          <div class="hs">
            <div class="app-wrap">
              <button class="app" type="button" aria-label="Open X">${X_LOGO}</button>
              <span class="app-name">X</span>
            </div>
            <p class="px hs-hint">TAP THE APP</p>
          </div>
          <div class="xapp">
            <div class="xfeed">
              <div class="xban"></div>
              <div class="xprof">
                <i class="xav big"></i>
                <p class="xname">${f.name}${f.badge ? '<span class="xbadge"></span>' : ''}</p>
                <p class="xdim">@${f.handle}</p>
                <p class="xbio">${f.bio}</p>
                <p class="xdim"><b>${f.following}</b> Following &nbsp; <b>${f.followers}</b> Followers</p>
              </div>
              <p class="xtabs"><b>Posts</b><span>Replies</span><span>Media</span></p>
              ${f.posts.map(p => xPost(f, p)).join('')}
              <p class="xend">You're all caught up</p>
            </div>
          </div>
          <div class="sbar"><span class="sb-time">9:41</span><span class="sb-ic">
            <svg viewBox="0 0 17 11" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="7" width="3" height="4"/><rect x="4" y="5" width="3" height="6"/><rect x="8" y="3" width="3" height="8"/><rect x="12" y="0" width="3" height="11"/></svg>
            <svg viewBox="0 0 15 11" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="2" width="2" height="2"/><rect x="2" y="0" width="11" height="2"/><rect x="13" y="2" width="2" height="2"/><rect x="3" y="4" width="2" height="2"/><rect x="5" y="3" width="5" height="2"/><rect x="10" y="4" width="2" height="2"/><rect x="6" y="7" width="3" height="3"/></svg>
            <svg viewBox="0 0 25 12" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 0h20v1H1zM1 11h20v1H1zM0 1h1v10H0zM21 1h1v10h-1zM23 4h2v4h-2z" opacity=".45"/><rect x="2" y="2" width="16" height="8"/></svg>
          </span></div>
          <i class="island"></i>
          <i class="homebar"></i>
        </div>
      </div>
    </div>
  </div>`;
}
// the Mac in the middle plays the reaction to whichever feed was scrolled to the end
// the Mac in the middle plays the reaction of whichever phone opened X. Videos live in media/, a dashed frame stands in until a file is there
const X_VIDEO = { before: 'media/before.mp4', after: 'media/after.mp4', idle: 'media/idle.mp4' };
const X_VOLUME = 0.3;              // quiet by default, so the page never yells
const MAC_W = 96, MAC_H = 60;     // the Mac shows everything at this many pixels
function xMac() {
  const v = mode => `<video data-r="${mode}" src="${X_VIDEO[mode]}" playsinline preload="auto"${mode === 'idle' ? ' loop muted autoplay' : ''}></video>`;
  return `<div class="mac">
    <p class="px mac-title">USER REACTION</p>
    <div class="mac-body"><div class="mac-in">
      <div class="mac-screen">
        <canvas class="mac-px" width="${MAC_W}" height="${MAC_H}" aria-hidden="true"></canvas>
        ${v('idle')}${v('before')}${v('after')}
        <div class="poke" aria-hidden="true"><i></i><i></i><i></i></div>
        <button class="mac-mute" type="button" aria-label="Sound on or off"></button>
      </div>
      <i class="mac-chin"></i>
    </div></div>
    <i class="mac-neck"></i><i class="mac-foot"></i>
  </div>`;
}
function initXPage() {
  const root = document.getElementById('xb');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = xSide('before') + xMac() + xSide('after');
  const sides = [...root.querySelectorAll('.xb-side')];
  sides.forEach(side => {
    const feed = side.querySelector('.xfeed');
    side.querySelector('.app').addEventListener('click', () => {
      sides.forEach(o => { if (o !== side) o.classList.remove('open'); });   // the other phone puts X away
      side.classList.add('open');
      feed.scrollTop = 0;
      root.dataset.react = '';
      void root.offsetWidth;                   // restart the screen-on and poke animations every time
      root.dataset.react = side.dataset.mode;
      xPlay(root, side.dataset.mode);
    });
  });
  // a reaction plays once, then the Mac goes back to the idle cat
  root.querySelectorAll('.mac video').forEach(v => {
    if (v.dataset.r !== 'idle') v.addEventListener('ended', () => { if (root.dataset.react === v.dataset.r) { root.dataset.react = ''; xPlay(root, 'idle'); } });
  });
  // the speaker shows whether you hear the Mac right now; the idle cat starts silent until the visitor taps something
  root.classList.add('silent');
  root.querySelector('.mac-mute').addEventListener('click', () => {
    const mute = !root.classList.contains('silent');
    root.classList.toggle('muted', mute);
    root.classList.toggle('silent', mute);
    root.querySelectorAll('.mac video').forEach(v => { v.muted = mute; v.volume = X_VOLUME; });
  });
  // the Mac screen is one small canvas: white noise until a phone opens X, then the video, pixel by pixel
  const cv = root.querySelector('.mac-px'), cx = cv.getContext('2d'), img = cx.createImageData(MAC_W, MAC_H);
  cx.imageSmoothingEnabled = false;
  let last = 0;
  const draw = now => {
    requestAnimationFrame(draw);
    if (root.offsetParent === null || now - last < 40) return;   // 25 fps is plenty for a pixel screen
    last = now;
    const mode = root.dataset.react || 'idle', v = root.querySelector(`.mac video[data-r="${mode}"]`);
    if (v && v.readyState >= 2) {
      const vw = v.videoWidth, vh = v.videoHeight, k = Math.max(MAC_W / vw, MAC_H / vh);
      const sw = MAC_W / k, sh = MAC_H / k, sx = (vw - sw) / 2, sy = (vh - sh) * (mode === 'after' ? 0.5 : 0.3);
      cx.drawImage(v, sx, sy, sw, sh, 0, 0, MAC_W, MAC_H);
      return;
    }
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) { const g = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = g; d[i + 3] = 255; }
    cx.putImageData(img, 0, 0);
  };
  requestAnimationFrame(draw);
}
function xPlay(root, mode, quiet) {
  root.querySelectorAll('.mac video').forEach(v => {
    if (v.dataset.r !== mode) { v.pause(); return; }
    v.currentTime = 0;
    v.muted = quiet || root.classList.contains('muted');
    v.volume = X_VOLUME;
    // the tap on the app is a user gesture, so sound is allowed; if a browser still refuses, play muted
    root.classList.toggle('silent', v.muted);
    v.play().catch(() => { v.muted = true; root.classList.add('silent'); v.play().catch(() => {}); });
  });
}
function resetXPage() {
  const root = document.getElementById('xb');
  if (root) { root.dataset.react = ''; root.querySelectorAll('.mac video').forEach(v => { if (v.dataset.r !== 'idle') v.pause(); }); xPlay(root, 'idle', true); }
  document.querySelectorAll('.xb-side').forEach(s => s.classList.remove('open'));
}
initXPage();
addEventListener('hashchange', () => {
  if (location.hash === '#x') resetXPage();
  else document.querySelectorAll('#xb video').forEach(v => v.pause());   // nothing plays off the X page
});

/* ---------- X page: analytics dashboard, a magic wand wipes the bad numbers away (X-page thread owns this block) ---------- */
let xWand = false;   // true while the wand is the cursor, the pixel square cursor hides
const DASH = {
  bad: {
    follows: { top: 10, bottom: -25, ticks: [10, 0, -10, -25],
      up: [1, 0, 2, 0, 0, 1, 0, 0, 3, 0, 0, 1, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 1, 0, 0, 2, 0, 0],
      down: [-8, -12, -6, -15, -10, -9, -14, -7, -11, -18, -9, -12, -6, -10, -13, -8, -16, -11, -9, -12, -14, -8, -10, -19, -12, -9, -11, -7] },
    posts: { top: 30, ticks: [30, 20, 10, 0],
      p: [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
      r: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0] },
    stats: [['Impressions', '1.2K', -38], ['Engagement rate', '0.1%', -52], ['Engagements', '14', -61], ['Profile visits', '9', -70], ['Replies', '0', -100],
      ['Likes', '11', -44], ['Reposts', '1', -80], ['Bookmarks', '0', -100], ['Shares', '0', -100]],
    check: ['3', '87'], active: ['≈12', '87'],
  },
  good: {
    follows: { top: 1000, bottom: -100, ticks: [1000, 500, 0],
      up: [232, 188, 251, 620, 168, 287, 97, 243, 299, 1000, 279, 204, 159, 172, 540, 257, 167, 211, 173, 870, 258, 165, 85, 181, 207, 710, 165, 297],
      down: [-11, -22, -10, -16, -26, -34, -17, -15, -27, -19, -14, -20, -31, -14, -12, -11, -21, -39, -35, -28, -37, -37, -31, -27, -23, -19, -23, -13] },
    posts: { top: 25, ticks: [25, 20, 10, 0],
      p: [3, 2, 3, 2, 2, 3, 2, 2, 3, 1, 1, 3, 2, 1, 2, 1, 2, 2, 1, 3, 1, 3, 3, 2, 2, 3, 2, 3],
      r: [17, 19, 17, 11, 11, 14, 17, 20, 11, 10, 14, 20, 19, 20, 17, 14, 16, 20, 15, 10, 17, 15, 12, 19, 11, 17, 10, 13] },
    stats: [['Impressions', '1.4M', 225], ['Engagement rate', '1%', 27], ['Engagements', '36K', 315], ['Profile visits', '20K', 132], ['Replies', '2,432', 62],
      ['Likes', '10.8K', 375], ['Reposts', '552', 334], ['Bookmarks', '2.5K', 532], ['Shares', '278', 517]],
    check: ['25K', '185.9K'], active: ['≈93K', '185.9K'],
  },
};
const DASH_DAYS = ['Oct 18', 'Oct 23', 'Oct 28', 'Nov 2', 'Nov 7', 'Nov 12'];
// a bar chart in the style of X analytics, as one SVG
function dashChart(kind, d) {
  const W = 420, H = 170, L = 34, T = 10, B = 140, n = 28, step = (W - L - 8) / n;
  const top = d.top, bottom = d.bottom || 0, y = v => T + (top - v) / (top - bottom) * (B - T);
  let g = d.ticks.map(t => `<line x1="${L}" x2="${W - 4}" y1="${y(t)}" y2="${y(t)}" stroke="#2F3336" stroke-width="1"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('');
  for (let i = 0; i < n; i++) {
    const x = L + 6 + i * step;
    if (kind === 'follows') {
      if (d.up[i] > 0) g += `<rect x="${x}" y="${y(d.up[i])}" width="${step * 0.55}" height="${y(0) - y(d.up[i])}" rx="2" fill="#1D9BF0"/>`;
      if (d.down[i] < 0) g += `<rect x="${x}" y="${y(0)}" width="${step * 0.55}" height="${y(d.down[i]) - y(0)}" rx="2" fill="#F4212E"/>`;
    } else {
      const w = step * 0.26;
      if (d.p[i] > 0) g += `<rect x="${x}" y="${y(d.p[i])}" width="${w}" height="${Math.max(2, y(0) - y(d.p[i]))}" rx="1.5" fill="#1D9BF0"/>`;
      if (d.r[i] > 0) g += `<rect x="${x + w + 1.5}" y="${y(d.r[i])}" width="${w}" height="${Math.max(2, y(0) - y(d.r[i]))}" rx="1.5" fill="#00BA7C"/>`;
    }
  }
  g += DASH_DAYS.map((t, i) => `<text x="${L + 20 + i * (W - L - 40) / 5}" y="${H - 6}" text-anchor="middle">${t}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${g}</svg>`;
}
function dashLayer(mode) {
  const d = DASH[mode];
  const stat = ([name, val, ch]) => `<div class="dc"><p class="dc-n">${name}</p><p class="dc-v">${val}<span class="${ch < 0 ? 'down' : 'up'}">${ch < 0 ? '↓' : '↑'}${Math.abs(ch)}%</span></p></div>`;
  return `<div class="dl dl-${mode}">
    <div class="dgrid2">
      <div class="dc dchart"><p class="dc-t">Follows over time</p>${dashChart('follows', d.follows)}</div>
      <div class="dc dchart"><p class="dc-t"><span class="pill b">Posts</span><span class="pill g">Replies</span></p>${dashChart('posts', d.posts)}</div>
    </div>
    <div class="dgrid5">${d.stats.map(stat).join('')}</div>
    <p class="dh">Followers</p>
    <div class="dgrid2">
      <div class="dc"><p class="dc-n">Checkmark followers <span class="xbadge"></span></p><p class="dc-v big">${d.check[0]}<small>/ ${d.check[1]}</small></p></div>
      <div class="dc"><p class="dc-n">Active followers</p><p class="dc-v big">${d.active[0]}<small>/ ${d.active[1]}</small></p></div>
    </div>
  </div>`;
}
const WAND = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path fill="#FFC400" d="M2 0h1v2H2zM0 2h2v1H0zM3 2h2v1H3zM2 3h1v2H2z"/><path fill="#fff" d="M2 2h1v1H2z"/><path fill="#0A0A0A" d="M5 5h2v2H5zM7 7h2v2H7zM9 9h2v2H9zM11 11h2v2h-2zM13 13h2v2h-2z"/><path fill="#fff" d="M5 5h1v1H5z"/></svg>';
function initDash() {
  const root = document.getElementById('xdash');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = `<p class="px dash-hint">WAVE THE MAGIC WAND OVER MY STATS ✦</p>
    <div class="dash-wrap">${dashLayer('good')}${dashLayer('bad')}</div>
    <div class="wand" aria-hidden="true">${WAND}</div>`;
  const wrap = root.querySelector('.dash-wrap'), bad = root.querySelector('.dl-bad'), wand = root.querySelector('.wand');
  const SC = 8;                                   // the mask is 8x coarser than the page: soft, chunky erasing
  const mk = document.createElement('canvas'), mx = mk.getContext('2d');
  let queued = false, strokes = 0, done = false, last = null;
  const paint = () => { queued = false; const u = `url(${mk.toDataURL()})`; bad.style.webkitMaskImage = u; bad.style.maskImage = u; };
  const reset = () => {
    const r = wrap.getBoundingClientRect();
    mk.width = Math.max(1, Math.ceil(r.width / SC)); mk.height = Math.max(1, Math.ceil(r.height / SC));
    mx.globalCompositeOperation = 'source-over'; mx.fillStyle = '#fff'; mx.fillRect(0, 0, mk.width, mk.height);
    done = false; strokes = 0; last = null; root.classList.remove('clean'); paint();
  };
  const finish = () => {
    if (done) return;
    done = true; root.classList.add('clean');
    const r = wrap.getBoundingClientRect();
    for (let i = 0; i < 40; i++) spark(r.left + Math.random() * r.width, r.top + Math.random() * r.height, true);
  };
  const cleared = () => {
    const a = mx.getImageData(0, 0, mk.width, mk.height).data;
    let gone = 0;
    for (let i = 3; i < a.length; i += 16) if (a[i] < 128) gone++;
    return gone / (a.length / 16);
  };
  const erase = (x, y) => {
    if (done) return;
    const R = 46 / SC;
    mx.globalCompositeOperation = 'destination-out';
    const p = { x: x / SC, y: y / SC };
    const from = last || p, n = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / (R / 2)));
    for (let i = 1; i <= n; i++) {
      const cx = from.x + (p.x - from.x) * i / n, cy = from.y + (p.y - from.y) * i / n;
      mx.beginPath(); mx.arc(cx, cy, R, 0, Math.PI * 2); mx.fill();
    }
    last = p;
    if (!queued) { queued = true; requestAnimationFrame(paint); }
    if (++strokes % 12 === 0 && cleared() > 0.55) finish();
  };
  const sparkC = ['#FFC400', '#1D9BF0', '#7C5CFF', '#FFFFFF', '#00BA7C'];
  function spark(x, y, big) {
    const s = document.createElement('i');
    s.className = 'spark';
    const a = Math.random() * Math.PI * 2, d = (big ? 40 : 16) + Math.random() * (big ? 60 : 26);
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.background = sparkC[Math.floor(Math.random() * sparkC.length)];
    s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d + 'px');
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 650);
  }
  wrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { xWand = true; root.classList.add('wanding'); } last = null; });
  wrap.addEventListener('pointerleave', () => { xWand = false; root.classList.remove('wanding'); last = null; });
  wrap.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    wand.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    const r = wrap.getBoundingClientRect();
    erase(e.clientX - r.left, e.clientY - r.top);
    if (Math.random() < 0.5) spark(e.clientX, e.clientY);
  });
  // phones and tablets: the wand sweeps across by itself once the dashboard is in view
  const auto = () => {
    if (done) return;
    const r = wrap.getBoundingClientRect(), t0 = performance.now(), dur = 1800, rows = 4;
    root.classList.add('wanding', 'auto');
    const go = now => {
      const k = Math.min(1, (now - t0) / dur), row = Math.min(rows - 1, Math.floor(k * rows)), q = k * rows - row;
      const x = (row % 2 ? 1 - q : q) * r.width, y = (row + 0.5) / rows * r.height;
      const rr = wrap.getBoundingClientRect();
      wand.style.transform = `translate(${rr.left + x}px,${rr.top + y}px)`;
      erase(x, y);
      if (Math.random() < 0.6) spark(rr.left + x, rr.top + y);
      if (k < 1) requestAnimationFrame(go); else { root.classList.remove('wanding', 'auto'); finish(); }
    };
    requestAnimationFrame(go);
  };
  new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting && matchMedia('(hover: none)').matches) auto();
  }, { threshold: 0.45 }).observe(wrap);
  // a fresh bad layer whenever the dashboard appears or changes size
  new ResizeObserver(() => { if (wrap.offsetWidth) reset(); }).observe(wrap);
}
initDash();

/* ---------- router ---------- */
const views = { '': 'home', x: 'v-x', ai: 'v-ai', influencer: 'v-influencer', links: 'v-links' };
let current = null;
function show(name, animate) {
  const id = views[name] ?? 'home';
  const swap = () => {
    document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== id; });
    window.scrollTo(0, 0);
    const view = document.getElementById(id);
    active = id === 'home' ? mountHome() : mountPage(view);
    if (id !== 'home') runCounters(view);
    current = id;
  };
  if (animate && current !== null) pixelTransition(swap); else swap();
}
addEventListener('hashchange', () => show(location.hash.slice(1), true));
addEventListener('resize', () => {
  sizeFx();
  for (const m of active) { m.pix.resize(); m.scene.setup(m.pix); if (m.scene.labels) placeLabels(m); }
});

/* ---------- clock ---------- */
function clock() {
  const el = document.getElementById('clock');
  const s = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' });
  el.textContent = 'WARSAW ' + s;
}
clock(); setInterval(clock, 30000);

// the Links level is laid out around the word, so lay it out again once the web font is in
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { for (const m of active) if (m.key === 'links') m.scene.setup(m.pix); });
window.__dk = () => active; // handy for debugging scenes from the console
sizeFx();
show(location.hash.slice(1), false);
requestAnimationFrame(frame);
