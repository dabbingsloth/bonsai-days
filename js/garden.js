/* Bonsai Days — Your Garden (庭): an open-ended mode that unlocks after the 15-day story.
   This file holds the garden save, the day-by-day simulation, the optional character lines,
   milestone rewards and the drawing of the garden shelves. game.js does the screens and care visits.
   The story save ("bonsai-days-save-v1") is never written here; the garden has its own key. */
(function () {
  const BD = window.BD;
  const { clamp, f, rng, mix } = BD.util;
  const ADMIN = !!window.BD_ADMIN; // admin.html uses separate save slots
  const KEY = ADMIN ? 'bonsai-days-admin-garden-v1' : 'bonsai-days-garden-v1';
  const STORY_KEY = ADMIN ? 'bonsai-days-admin-save-v1' : 'bonsai-days-save-v1';
  const SPOTS = 5;
  const SEASON_DAYS = 10; // about ten garden days per season
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  const SEASON_NAME = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
  const SEASON_JP = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  // how much soil moisture a day takes away (fastest in summer, slowest in winter)
  const DRY = { spring: 0.27, summer: 0.42, autumn: 0.22, winter: 0.1 };
  // how much a young tree grows in a day (most in spring, none while dormant)
  const GROW = { spring: 0.03, summer: 0.018, autumn: 0.008, winter: 0 };
  const DAMP = 0.4; // at or above this the soil is still damp: leave it

  const REWARDS = [
    { id: 'oribe', kind: 'glaze', name: 'Oribe green glaze', why: 'three trees planted', test: (g) => g.stats.planted >= 3 },
    { id: 'kaki', kind: 'glaze', name: 'Persimmon glaze', why: '30 days in the garden', test: (g) => g.day >= 30 },
    { id: 'yukiwa', kind: 'motif', name: 'Snow-ring motif', why: 'a full year of seasons', test: (g) => g.day >= SEASON_DAYS * 4 },
    { id: 'momiji', kind: 'motif', name: 'Maple-leaf motif', why: 'a full year of seasons', test: (g) => g.day >= SEASON_DAYS * 4 },
  ];

  let G = null;
  const blank = () => ({ v: 1, unlocked: false, day: 0, era: 1, trees: [], bench: [], adopted: [], unlocks: [], journal: [], lineBag: [], recentLines: [], stats: { planted: 0, visits: 0 } });
  const newId = () => 't' + Date.now().toString(36) + Math.floor(Math.random() * 1e5).toString(36);

  function storySave() { try { return JSON.parse(localStorage.getItem(STORY_KEY)); } catch (e) { return null; } }
  function load() {
    let g = null;
    try { g = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode etc. */ }
    G = Object.assign(blank(), g && Array.isArray(g.trees) ? g : {});
    G.stats = Object.assign({ planted: 0, visits: 0 }, G.stats);
    ['bench', 'lineBag', 'recentLines'].forEach((k) => { if (!Array.isArray(G[k])) G[k] = []; });
    // older garden saves kept given-away trees only as ids
    if (Array.isArray(G.given)) delete G.given;
    // a story finished before the garden existed (or before this visit): unlock and move its tree in
    const s = storySave();
    if (s && s.done && BD.tree.SPECIES[s.species]) { G.unlocked = true; adopt(s); }
    applyUnlocks();
    return G;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) { /* ignore */ } }
  const get = () => G || load();
  const isUnlocked = () => get().unlocked;
  function markUnlocked() { get().unlocked = true; save(); }

  // The finished story tree moves into the garden, keeping species, pot, style, branch angle and sun.
  // Returns the new tree, null if it was already there, or 'full' if every spot is taken.
  function adopt(s) {
    const g = get();
    const key = s.species + ':' + s.seed;
    if (g.adopted.includes(key)) return null;
    g.adopted.push(key);
    const t = {
      id: newId(), species: s.species, seed: s.seed,
      potDesign: s.potDesign || (s.choices && s.choices.pot) || 'rect',
      choices: { style: (s.choices && s.choices.style) || 'informal', sweep: (s.choices && s.choices.sweep) || null, sun: (s.choices && s.choices.sun) || 'morning' },
      growth: 1, ramif: s.ramif || 0, pruned: s.pruned || 0,
      lastWatered: g.day, moisture: 0.7, planted: g.day, health: 1, thirst: 0, shoots: 0, shootClock: 0, fromStory: true, age: 0,
    };
    g.stats.planted++;
    // shelves full: the tree waits safely on Sensei's bench until a spot frees up
    if (g.trees.length >= SPOTS) { t.waiting = true; g.bench.push(t); save(); return 'full'; }
    g.trees.push(t);
    save();
    return t;
  }
  // a fresh seedling from the pot designer
  function plant(species, potDesign, seed) {
    const g = get();
    if (g.trees.length >= SPOTS) return null;
    const t = {
      id: newId(), species, seed: seed || (Math.random() * 1e9) >>> 0, potDesign,
      choices: { style: null, sweep: null, sun: null },
      growth: 0.02, ramif: 0, pruned: 0, lastWatered: g.day, moisture: 0.8, planted: g.day, health: 1, thirst: 0, shoots: 0, shootClock: 0, age: 0,
    };
    g.trees.push(t);
    g.stats.planted++;
    save();
    return t;
  }

  // Sensei's bench: trees given to Sensei, or finished story trees waiting for a free spot.
  // Sensei looks after them (no drying, no neglect) until you bring them back.
  function giveToSensei(t) {
    const g = get();
    g.trees = g.trees.filter((x) => x !== t);
    t.waiting = false; t.given = true;
    t.moisture = 0.7; t.health = 1; t.thirst = 0;
    g.bench.push(t);
    save();
  }
  function bringBack(t) {
    const g = get();
    if (g.trees.length >= SPOTS) return false;
    g.bench = g.bench.filter((x) => x !== t);
    delete t.waiting; delete t.given;
    t.moisture = Math.max(t.moisture, 0.6);
    g.trees.push(t);
    save();
    return true;
  }

  const seasonAt = (day) => SEASONS[Math.floor(day / SEASON_DAYS) % 4];
  const season = () => seasonAt(get().day);
  // the tree renderer's season names: autumn turns 'late' in its second half
  function renderSeason(day) {
    const s = seasonAt(day == null ? get().day : day);
    if (s === 'autumn' && (day == null ? get().day : day) % SEASON_DAYS >= 6) return 'late';
    return s;
  }
  const dayLabel = () => `${SEASON_NAME[season()]} ${SEASON_JP[season()]} · Year ${year()}, day ${(get().day % SEASON_DAYS) + 1}`;
  const year = () => Math.floor(get().day / (SEASON_DAYS * 4)) + 1;
  const isDry = (t) => t.moisture < DAMP;
  const wilt = (t) => clamp((0.75 - t.health) / 0.5, 0, 1);
  const neglected = (t) => t.health < 0.7;

  // Move time forward one garden day. Returns the names of anything newly unlocked.
  function nextDay() {
    const g = get();
    g.day++;
    g.bench.forEach((t) => { t.age = (t.age || 0) + 1; });
    const se = seasonAt(g.day);
    g.trees.forEach((t) => {
      t.moisture = Math.max(0, t.moisture - DRY[se] * (t.growth < 0.15 ? 1.15 : 1));
      // gentle: no tree ever dies. Thirsty trees droop and brown a little; care brings them back.
      if (t.moisture < 0.1) { t.thirst = (t.thirst || 0) + 1; if (t.thirst >= 2) t.health = Math.max(0.3, t.health - 0.16); }
      else { t.thirst = 0; t.health = Math.min(1, t.health + 0.1); }
      t.age = (t.age || 0) + 1;
      if (t.growth < 1) t.growth = Math.min(1, t.growth + GROW[se] * (0.5 + 0.5 * t.health));
      // a grown tree keeps developing: each spring of good care makes its pads a little fuller
      else if (se === 'spring' && t.health > 0.8) t.fullness = Math.min(4, (t.fullness || 0) + 0.06);
      // long shoots show up every few days in the growing season
      if ((se === 'spring' || se === 'summer') && t.growth >= 0.25) {
        t.shootClock = (t.shootClock || 0) + 1;
        if (t.shootClock >= (se === 'spring' ? 3 : 4)) { t.shootClock = 0; t.shoots = Math.min(4, (t.shoots || 0) + 1); }
      }
    });
    const news = applyUnlocks();
    save();
    return news;
  }

  function applyUnlocks() {
    const g = G;
    const news = [];
    REWARDS.forEach((r) => { if (!g.unlocks.includes(r.id) && r.test(g)) { g.unlocks.push(r.id); news.push(r); } });
    g.unlocks.forEach((id) => BD.pots.unlocked.add(id));
    if (news.length) save();
    return news;
  }
  // garden journal notes live in the garden save
  function note(id) {
    const g = get();
    if (!BD.story.JOURNAL[id] || g.journal.includes(id)) return false;
    g.journal.push(id);
    save();
    return true;
  }

  // One short line, about one visit in four, chosen to fit the tree, season and art style.
  function pickLine(t, era, R) {
    R = R || Math.random;
    const g = get();
    // a shuffled bag of four visits with exactly one line in it, refilled when empty
    if (!g.lineBag.length) { g.lineBag = [true, false, false, false].sort(() => R() - 0.5); }
    const speak = g.lineBag.shift();
    save();
    if (!speak) return null;
    const L = BD.story.GARDEN_LINES;
    const se = season();
    const fits = (x) => !x.when || ((!x.when.species || x.when.species === t.species) && (!x.when.season || x.when.season === se));
    let pool;
    if (neglected(t)) pool = L.neglected;
    else {
      const groups = [isDry(t) ? L.dry : L.damp, L[se], L[t.species]];
      if (era === 2) groups.push(L.ink);
      if (era === 3) groups.push(L.light);
      pool = groups[Math.floor(R() * groups.length)];
    }
    pool = (pool || []).filter(fits);
    // skip lines heard recently, unless that empties the pool
    const keyOf = (x) => (typeof x.t === 'string' ? x.t : JSON.stringify(x.t));
    const fresh = pool.filter((x) => !g.recentLines.includes(keyOf(x)));
    if (fresh.length) pool = fresh;
    if (!pool.length) return null;
    const line = pool[Math.floor(R() * pool.length)];
    g.recentLines = [keyOf(line), ...g.recentLines].slice(0, 12);
    save();
    return line;
  }

  // ---------- drawing the garden ----------
  // Spots on wooden display shelves. Wide screens: two tiers (2 above, 3 below). Tall phones: three tiers.
  function layout(portrait) {
    if (portrait) return { W: 600, H: 1000, shelves: [340, 600, 860], spots: [[160, 340], [440, 340], [160, 600], [440, 600], [300, 860]], sw: 270, sh: 225 };
    return { W: 1000, H: 640, shelves: [290, 525], spots: [[340, 290], [660, 290], [200, 525], [500, 525], [800, 525]], sw: 290, sh: 225 };
  }

  const ERA_C = {
    1: { line: '#24170f', text: '#24170f' },
    2: { line: '#111', text: '#111' },
    3: { line: '#9ff0ff', text: '#fff' },
  };
  // Materials per art style. Woodblock: flat print colours with a fine key line. Ink: white, greys and
  // screentone with a heavy line. Light: dark glassy fills with glowing edges.
  function mats(era, se) {
    if (era === 2) return {
      lw: 2, line: '#111', glow: '',
      sky: ['#ffffff', '#f2f2f2'], cloud: '#fff', fuji: '#fff', fujiTone: 'url(#tone-l)', snowcap: '#fff', roof: '#4a4a4a', roofLine: '#fff',
      pine: ['#9a9a9a', '#c8c8c8'], pineTone: 'url(#tone-m)', trunk: '#fff', mapleCol: { spring: '#e6e6e6', summer: '#bdbdbd', autumn: '#8a8a8a', winter: null },
      bamboo: '#f6f6f6', bambooD: '#c8c8c8', tie: '#111', post: '#e0e0e0', stone: '#e4e4e4', stoneD: '#a8a8a8', stoneTone: 'url(#tone-s)',
      gravel: '#fafafa', rake: '#d0d0d0', moss: '#cfcfcf', mossTone: 'url(#tone-m)', path: '#e9e9e9', water: '#fff', plank: '#fff', plankD: '#c4c4c4', plankLine: '#9a9a9a',
      flower: { spring: '#fff', summer: '#d8d8d8', winter: '#fff' }, fruit: '#bdbdbd', leafFall: '#bdbdbd', lanternLight: '#fff',
    };
    if (era === 3) return {
      lw: 1.4, line: '#9ff0ff', glow: ' filter="url(#glow)"',
      sky: ['#0c0626', '#3a1f6a'], cloud: 'rgba(180,160,255,.18)', fuji: '#1c1446', fujiTone: null, snowcap: '#e8f4ff', roof: '#1a1238', roofLine: '#b28bff',
      pine: ['#174a48', '#2a6a5e'], pineTone: null, trunk: '#3a2a3a', mapleCol: { spring: '#7fffc0', summer: '#3fd890', autumn: '#ff7a4a', winter: null },
      bamboo: '#1c2c48', bambooD: '#121c34', tie: '#ff8fb8', post: '#1a1238', stone: '#2a2252', stoneD: '#18123a', stoneTone: null,
      gravel: '#120a28', rake: '#3a2a70', moss: '#1d5a4c', mossTone: null, path: '#221a44', water: '#6fd8ff', plank: '#251a48', plankD: '#120a28', plankLine: '#6f5ad8',
      flower: { spring: '#ff8fc8', summer: '#7fb8ff', winter: '#ff5a7a' }, fruit: '#ffb070', leafFall: '#ff8a4a', lanternLight: '#ffd88a',
    };
    return {
      lw: 1.2, line: '#24170f', glow: '',
      sky: ['#22386a', SEASON_TINT[1][se]], cloud: '#f3ead6', fuji: '#5a6f9a', fujiTone: null, snowcap: '#f6f2ea', roof: '#4c5260', roofLine: '#2c303a',
      pine: ['#2f5a3a', '#4a7a4e'], pineTone: null, trunk: '#5a4030', mapleCol: { spring: '#9cc456', summer: '#4f8a34', autumn: '#d4462a', winter: null },
      bamboo: '#c4ad70', bambooD: '#8a7644', tie: '#2a1a10', post: '#6b4a32', stone: '#a29a8c', stoneD: '#746c60', stoneTone: null,
      gravel: '#ddcfae', rake: '#c2b08a', moss: '#6f8a3c', mossTone: null, path: '#b8ae9c', water: '#5f7fae', plank: '#8a5e3a', plankD: '#5a3a22', plankLine: '#6e4628',
      flower: { spring: '#f08aa8', summer: '#6f8fd8', winter: '#c8283a' }, fruit: '#e8782a', leafFall: '#d4462a', lanternLight: '#ffd27a',
    };
  }
  const SEASON_TINT = { 1: { spring: '#f3d9d2', summer: '#e6ecc8', autumn: '#f0d2a8', winter: '#dfe4ea' } };

  // cloud-like blob for foliage masses
  function blob(cx, cy, rx, ry, R, n) {
    n = n || 9;
    let d = '';
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, j = 0.86 + R() * 0.24;
      const x = cx + Math.cos(a) * rx * j, y = cy + Math.sin(a) * ry * j;
      d += i ? `Q${f(cx + Math.cos(a - Math.PI / n) * rx * 1.18)} ${f(cy + Math.sin(a - Math.PI / n) * ry * 1.18)} ${f(x)} ${f(y)}` : `M${f(x)} ${f(y)}`;
    }
    return d + 'Z';
  }

  function background(era, L, se) {
    const M = mats(era, se);
    const { W, H } = L;
    const R = rng(77 + era * 13 + SEASONS.indexOf(se));
    const X0 = -900, XW = W + 1800;
    const portrait = W < H;
    const fy = L.shelves[0] - (portrait ? 190 : 185); // top of the bamboo fence
    const gy = L.shelves[0] + 22; // where the gravel starts
    const sw = `stroke="${M.line}" stroke-width="${M.lw}"`;
    const winter = se === 'winter';
    let s = `<defs><linearGradient id="gsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${M.sky[0]}"/><stop offset="1" stop-color="${M.sky[1]}"/></linearGradient>
      <radialGradient id="glamp" r=".5"><stop offset="0" stop-color="${M.lanternLight}" stop-opacity=".85"/><stop offset="1" stop-color="${M.lanternLight}" stop-opacity="0"/></radialGradient></defs>`;
    // ---- sky ----
    s += `<rect x="${X0}" y="-900" width="${XW}" height="${H + 1800}" fill="${M.sky[0]}"/><rect x="${X0}" y="0" width="${XW}" height="${f(gy)}" fill="url(#gsky)"/>`;
    if (era === 3) {
      for (let i = 0; i < 70; i++) s += `<circle cx="${f(X0 + R() * XW)}" cy="${f(R() * fy)}" r="${f(0.6 + R() * 1.4)}" fill="#fff" opacity="${f(0.3 + R() * 0.6)}"/>`;
      s += `<circle cx="${f(W * 0.2)}" cy="${f(fy * 0.42)}" r="34" fill="#fff6d8" opacity=".9" filter="url(#glow)"/><circle cx="${f(W * 0.2)}" cy="${f(fy * 0.42)}" r="52" fill="none" stroke="#ff8fb8" stroke-width="1.5" opacity=".6"/>`;
    } else {
      // kasumi: long bands of mist (woodblock) or a few outlined clouds (ink)
      for (let i = 0; i < 4; i++) {
        const y = fy * (0.18 + i * 0.17), x = X0 + 200 + R() * (W + 400), w = 160 + R() * 240;
        s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${era === 1 ? 14 : 16}" rx="8" fill="${M.cloud}" ${era === 2 ? 'stroke="#111" stroke-width="1.6"' : 'opacity=".85"'}/>`;
      }
      if (era === 1) s += `<circle cx="${f(W * 0.18)}" cy="${f(fy * 0.4)}" r="26" fill="${winter ? '#f4efe2' : '#c23a28'}" opacity=".92"/>`;
    }
    // ---- Fuji, far away: on clear days it can be seen from Saitama ----
    const fx = W * (portrait ? 0.7 : 0.74), fw = portrait ? 170 : 240, fpk = fy - (portrait ? 62 : 80);
    s += `<path d="M${f(fx - fw)} ${f(fy + 10)}L${f(fx - 22)} ${f(fpk)}Q${f(fx)} ${f(fpk - 5)} ${f(fx + 22)} ${f(fpk)}L${f(fx + fw)} ${f(fy + 10)}Z" fill="${M.fuji}" stroke="${era === 3 ? '#7f6cff' : M.line}" stroke-width="${M.lw * 0.8}" opacity="${era === 1 ? 0.75 : 1}"${M.glow}/>`;
    if (M.fujiTone) s += `<path d="M${f(fx - fw)} ${f(fy + 10)}L${f(fx - 22)} ${f(fpk)}L${f(fx)} ${f(fy + 10)}Z" fill="${M.fujiTone}" opacity=".7"/>`;
    s += `<path d="M${f(fx - 22)} ${f(fpk)}Q${f(fx)} ${f(fpk - 5)} ${f(fx + 22)} ${f(fpk)}L${f(fx + (winter ? 70 : 44))} ${f(fpk + (winter ? 44 : 26))}L${f(fx + 22)} ${f(fpk + (winter ? 36 : 20))}L${f(fx)} ${f(fpk + (winter ? 48 : 30))}L${f(fx - 20)} ${f(fpk + (winter ? 34 : 18))}L${f(fx - (winter ? 70 : 44))} ${f(fpk + (winter ? 44 : 26))}Z" fill="${M.snowcap}" ${era === 2 ? 'stroke="#111" stroke-width="1.4"' : ''}${M.glow}/>`;
    // ---- a neighbouring nursery's tiled roof, Ōmiya bonsai village ----
    const rx0 = W * (portrait ? 0.3 : 0.36), rw = portrait ? 170 : 260, ry = fy - 34;
    s += `<path d="M${f(rx0 - 20)} ${f(fy + 4)}L${f(rx0)} ${f(ry)}H${f(rx0 + rw)}L${f(rx0 + rw + 20)} ${f(fy + 4)}Z" fill="${M.roof}" ${sw}${M.glow}/>`;
    let tiles = '';
    for (let x = rx0 + 8; x < rx0 + rw; x += 12) tiles += `M${f(x)} ${f(ry + 2)}L${f(x + (x - rx0 - rw / 2) * 0.12)} ${f(fy + 2)}`;
    s += `<path d="${tiles}" stroke="${M.roofLine}" stroke-width="${era === 2 ? 1 : 1.4}" opacity=".7"/>`;
    s += `<path d="M${f(rx0 - 6)} ${f(ry)}H${f(rx0 + rw + 6)}" stroke="${era === 3 ? '#b28bff' : M.line}" stroke-width="${era === 2 ? 4 : 5}" stroke-linecap="round"${M.glow}/>`;
    if (winter) s += `<path d="M${f(rx0 + 2)} ${f(ry - 2)}H${f(rx0 + rw - 2)}" stroke="${M.snowcap}" stroke-width="5" stroke-linecap="round"/>`;
    // ---- a big garden pine behind the fence (with snow ropes, yukitsuri, in winter) ----
    const px = portrait ? 70 : 110;
    s += `<path d="M${px - 16} ${f(gy)}C${px - 10} ${f(fy - 10)} ${px + 30} ${f(fy - 60)} ${px + 6} ${f(fy - 130)}L${px + 18} ${f(fy - 130)}C${px + 46} ${f(fy - 60)} ${px + 10} ${f(fy - 10)} ${px + 16} ${f(gy)}Z" fill="${M.trunk}" ${sw}${M.glow}/>`;
    const pads = [[px - 40, fy - 70, 80, 26], [px + 60, fy - 40, 70, 22], [px + 10, fy - 128, 64, 24], [px - 70, fy - 20, 60, 20], [px + 110, fy - 96, 56, 20]];
    pads.forEach(([cx, cy, w, h]) => {
      s += `<path d="${blob(cx, cy, w, h, R, 11)}" fill="${M.pine[0]}" ${sw}${M.glow}/>`;
      s += `<path d="${blob(cx - w * 0.1, cy - h * 0.25, w * 0.75, h * 0.55, R, 9)}" fill="${M.pine[1]}"/>`;
      if (M.pineTone) s += `<path d="${blob(cx, cy + h * 0.2, w * 0.8, h * 0.5, R, 9)}" fill="${M.pineTone}" opacity=".8"/>`;
      if (winter) s += `<path d="M${f(cx - w * 0.85)} ${f(cy - h * 0.3)}Q${f(cx)} ${f(cy - h * 1.15)} ${f(cx + w * 0.85)} ${f(cy - h * 0.3)}Q${f(cx)} ${f(cy - h * 0.6)} ${f(cx - w * 0.85)} ${f(cy - h * 0.3)}Z" fill="${M.snowcap}" ${era === 2 ? 'stroke="#111" stroke-width="1.2"' : ''}/>`;
    });
    if (winter) {
      // yukitsuri: a tall pole with ropes fanned out to hold the branches against heavy snow
      const top = [px + 12, fy - 230];
      s += `<path d="M${top[0]} ${top[1]}V${f(fy - 120)}" stroke="${era === 3 ? '#ffd88a' : M.line}" stroke-width="3"${M.glow}/>`;
      let ropes = '';
      [[-110, -10], [-80, -60], [-40, -90], [40, -30], [90, -60], [140, -90], [170, -50]].forEach(([dx, dy]) => { ropes += `M${top[0]} ${top[1]}L${f(px + dx)} ${f(fy + dy)}`; });
      s += `<path d="${ropes}" stroke="${era === 3 ? '#ffd88a' : era === 2 ? '#111' : '#c9b48a'}" stroke-width="1.1" opacity=".9"/>`;
    }
    // ---- a garden maple on the other side: green, red, or bare ----
    const mx = portrait ? W - 60 : W - 100;
    s += `<path d="M${mx - 10} ${f(gy)}C${mx - 6} ${f(fy - 20)} ${mx - 24} ${f(fy - 80)} ${mx - 40} ${f(fy - 120)}M${mx} ${f(fy - 30)}C${mx + 20} ${f(fy - 70)} ${mx + 50} ${f(fy - 90)} ${mx + 70} ${f(fy - 130)}M${mx - 2} ${f(fy - 60)}C${mx} ${f(fy - 100)} ${mx + 4} ${f(fy - 130)} ${mx + 2} ${f(fy - 160)}" stroke="${M.line === '#9ff0ff' ? '#b28bff' : M.line}" stroke-width="${era === 2 ? 4 : 6}" fill="none" stroke-linecap="round"${M.glow}/>`;
    s += `<path d="M${mx - 9} ${f(gy)}C${mx - 5} ${f(fy - 20)} ${mx - 23} ${f(fy - 80)} ${mx - 39} ${f(fy - 120)}" stroke="${M.trunk}" stroke-width="${era === 2 ? 2 : 4}" fill="none"/>`;
    const mcol = M.mapleCol[se];
    if (mcol) {
      [[mx - 50, fy - 120, 60, 34], [mx + 60, fy - 125, 58, 30], [mx + 4, fy - 160, 66, 34], [mx + 20, fy - 80, 70, 30], [mx - 40, fy - 60, 50, 24]].forEach(([cx, cy, w, h]) => {
        s += `<path d="${blob(cx, cy, w, h, R, 12)}" fill="${mcol}" ${sw} ${era === 1 ? 'opacity=".95"' : ''}${M.glow}/>`;
        if (era === 1) s += `<path d="${blob(cx + w * 0.15, cy + h * 0.25, w * 0.6, h * 0.45, R, 9)}" fill="#000" opacity=".12"/>`;
        if (era === 2) s += `<path d="${blob(cx + w * 0.1, cy + h * 0.25, w * 0.7, h * 0.45, R, 9)}" fill="url(#tone-s)" opacity=".7"/>`;
      });
    } else {
      // bare winter twigs
      let tw = '';
      for (let i = 0; i < 26; i++) { const x = mx - 80 + R() * 170, y = fy - 60 - R() * 110; tw += `M${f(x)} ${f(y)}l${f((R() - 0.5) * 30)} ${f(-8 - R() * 18)}`; }
      s += `<path d="${tw}" stroke="${M.line === '#9ff0ff' ? '#b28bff' : M.line}" stroke-width="1.3" fill="none"/>`;
    }
    // autumn: a persimmon branch hangs over the fence, heavy with fruit
    if (se === 'autumn' || (se === 'winter' && era !== 2)) {
      const kx = W * (portrait ? 0.55 : 0.6);
      s += `<path d="M${f(kx - 120)} ${f(fy - 50)}Q${f(kx - 20)} ${f(fy - 70)} ${f(kx + 60)} ${f(fy - 18)}M${f(kx - 40)} ${f(fy - 58)}Q${f(kx - 10)} ${f(fy - 36)} ${f(kx - 4)} ${f(fy - 10)}" stroke="${M.line === '#9ff0ff' ? '#b28bff' : M.trunk}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      [[kx - 60, fy - 52], [kx - 4, fy - 6], [kx + 30, fy - 30], [kx + 58, fy - 12], [kx - 90, fy - 44]].forEach(([x, y]) => {
        s += `<circle cx="${f(x)}" cy="${f(y + 8)}" r="9" fill="${M.fruit}" ${sw}${M.glow}/><path d="M${f(x - 5)} ${f(y)}h10" stroke="${era === 2 ? '#111' : '#3a5a2a'}" stroke-width="2.5"/>`;
        if (winter) s += `<path d="M${f(x - 7)} ${f(y + 1)}q7 -6 14 0" fill="${M.snowcap}"/>`;
      });
    }
    // ---- bamboo fence (kenninji-gaki) ----
    s += `<rect x="${X0}" y="${f(fy)}" width="${XW}" height="${f(gy - fy)}" fill="${M.bamboo}" ${sw}${M.glow}/>`;
    let slats = '', nodes = '';
    for (let x = X0 + 6; x < X0 + XW; x += 15) {
      slats += `M${x} ${f(fy)}V${f(gy)}`;
      const n = (Math.abs(x) * 7) % 23;
      nodes += `M${x - 6} ${f(fy + 30 + n)}h12M${x - 6} ${f(fy + 90 + n)}h12`;
    }
    s += `<path d="${slats}" stroke="${M.bambooD}" stroke-width="${era === 2 ? 1.2 : 1.6}"/><path d="${nodes}" stroke="${M.bambooD}" stroke-width="1" opacity=".8"/>`;
    // horizontal split-bamboo ties with knotted black rope
    [fy + 26, fy + (gy - fy) * 0.62].forEach((y) => {
      s += `<rect x="${X0}" y="${f(y)}" width="${XW}" height="9" rx="4" fill="${era === 2 ? '#fff' : M.bambooD}" ${sw}/>`;
      let knots = '';
      for (let x = X0 + 30; x < X0 + XW; x += 60) knots += `M${x - 4} ${f(y - 2)}l8 13M${x + 4} ${f(y - 2)}l-8 13`;
      s += `<path d="${knots}" stroke="${M.tie}" stroke-width="${era === 3 ? 1.4 : 2}"${M.glow}/>`;
    });
    s += `<rect x="${X0}" y="${f(fy - 9)}" width="${XW}" height="11" rx="5" fill="${era === 2 ? '#fff' : M.post}" ${sw}${M.glow}/>`;
    if (winter) s += `<path d="M${X0} ${f(fy - 10)}H${X0 + XW}" stroke="${M.snowcap}" stroke-width="7" stroke-linecap="round"/>`;
    // ---- gravel garden ----
    s += `<rect x="${X0}" y="${f(gy)}" width="${XW}" height="${f(H - gy + 900)}" fill="${M.gravel}" ${era === 2 ? 'stroke="#111" stroke-width="2"' : ''}/>`;
    let rake = '';
    for (let y = gy + 14; y < H + 600; y += 14) rake += `M${X0} ${y}H0Q${W * 0.25} ${y - 3} ${W * 0.5} ${y}T${W} ${y}H${X0 + XW}`;
    s += `<path d="${rake}" stroke="${M.rake}" stroke-width="1.3" fill="none"${era === 3 ? ' opacity=".7"' : ''}/>`;
    // moss islands
    const mossAt = portrait ? [[60, gy + 70, 80, 20], [540, gy + 70, 80, 20], [300, gy + 300, 110, 22]] : [[40, gy + 50, 110, 22], [W - 40, gy + 50, 110, 22], [500, gy + 120, 80, 16]];
    mossAt.forEach(([x, y, w, h]) => {
      s += `<path d="${blob(x, y, w, h, R, 12)}" fill="${M.moss}" ${era === 2 ? 'stroke="#111" stroke-width="1.6"' : era === 3 ? 'stroke="#5fffc0" stroke-width="1" filter="url(#glow)"' : `stroke="${M.line}" stroke-width=".8"`}/>`;
      if (M.mossTone) s += `<path d="${blob(x, y + 4, w * 0.8, h * 0.6, R, 10)}" fill="${M.mossTone}" opacity=".8"/>`;
      if (winter) s += `<path d="${blob(x, y - 4, w * 0.85, h * 0.6, R, 10)}" fill="${M.snowcap}" opacity=".9"/>`;
    });
    // stepping stones (tobi-ishi) running back between the shelves
    const sx = W / 2;
    for (let i = 0; i < 5; i++) {
      const y = gy + 150 - i * 30, x = sx + (i % 2 ? 22 : -20), w = 34 - i * 4, h = 11 - i * 1.4;
      s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w)}" ry="${f(h)}" fill="${M.path}" ${sw}${M.glow}/>`;
      if (era === 1) s += `<ellipse cx="${f(x - 4)}" cy="${f(y - 3)}" rx="${f(w * 0.6)}" ry="${f(h * 0.4)}" fill="#fff" opacity=".18"/>`;
      if (winter) s += `<ellipse cx="${f(x)}" cy="${f(y - 2)}" rx="${f(w * 0.85)}" ry="${f(h * 0.7)}" fill="${M.snowcap}" opacity=".92"/>`;
    }
    // ---- stone lantern (kasuga-dōrō) ----
    const lx = portrait ? 34 : 40, ly = gy + (portrait ? 70 : 62);
    const lamp = era === 3 || (era === 1 && winter);
    if (lamp) s += `<circle cx="${lx}" cy="${ly - 78}" r="50" fill="url(#glamp)"${era === 3 ? '' : ' opacity=".6"'}><animate attributeName="opacity" values=".75;1;.8;.95;.75" dur="4s" repeatCount="indefinite"/></circle>`;
    s += `<g ${sw} stroke-linejoin="round"${M.glow} transform="translate(${lx} ${ly}) scale(.8) translate(${-lx} ${-ly})">
      <path d="M${lx - 34} ${ly}h68l-6 -14h-56Z" fill="${M.stoneD}"/>
      <rect x="${lx - 9}" y="${ly - 72}" width="18" height="58" fill="${M.stone}"/>
      <path d="M${lx - 26} ${ly - 72}h52l-6 -12h-40Z" fill="${M.stoneD}"/>
      <rect x="${lx - 18}" y="${ly - 112}" width="36" height="28" fill="${M.stone}"/>
      <rect x="${lx - 8}" y="${ly - 106}" width="16" height="16" fill="${lamp ? M.lanternLight : era === 2 ? '#111' : '#3a3228'}"/>
      <path d="M${lx - 40} ${ly - 112}Q${lx} ${ly - 150} ${lx + 40} ${ly - 112}Z" fill="${M.stoneD}"/>
      <path d="M${lx - 6} ${ly - 138}q6 -14 12 0Z" fill="${M.stone}"/></g>`;
    if (M.stoneTone) s += `<rect x="${lx - 7}" y="${ly - 58}" width="7" height="46" fill="${M.stoneTone}"/>`;
    if (winter) s += `<g transform="translate(${lx} ${ly}) scale(.8) translate(${-lx} ${-ly})"><path d="M${lx - 40} ${ly - 113}Q${lx} ${ly - 152} ${lx + 40} ${ly - 113}Q${lx} ${ly - 130} ${lx - 40} ${ly - 113}Z" fill="${M.snowcap}" ${era === 2 ? 'stroke="#111" stroke-width="1.2"' : ''}/></g>`;
    // ---- stone water basin (tsukubai) with a bamboo spout, dripping ----
    const bx = portrait ? W - 50 : W - 62, by = gy + (portrait ? 64 : 58);
    s += `<g ${sw}${M.glow}><path d="M${bx - 30} ${by}C${bx - 34} ${by - 30} ${bx + 34} ${by - 30} ${bx + 30} ${by}Z" fill="${M.stone}"/>
      <ellipse cx="${bx}" cy="${by - 22}" rx="24" ry="6" fill="${M.water}"/>
      <path d="M${bx + 58} ${by - 70}L${bx + 6} ${by - 46}" stroke="${era === 2 ? '#111' : M.bambooD}" stroke-width="7" stroke-linecap="round"/>
      <path d="M${bx + 58} ${by - 70}L${bx + 6} ${by - 46}" stroke="${M.bamboo}" stroke-width="4" stroke-linecap="round"/>
      <path d="M${bx + 58} ${by - 72}V${by}" stroke-width="5" stroke="${M.post}"/></g>`;
    s += `<circle cx="${bx + 4}" cy="${by - 44}" r="2.4" fill="${era === 2 ? '#111' : M.water}"><animate attributeName="cy" values="${by - 44};${by - 24}" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;1;0" dur="1.6s" repeatCount="indefinite"/></circle>`;
    s += `<ellipse cx="${bx}" cy="${by - 22}" rx="6" ry="1.6" fill="none" stroke="${era === 2 ? '#111' : '#fff'}" stroke-width=".8"><animate attributeName="rx" values="2;20" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0" dur="1.6s" repeatCount="indefinite"/></ellipse>`;
    if (winter) s += `<path d="M${bx - 30} ${by - 18}Q${bx} ${by - 36} ${bx + 30} ${by - 18}" stroke="${M.snowcap}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    // ---- seasonal planting at the edges of the gravel ----
    const flower = M.flower[se];
    const bushes = portrait ? [[110, gy + 40], [W - 120, gy + 40]] : [[120, gy + 34], [W - 150, gy + 34]];
    if (se !== 'autumn') bushes.forEach(([x, y], k) => {
      s += `<path d="${blob(x, y, 40, 20, R, 12)}" fill="${era === 2 ? '#e0e0e0' : era === 3 ? '#1a3a3a' : '#3f6a3a'}" ${sw}${M.glow}/>`;
      if (era === 2) s += `<path d="${blob(x, y + 6, 36, 16, R, 10)}" fill="url(#tone-m)" opacity=".7"/>`;
      if (winter) s += `<path d="${blob(x, y - 10, 36, 12, R, 10)}" fill="${M.snowcap}" opacity=".95"/>`;
      // spring azalea, summer hydrangea, winter camellia
      const nF = se === 'summer' ? 5 : 9;
      for (let i = 0; i < nF; i++) {
        const fx2 = x + (R() - 0.5) * 70, fy2 = y + (R() - 0.6) * 30;
        if (se === 'summer') s += `<g>${[0, 1, 2, 3, 4, 5].map((j) => `<circle cx="${f(fx2 + Math.cos(j) * 6)}" cy="${f(fy2 + Math.sin(j) * 5)}" r="4" fill="${k ? flower : (era === 1 ? '#a88ad8' : flower)}" ${era === 2 ? 'stroke="#111" stroke-width=".8"' : ''}/>`).join('')}</g>`;
        else s += `<g transform="translate(${f(fx2)} ${f(fy2)})"${M.glow}>${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-3.4" rx="2.6" ry="3.6" transform="rotate(${a})" fill="${flower}" ${era === 2 ? 'stroke="#111" stroke-width=".7"' : ''}/>`).join('')}<circle r="1.4" fill="${era === 2 ? '#111' : '#f4d24a'}"/></g>`;
      }
    });
    if (se === 'autumn') for (let i = 0; i < 30; i++) {
      const x = X0 + 900 + R() * W, y = gy + 10 + R() * (H - gy);
      s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="6" ry="3.4" transform="rotate(${f(R() * 180)} ${f(x)} ${f(y)})" fill="${R() < 0.3 ? M.fruit : M.leafFall}" opacity=".9" ${era === 2 ? 'stroke="#111" stroke-width=".7"' : ''}/>`;
    }
    if (winter) s += `<rect x="${X0}" y="${f(gy)}" width="${XW}" height="${f(H - gy + 900)}" fill="${M.snowcap}" opacity="${era === 3 ? 0.08 : era === 2 ? 0.5 : 0.45}"/>`;
    // ink style: a manga panel border and a little sound effect for the water basin
    if (era === 2) s += `<text x="${bx - 70}" y="${by - 60}" font-family="Bangers, Impact, sans-serif" font-size="18" fill="#111" transform="rotate(-8 ${bx - 70} ${by - 60})">pita…</text>`;
    return s;
  }

  function shelf(era, L, y, x0, x1, se, front) {
    const M = mats(era, se);
    const glow = M.glow;
    const sw = `stroke="${M.line}" stroke-width="${era === 2 ? 2 : 1}"`;
    let s = '';
    // legs with a cross rail (behind), then the plank with a front edge and grain
    const legs = [x0 + 24, x1 - 24];
    const legH = front ? L.H - y + 600 : 64;
    legs.forEach((x) => {
      s += `<rect x="${f(x - 8)}" y="${y}" width="16" height="${f(legH)}" fill="${M.plankD}" ${sw}${glow}/>`;
      if (!front) s += `<ellipse cx="${f(x)}" cy="${y + legH}" rx="16" ry="4" fill="#000" opacity="${era === 3 ? 0.4 : 0.15}"/>`; // where the leg meets the gravel
    });
    s += `<rect x="${f(x0 + 16)}" y="${y + 40}" width="${f(x1 - x0 - 32)}" height="9" fill="${M.plankD}" ${sw}/>`;
    s += `<rect x="${f(x0)}" y="${y}" width="${f(x1 - x0)}" height="13" fill="${M.plank}" stroke="${M.line}" stroke-width="${era === 2 ? 2.5 : 1.2}"${glow}/>`;
    let grain = '';
    for (let i = 0; i < 6; i++) { const gx = x0 + 30 + i * ((x1 - x0 - 60) / 5); grain += `M${f(gx)} ${y + 4}q30 -2 60 0`; }
    s += `<path d="${grain}" stroke="${M.plankLine}" stroke-width="1" fill="none" opacity=".7"/>`;
    s += `<rect x="${f(x0)}" y="${y + 13}" width="${f(x1 - x0)}" height="9" fill="${M.plankD}" ${sw}/>`;
    if (era === 3) s += `<path d="M${f(x0)} ${y + 0.5}H${f(x1)}" stroke="#9ff0ff" stroke-width="2" filter="url(#glow)"/>`;
    if (se === 'winter') s += `<path d="M${f(x0 + 4)} ${y - 1}H${f(x1 - 4)}" stroke="${M.snowcap}" stroke-width="6" stroke-linecap="round"/>`;
    return s;
  }

  // a small status badge above a tree: water drop (dry), scissors (shoots), droop note (neglected)
  function badge(era, x, y, kind) {
    const bg = era === 2 ? '#fff' : era === 3 ? 'rgba(20,10,40,.85)' : '#f4ead2';
    const fg = era === 2 ? '#111' : era === 3 ? '#9ff0ff' : kind === 'sad' ? '#c23a28' : '#24418a';
    const icon = kind === 'dry' ? `<path d="M0 -8C4 -2 6 1 6 4A6 6 0 0 1 -6 4C-6 1 -4 -2 0 -8Z" fill="${fg}"/>`
      : kind === 'cut' ? `<g stroke="${fg}" stroke-width="2" fill="none"><circle cx="-4" cy="5" r="3"/><circle cx="4" cy="5" r="3"/><path d="M-2 3L5 -8M2 3L-5 -8"/></g>`
        : `<path d="M0 -8V3M0 7V8" stroke="${fg}" stroke-width="3" stroke-linecap="round"/>`;
    return `<g transform="translate(${f(x)} ${f(y)})"><circle r="15" fill="${bg}" stroke="${fg}" stroke-width="2"${era === 3 ? ' filter="url(#glow)"' : ''}/>${icon}</g>`;
  }

  const renderOpts = (t, era, rs) => ({ species: t.species, seed: t.seed, g: t.growth, style: t.choices.style || 'none', sweep: t.choices.sweep, sun: t.choices.sun || 'morning', season: rs || renderSeason(), era, ramif: (t.ramif || 0) + Math.floor(t.fullness || 0), wilt: wilt(t) });
  // a small picture of one tree in its pot (Sensei's bench list)
  function thumb(t, era) {
    const r = BD.tree.render(renderOpts(t, era));
    const p = BD.tree.pot(t.potDesign, era);
    const ps = 0.5 + 0.5 * clamp(t.growth / 0.43, 0, 1);
    const top = Math.min(-60, r.top - 10);
    return `<svg viewBox="-170 ${f(top)} 340 ${f(p.h * ps - top + 10)}" aria-hidden="true"><g transform="translate(0 ${f(-p.h * ps)})">${p.defs}<g transform="scale(${ps})">${p.soil}</g>${r.svg}<g transform="scale(${ps})">${p.body}</g></g></svg>`;
  }
  // the next tree on the shelves that wants attention (dry, shoots, or tired), after `from`
  function nextNeedy(from) {
    const g = get();
    const i0 = Math.max(0, g.trees.indexOf(from));
    for (let k = 1; k <= g.trees.length; k++) {
      const t = g.trees[(i0 + k) % g.trees.length];
      if (t === from) continue;
      if (isDry(t) || neglected(t) || ((t.shoots || 0) >= 2 && season() !== 'winter' && t.growth >= 0.25) || !t.choices.sun) return t;
    }
    return null;
  }

  // The whole garden as SVG. Trees and empty spots carry data attributes for game.js to make tappable.
  function draw(era, portrait) {
    const g = get();
    const L = layout(portrait);
    const se = season(), rs = renderSeason();
    let s = background(era, L, se);
    // shelves
    L.shelves.forEach((y) => {
      const xs = L.spots.filter((p) => p[1] === y).map((p) => p[0]);
      s += shelf(era, L, y, Math.min(...xs) - L.sw / 2 - 6, Math.max(...xs) + L.sw / 2 + 6, se, y === L.shelves[L.shelves.length - 1]);
    });
    // trees, back shelf first so the front ones overlap
    const order = L.spots.map((p, i) => i).sort((a, b) => L.spots[a][1] - L.spots[b][1]);
    order.forEach((i) => {
      const [x, y] = L.spots[i];
      const t = g.trees[i];
      if (!t) {
        const C = ERA_C[era];
        s += `<g class="gspot" data-spot="${i}" role="button" tabindex="0" aria-label="Plant a seedling">
          <rect x="${x - 80}" y="${y - 100}" width="160" height="100" fill="transparent"/>
          <path d="M${x - 46} ${y - 30}H${x + 46}L${x + 38} ${y}H${x - 38}Z" fill="none" stroke="${C.text}" stroke-width="2" stroke-dasharray="6 5" opacity=".75"/>
          <path d="M${x} ${y - 62}V${y - 40}M${x - 11} ${y - 51}H${x + 11}" stroke="${C.text}" stroke-width="3" stroke-linecap="round" opacity=".8"/>
          <text x="${x}" y="${y - 78}" text-anchor="middle" font-size="17" fill="${C.text}" class="gspot-label">Plant a seedling</text></g>`;
        return;
      }
      const o = renderOpts(t, era, rs);
      const r = BD.tree.render(o);
      const p = BD.tree.pot(t.potDesign, era);
      const ps = 0.5 + 0.5 * clamp(t.growth / 0.43, 0, 1); // small pot for a seedling, like the windowsill
      const pH = p.h * ps;
      const halfW = Math.max(40, ...r.pads.map((q) => Math.abs(q.cx) + q.w / 2), (p.w * ps) / 2);
      const sc = Math.min(0.72, L.sh / (pH - r.top), (L.sw / 2) / halfW);
      const wet = clamp(t.moisture / 0.9, 0, 1) * 0.85;
      const soil = p.soil.replace(/class="soil-wet"([^>]*?)opacity="0"/g, `class="soil-wet"$1opacity="${f(wet * 100) / 100}"`);
      s += `<g class="gtree" data-id="${t.id}" role="button" tabindex="0" aria-label="${BD.tree.SPECIES[t.species].name}${isDry(t) ? ', dry soil' : ''}${t.shoots >= 2 ? ', long shoots' : ''}">
        <g transform="translate(${x} ${f(y - pH * sc)}) scale(${f(sc * 1000) / 1000})">
          ${p.defs}<g transform="scale(${f(ps * 1000) / 1000})">${soil}</g>${r.svg}${t.growth > 0.2 ? BD.tree.moss(era, p.w * ps, 1, t.seed) : ''}<g transform="scale(${f(ps * 1000) / 1000})">${p.body}</g>
        </g>
        <rect x="${x - L.sw / 2}" y="${y - L.sh}" width="${L.sw}" height="${L.sh}" fill="transparent"/>`;
      const bx = x + Math.min(L.sw / 2 - 16, (p.w * ps * sc) / 2 + 24);
      let by = y - 22;
      if (neglected(t)) { s += badge(era, bx, by, 'sad'); by -= 36; }
      if (isDry(t)) { s += badge(era, bx, by, 'dry'); by -= 36; }
      if (t.shoots >= 2 && se !== 'winter') s += badge(era, bx, by, 'cut');
      s += '</g>';
    });
    return { svg: s, W: L.W, H: L.H };
  }

  BD.garden = {
    KEY, SPOTS, SEASON_DAYS, SEASON_NAME, SEASON_JP, DAMP, REWARDS,
    load, save, get, isUnlocked, markUnlocked, adopt, plant, nextDay, note, pickLine, draw, thumb, nextNeedy, giveToSensei, bringBack, renderOpts,
    season, renderSeason, year, dayLabel, isDry, wilt, neglected,
  };
})();
