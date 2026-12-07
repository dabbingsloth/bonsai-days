/* Bonsai Days — custom pots: the player designs their own bonsai pot on repotting day.
   A design is plain data (saved with the game):
     { shape, glaze, feet, rim, stamps: [{ m, u, v, s, c }], strokes: [{ c, w, p: [[u, v], ...] }] }
   u runs across the pot face (-0.5 left … 0.5 right) and v down it (0 under the rim … 1 at the base),
   so decoration stays in place whatever the pot's size. Rendered in each era's art style. */
(function () {
  const BD = window.BD;
  const { rng, clamp, f, mix, hex2rgb, esc } = BD.util;

  // ---------- catalogue ----------
  const SHAPES = {
    rect: { name: 'Rectangle', jp: '長方', w: 280, h: 54, desc: 'Strong and formal.' },
    oval: { name: 'Oval', jp: '楕円', w: 272, h: 48, desc: 'Soft, open curves.' },
    round: { name: 'Round drum', jp: '太鼓', w: 216, h: 62, desc: 'Full and calm.' },
    hex: { name: 'Hexagon', jp: '六角', w: 236, h: 56, desc: 'Faceted and crisp.' },
    slab: { name: 'Shallow slab', jp: '水盤', w: 300, h: 32, desc: 'A low stage, like a landscape.' },
    tall: { name: 'Tall cascade', jp: '懸崖', w: 156, h: 98, desc: 'For trees that tumble over the edge.' },
  };
  // c = body, d = shadow, l = light, t = rim / edge colour; fx = surface effects
  // phrase = the name as it reads inside a sentence (glaze names keep their capitals)
  const GLAZES = {
    brown: { name: 'Brown clay', phrase: 'Brown clay', jp: '朱泥', unglazed: true, c: '#7c4430', d: '#5a2e20', l: '#9c6248', t: '#8a5038', fx: ['speckle'] },
    red: { name: 'Red clay', phrase: 'Red clay', jp: '紅泥', unglazed: true, c: '#a8553a', d: '#7a3624', l: '#c97a5a', t: '#b86448', fx: ['speckle'] },
    grey: { name: 'Grey stoneware', phrase: 'Grey stoneware', jp: '烏泥', unglazed: true, c: '#77716a', d: '#55504a', l: '#9a948a', t: '#857f76', fx: ['speckle'] },
    cobalt: { name: 'Cobalt blue', phrase: 'Cobalt blue', jp: '瑠璃釉', c: '#2f5597', d: '#1d3870', l: '#6f97d6', t: '#3d66aa', fx: ['gloss'] },
    celadon: { name: 'Celadon', phrase: 'Celadon', jp: '青磁', c: '#9fbfa6', d: '#6f9478', l: '#d6eadb', t: '#aecdb4', fx: ['gloss', 'crackle'] },
    tenmoku: { name: 'Tenmoku', phrase: 'Tenmoku', jp: '天目', c: '#2e1c14', d: '#160c08', l: '#6a4028', t: '#a8642a', fx: ['gloss', 'hare'] },
    shino: { name: 'Shino white', phrase: 'Shino white', jp: '志野', c: '#e8dcc6', d: '#c4b498', l: '#faf4e8', t: '#e0c8a8', fx: ['blush', 'pinholes'] },
    ash: { name: 'Ash drip', phrase: 'Ash drip', jp: '灰釉', c: '#6a5a3e', d: '#4a3e2a', l: '#8a7a5a', t: '#7f9a5a', fx: ['drip'], drip: '#7f9a5a' },
    // Namako ("sea cucumber"): a mottled blue-grey to blue-green glaze, pale where it runs thick
    namako: { name: 'Namako blue', phrase: 'Namako blue', jp: '海鼠釉', c: '#4c6c80', d: '#2c4454', l: '#8fb2be', t: '#3f5a6a', fx: ['mottle', 'drip', 'gloss'], drip: '#a9c8cf', mottle: ['#6f9aa0', '#3a5868', '#9cbcc4'] },
    // garden rewards: hidden in the studio until unlocked
    oribe: { name: 'Oribe green', phrase: 'Oribe green', jp: '織部', locked: true, c: '#3f6e4a', d: '#24432c', l: '#86a77c', t: '#5a7a4a', fx: ['gloss', 'drip'], drip: '#79a060' },
    kaki: { name: 'Persimmon', phrase: 'Persimmon', jp: '柿釉', locked: true, c: '#a4522a', d: '#6e2e16', l: '#d4844c', t: '#8a4020', fx: ['gloss', 'hare'] },
  };
  const FEET = { cloud: { name: 'Cloud feet', jp: '雲足' }, bracket: { name: 'Bracket feet', jp: '切足' }, none: { name: 'Flat base', jp: '平底' } };
  const RIMS = { straight: { name: 'Straight rim', jp: '直縁' }, lipped: { name: 'Outward lip', jp: '外縁' }, rolled: { name: 'Rolled rim', jp: '玉縁' } };
  const INKS = { cobalt: '#24418a', iron: '#a83a24', slip: '#f2ead8', gold: '#c9a24a', black: '#1a1410', green: '#4f7a52' };
  const INK_NAMES = { cobalt: 'Cobalt', iron: 'Iron red', slip: 'White slip', gold: 'Gold', black: 'Black', green: 'Copper green' };

  // Motifs on a nominal 20-unit grid, centred on 0,0.
  const MOTIFS = {
    blossom: { name: 'Blossom', svg: (c) => `${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-5.2" rx="3.6" ry="5.2" transform="rotate(${a})" fill="${c}"/>`).join('')}<circle r="2" fill="${c}" stroke="#fff" stroke-width=".6" stroke-opacity=".7"/>` },
    wave: { name: 'Waves', svg: (c) => `<g fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round">${[9, 6, 3].map((r) => `<path d="M${-r} 5A${r} ${r} 0 0 1 ${r} 5"/>`).join('')}${[-9, 9].map((x) => [5, 2].map((r) => `<path d="M${x - r} 9A${r} ${r} 0 0 1 ${x + r} 9"/>`).join('')).join('')}</g>` },
    crane: { name: 'Crane', svg: (c) => `<g fill="${c}"><path d="M0 0C-5 -9 -13 -12 -20 -9C-12 -6 -6 -2 0 0Z"/><path d="M1 0C5 -8 11 -12 18 -11C12 -7 6 -2 1 0Z" opacity=".85"/><path d="M-6 0C-1 2.4 6 2.4 11 -.6C6 -1.6 -1 -1.4 -6 0Z"/></g><path d="M10 -.6L18 -4M-6 .4L-13 3.6M-6 .6L-12 5" stroke="${c}" stroke-width="1.1" stroke-linecap="round"/>` },
    cloud: { name: 'Cloud', svg: (c) => `<path d="M-11 5H11M-11 5C-14 5 -14 -1 -10 -1C-10 -6 -3 -7 -1 -3C1 -8 9 -7 8 -1C12 -2 14 4 11 5M-4 1C-4 -2 0 -2 0 0C0 1.6 -2 1.6 -2 .4" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` },
    pine: { name: 'Pine', svg: (c) => `<g fill="${c}"><path d="M-1 10L1 10L1.4 -2L-.6 -2Z"/><path d="M-11 2Q0 -4 11 2Q0 0 -11 2Z"/><path d="M-8 -3Q1 -8 9 -3Q1 -5 -8 -3Z"/><path d="M-5 -7Q0 -11 5 -7Q0 -8.5 -5 -7Z"/></g>` },
    dragonfly: { name: 'Dragonfly', svg: (c) => `<path d="M0 -8V10" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/><g fill="${c}" opacity=".85"><ellipse cx="-6" cy="-4" rx="6.5" ry="2"/><ellipse cx="6" cy="-4" rx="6.5" ry="2"/><ellipse cx="-5.4" cy="0" rx="5.6" ry="1.8"/><ellipse cx="5.4" cy="0" rx="5.6" ry="1.8"/></g><circle cy="-9" r="1.8" fill="${c}"/>` },
    dots: { name: 'Dots', svg: (c) => `<g fill="${c}">${[[0, 0, 2.6], [-6, 3, 1.8], [6, 3, 1.8], [-3, -5, 1.5], [4, -5, 1.5], [0, 7, 1.2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>` },
    band: { name: 'Band', band: true },
    // garden rewards
    yukiwa: { name: 'Snow ring', locked: true, svg: (c) => `<path d="${[0, 60, 120, 180, 240, 300].map((a, i) => { const r = Math.PI / 180; const x0 = 9 * Math.cos(a * r), y0 = 9 * Math.sin(a * r), x1 = 9 * Math.cos((a + 60) * r), y1 = 9 * Math.sin((a + 60) * r); return `${i ? '' : `M${x0.toFixed(1)} ${y0.toFixed(1)}`}A4.6 4.6 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)}`; }).join('')}Z" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>` },
    momiji: { name: 'Maple leaf', locked: true, svg: (c) => `<path d="M0 9V2M0 2L-9 -1L-5 -3L-8 -8L-3 -6L0 -11L3 -6L8 -8L5 -3L9 -1Z" fill="${c}" stroke="${c}" stroke-width="1" stroke-linejoin="round"/>` },
  };

  // reward glazes and motifs earned in Your Garden (filled in by garden.js)
  const unlocked = new Set();
  const DEFAULT = { shape: 'rect', glaze: 'brown', feet: 'bracket', rim: 'lipped', stamps: [], strokes: [] };

  // Haruki-sensei's suggestions for each tree. These follow common bonsai guidelines (unglazed,
  // angular pots for strong evergreens; glazed, softer pots for deciduous trees), and are only advice.
  const RECO = {
    pine: {
      shape: ['rect', 'hex'], glaze: ['brown', 'red', 'grey'], feet: ['bracket'], rim: ['lipped', 'straight'],
      tips: {
        shape: 'A black pine is strong and formal. Give it straight sides and corners: a rectangle, or a hexagon.',
        glaze: 'Evergreens usually go in unglazed clay. Brown, red or grey earth lets the dark needles and rough bark speak.',
        form: 'Sturdy bracket feet and a firm lip. A heavy tree wants a pot that looks like it can hold it.',
        decorate: 'Most pine pots are plain. If you decorate, keep it small and quiet, like a single band or a little crane.',
      },
    },
    maple: {
      shape: ['oval', 'round'], glaze: ['cobalt', 'celadon', 'shino', 'namako'], feet: ['cloud'], rim: ['rolled'],
      tips: {
        shape: 'A maple is soft and graceful. Curves suit it: an oval, or a round drum.',
        glaze: 'Deciduous trees can wear a glaze. Blue or cream looks lovely with green leaves, and even better with red autumn ones.',
        form: 'Cloud feet and a rolled rim keep everything gentle, like the leaves.',
        decorate: 'Blossoms, waves or dragonflies suit a maple. It changes with the seasons, so the pot can be playful.',
      },
    },
    juniper: {
      shape: ['round', 'rect', 'tall'], glaze: ['red', 'brown', 'grey'], feet: ['cloud', 'bracket'], rim: ['straight', 'rolled'],
      tips: {
        shape: 'A juniper twists like a mountain tree. A round drum lets the trunk be the drama. A tall pot is for a cascade that tumbles over the edge.',
        glaze: 'Like the pine, a juniper is an evergreen, so earthy unglazed clay is the classic choice. Red clay warms up the red-brown bark.',
        form: 'Cloud or bracket feet both work. Keep the rim simple so the eye goes to the tree.',
        decorate: 'Clouds and pines echo the mountains junipers come from. Or leave it bare, like weathered stone.',
      },
    },
  };
  const suggestion = (sp) => { const r = RECO[sp]; return r ? { shape: r.shape[0], glaze: r.glaze[0], feet: r.feet[0], rim: r.rim[0] } : {}; };
  function normalise(d) {
    d = Object.assign({}, DEFAULT, d || {});
    if (!SHAPES[d.shape]) d.shape = DEFAULT.shape;
    if (!GLAZES[d.glaze]) d.glaze = DEFAULT.glaze;
    if (!FEET[d.feet]) d.feet = DEFAULT.feet;
    if (!RIMS[d.rim]) d.rim = DEFAULT.rim;
    d.stamps = Array.isArray(d.stamps) ? d.stamps.filter((s) => s && MOTIFS[s.m]).slice(0, 120) : [];
    d.strokes = Array.isArray(d.strokes) ? d.strokes.filter((s) => s && Array.isArray(s.p)).slice(0, 80) : [];
    return d;
  }
  function describe(d) {
    d = normalise(d);
    const g = GLAZES[d.glaze], sh = SHAPES[d.shape];
    const painted = d.stamps.length + d.strokes.length ? ', hand-decorated' : '';
    return `${g.name} ${sh.name.toLowerCase()}${painted}`;
  }
  // the pot as it reads inside a sentence: "hand-decorated Shino white oval pot"
  function phrase(d) {
    d = normalise(d);
    const g = GLAZES[d.glaze], sh = SHAPES[d.shape];
    return `${d.stamps.length + d.strokes.length ? 'hand-decorated ' : ''}${g.phrase} ${sh.name.toLowerCase()} pot`;
  }

  // manga era: everything becomes a flat grey from its lightness
  function grey(c) {
    const [r, g, b] = hex2rgb(c);
    const L = 0.3 * r + 0.59 * g + 0.11 * b;
    const v = Math.round(clamp(L * 1.05 + 20, 40, 250));
    return `rgb(${v},${v},${v})`;
  }

  // ---------- geometry ----------
  function geom(d) {
    const S = SHAPES[d.shape];
    const w = S.w, h = S.h;
    const feetH = d.feet === 'none' ? 0 : 8;
    const y0 = 10, y1 = h - feetH; // body runs from under the rim to the base
    let body, facets = '';
    if (d.shape === 'rect') body = `M${-w / 2 + 4} ${y0}L${w / 2 - 4} ${y0}L${w / 2 - 9} ${y1}L${-w / 2 + 9} ${y1}Z`;
    else if (d.shape === 'oval') body = `M${-w / 2 + 2} ${y0}C${-w / 2 + 6} ${y1 + 2} ${-w / 2 + 40} ${y1} 0 ${y1}C${w / 2 - 40} ${y1} ${w / 2 - 6} ${y1 + 2} ${w / 2 - 2} ${y0}Z`;
    else if (d.shape === 'round') body = `M${-w / 2 + 2} ${y0}C${-w / 2 - 10} ${f(y0 + (y1 - y0) * 0.45)} ${-w / 2 - 4} ${y1 - 2} ${-w / 2 + 14} ${y1}H${w / 2 - 14}C${w / 2 - 4} ${y1 - 2} ${w / 2 + 10} ${f(y0 + (y1 - y0) * 0.45)} ${w / 2 - 2} ${y0}Z`;
    else if (d.shape === 'hex') {
      body = `M${-w / 2 + 2} ${y0}L${w / 2 - 2} ${y0}L${w / 2 - 10} ${y1}L${-w / 2 + 10} ${y1}Z`;
      facets = `M${f(-w * 0.31)} ${y0}L${f(-w * 0.29)} ${y1}M${f(w * 0.31)} ${y0}L${f(w * 0.29)} ${y1}`;
    } else if (d.shape === 'slab') body = `M${-w / 2} ${y0}L${w / 2} ${y0}L${w / 2 - 3} ${y1}L${-w / 2 + 3} ${y1}Z`;
    else body = `M${-w / 2 + 3} ${y0}L${w / 2 - 3} ${y0}L${w / 2 - 9} ${y1}L${-w / 2 + 9} ${y1}Z`; // tall
    // underside height at x: the oval's base curves up towards its ends, so feet must follow it
    const bottomAt = (x) => {
      if (d.shape !== 'oval') return y1;
      const ax = Math.abs(x), P = [[w / 2 - 2, y0], [w / 2 - 6, y1 + 2], [w / 2 - 40, y1], [0, y1]];
      let best = y1;
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        const bx = k.reduce((a, c, j) => a + c * P[j][0], 0), by = k.reduce((a, c, j) => a + c * P[j][1], 0);
        if (bx >= ax) best = by; // last sample still outside x
      }
      return Math.min(y1, best);
    };
    return { w, h, y0, y1, body, facets, feetH, bottomAt };
  }

  // ---------- render ----------
  let uid = 0;
  function render(design, era) {
    const d = normalise(design);
    const G = GLAZES[d.glaze];
    const g = geom(d);
    const { w, h, y0, y1 } = g;
    const id = 'cp' + ++uid;
    const line = era === 2 ? '#111' : era === 1 ? '#24170f' : 'none';
    const lw = era === 2 ? 2.6 : era === 1 ? 1.5 : 0;
    const col = (c) => (era === 2 ? grey(c) : c);
    const C = col(G.c), D = col(G.d), L = col(G.l), T = col(G.t);
    let defs = `<clipPath id="${id}c"><path d="${g.body}"/></clipPath>`;
    let fill = C;
    if (era === 3) {
      defs += `<linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="${L}"/><stop offset=".35" stop-color="${C}"/><stop offset="1" stop-color="${D}"/></linearGradient>`;
      fill = `url(#${id}g)`;
    }
    const R = rng(w * 13 + h + d.glaze.length * 7);
    let body = '';

    // feet first (they sit behind the body's lower edge)
    if (d.feet !== 'none') {
      const fx = d.shape === 'tall' ? w / 2 - 22 : d.shape === 'slab' ? w / 2 - 34 : d.shape === 'oval' ? w / 2 - 46 : w / 2 - 28;
      [-1, 1].forEach((s) => {
        const x = s * fx;
        // top of the foot tucks up under the body, following the oval's curved base
        const ti = f(g.bottomAt(x - s * 14) - 3), to = f(g.bottomAt(x + s * 14) - 3);
        const [tl, tr] = s < 0 ? [to, ti] : [ti, to];
        const dd = d.feet === 'cloud'
          ? `M${x - 13} ${tl}L${x - 13} ${y1 - 2}C${x - 15} ${h - 2} ${x - 10} ${h} ${x - 4} ${h}H${x + 4}C${x + 10} ${h} ${x + 15} ${h - 2} ${x + 13} ${y1 - 2}L${x + 13} ${tr}Z`
          : `M${x - 14} ${tl}L${x - 14} ${y1 - 2}L${x - 10} ${h}H${x + 10}L${x + 14} ${y1 - 2}L${x + 14} ${tr}Z`;
        body += `<path d="${dd}" fill="${D}" stroke="${line}" stroke-width="${lw * 0.8}"/>`;
        if (d.feet === 'cloud') body += `<path d="M${x - 6} ${h - 3}q2 -4 5 -2q2 2 -1 3" fill="none" stroke="${era === 2 ? '#111' : L}" stroke-width="1" opacity=".8"/>`;
      });
    }

    // body with glaze
    body += `<path d="${g.body}" fill="${fill}" stroke="${line}" stroke-width="${lw}"/>`;
    let surf = '';
    const fx = G.fx;
    if (fx.includes('speckle')) {
      for (let i = 0; i < w / 2.2; i++) surf += `<circle cx="${f((R() - 0.5) * w)}" cy="${f(y0 + R() * (y1 - y0))}" r="${f(0.5 + R() * 0.8)}" fill="${R() < 0.5 ? D : L}" opacity=".7"/>`;
    }
    if (fx.includes('mottle')) { // soft clouds of blue-grey and blue-green, like Namako glaze
      for (let i = 0; i < w / 9; i++) {
        const mc = col(G.mottle[i % G.mottle.length]);
        surf += `<ellipse cx="${f((R() - 0.5) * w)}" cy="${f(y0 + R() * (y1 - y0))}" rx="${f(5 + R() * 12)}" ry="${f(2.5 + R() * 5)}" fill="${mc}" opacity="${f((0.35 + R() * 0.3) * 100) / 100}"/>`;
      }
      for (let i = 0; i < w / 6; i++) surf += `<circle cx="${f((R() - 0.5) * w)}" cy="${f(y0 + R() * (y1 - y0))}" r="${f(0.6 + R() * 1.2)}" fill="${col('#d6e6ea')}" opacity=".5"/>`;
    }
    if (fx.includes('drip')) {
      const dc = col(G.drip);
      let dp = `M${-w / 2 - 10} ${y0}`;
      for (let x = -w / 2 - 10; x <= w / 2 + 10; x += 12) {
        const long = R() < 0.3;
        const yy = y0 + (y1 - y0) * (long ? 0.55 + R() * 0.3 : 0.22 + R() * 0.15);
        dp += `L${f(x)} ${f(yy)}Q${f(x + 3)} ${f(yy + 4)} ${f(x + 6)} ${f(yy)}`;
      }
      dp += `L${w / 2 + 10} ${y0}Z`;
      surf += `<path d="${dp}" fill="${dc}" opacity=".92"/>`;
      surf += `<path d="${dp}" fill="none" stroke="${era === 2 ? '#111' : mix(G.drip, '#ffffff', 0.35)}" stroke-width=".8" opacity=".6"/>`;
    }
    if (fx.includes('hare')) { // fine rust streaks running down a dark glaze
      for (let i = 0; i < w / 5; i++) { const x = (R() - 0.5) * w; surf += `<path d="M${f(x)} ${y0}l${f((R() - 0.5) * 2)} ${f((y1 - y0) * (0.3 + R() * 0.6))}" stroke="${T}" stroke-width=".7" opacity=".55"/>`; }
    }
    if (fx.includes('blush')) {
      for (let i = 0; i < 5; i++) surf += `<ellipse cx="${f((R() - 0.5) * w * 0.9)}" cy="${f(y0 + R() * (y1 - y0))}" rx="${f(10 + R() * 20)}" ry="${f(5 + R() * 6)}" fill="${col('#e0905a')}" opacity=".3"/>`;
    }
    if (fx.includes('pinholes')) {
      for (let i = 0; i < w / 4; i++) surf += `<circle cx="${f((R() - 0.5) * w)}" cy="${f(y0 + R() * (y1 - y0))}" r=".7" fill="${D}" opacity=".8"/>`;
    }
    if (fx.includes('crackle')) {
      let cr = '';
      for (let i = 0; i < w / 10; i++) {
        let x = (R() - 0.5) * w, y = y0 + R() * (y1 - y0);
        cr += `M${f(x)} ${f(y)}`;
        for (let k = 0; k < 3; k++) { x += (R() - 0.5) * 16; y += (R() - 0.5) * 10; cr += `L${f(x)} ${f(y)}`; }
      }
      surf += `<path d="${cr}" stroke="${era === 2 ? '#555' : D}" stroke-width=".6" fill="none" opacity=".55"/>`;
    }
    // form shading: shadow side, lit side, shadow under the rim
    let shade;
    if (era === 2) shade = `<rect x="${f(w * 0.24)}" y="0" width="${w}" height="${h + 10}" fill="#000" opacity=".12"/>`;
    else {
      defs += `<linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="${fx.includes('gloss') ? 0.22 : 0.1}"/><stop offset=".22" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="${D}" stop-opacity="0"/><stop offset="1" stop-color="${D}" stop-opacity="${era === 3 ? 0.35 : 0.5}"/></linearGradient>`;
      shade = `<rect x="${-w / 2 - 12}" y="0" width="${w + 24}" height="${h + 10}" fill="url(#${id}s)"/>`;
    }
    if (fx.includes('gloss') && era !== 2) shade += `<ellipse cx="${f(-w * 0.28)}" cy="${f(y0 + (y1 - y0) * 0.3)}" rx="4" ry="${f((y1 - y0) * 0.2)}" fill="#fff" opacity=".35"/>`;
    if (fx.includes('gloss') && era === 2) shade += `<path d="M${f(-w * 0.36)} ${y0 + 6}v${f((y1 - y0) * 0.5)}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;
    shade += `<rect x="${-w}" y="${y0 + 1}" width="${w * 2}" height="6" fill="#000" opacity="${era === 2 ? 0.18 : 0.2}"/>`;
    if (g.facets) shade += `<path d="${g.facets}" stroke="${era === 2 ? '#111' : D}" stroke-width="${era === 2 ? 1.4 : 1.2}" opacity="${era === 2 ? 1 : 0.8}"/><rect x="${f(w * 0.3)}" y="0" width="${w}" height="${h}" fill="#000" opacity=".1"/>`;
    // decoration (painted on, so it sits under the shading)
    const deco = decoration(d, g, era);
    body += `<g clip-path="url(#${id}c)">${surf}${deco}${shade}</g>`;

    // rim
    const rimH = d.rim === 'lipped' ? 9 : 11;
    const ext = d.rim === 'lipped' ? 7 : d.rim === 'rolled' ? 4 : 1;
    const rx = d.rim === 'rolled' ? 5.5 : d.shape === 'oval' || d.shape === 'round' ? 5 : 2;
    const rimW = w + ext * 2 - (d.shape === 'slab' ? 0 : 0);
    const rimFill = era === 3 ? T : era === 2 ? (fx.includes('drip') || G.unglazed ? grey(G.t) : '#fff') : T;
    body += `<rect x="${f(-rimW / 2)}" y="1" width="${f(rimW)}" height="${rimH}" rx="${rx}" fill="${rimFill}" stroke="${line}" stroke-width="${lw}"/>`;
    if (era !== 2) body += `<rect x="${f(-rimW / 2 + 3)}" y="2.5" width="${f(rimW - 6)}" height="2" rx="1" fill="#fff" opacity=".3"/>`;
    if (d.rim === 'lipped') body += `<path d="M${f(-w / 2 + 4)} ${rimH + 1}H${f(w / 2 - 4)}" stroke="${era === 2 ? '#111' : D}" stroke-width="1.4" opacity=".7"/>`;

    const soil = BD.tree.soilFor(w, era, line, lw, h);
    return { defs: `<defs>${defs}</defs>`, soil, body, w, h, drip: h, design: d };
  }

  function decoration(d, g, era) {
    const { w, y0, y1 } = g;
    const X = (u) => u * w, Y = (v) => y0 + 3 + v * (y1 - y0 - 6);
    const ink = (c) => {
      const hex = INKS[c] || INKS.cobalt;
      if (era !== 2) return hex;
      return c === 'slip' ? '#fff' : c === 'gold' ? '#999' : '#111';
    };
    let s = '';
    d.stamps.forEach((st) => {
      const M = MOTIFS[st.m];
      const c = ink(st.c);
      if (M.band) { s += `<path d="M${-w} ${f(Y(st.v))}H${w}M${-w} ${f(Y(st.v) + 3.2)}H${w}" stroke="${c}" stroke-width="${f(1.2 * (st.s || 1))}"/>`; return; }
      const k = (st.s || 1) * ((y1 - y0) / 44);
      s += `<g transform="translate(${f(X(st.u))} ${f(Y(st.v))}) scale(${f(k * 100) / 100})">${M.svg(c)}</g>`;
    });
    d.strokes.forEach((sk) => {
      if (!sk.p.length) return;
      const pts = sk.p.map(([u, v]) => `${f(X(u))} ${f(Y(v))}`);
      s += `<path d="M${pts.join('L')}${sk.p.length === 1 ? 'l.1 0' : ''}" fill="none" stroke="${ink(sk.c)}" stroke-width="${sk.w || 2.5}" stroke-linecap="round" stroke-linejoin="round"/>`;
    });
    return s;
  }

  // ---------- the studio (opened on repotting day) ----------
  // opts: tree render options for the preview. done resolves with the finished design, or null if Back was pressed.
  function open(opts, initial, isLive, extra) {
    extra = extra || {};
    const host = document.getElementById('potstudio');
    const reco = RECO[opts.species] || null;
    const treeName = { pine: 'black pine', maple: 'maple', juniper: 'juniper' }[opts.species] || 'tree';
    let d = normalise(initial || Object.assign({}, DEFAULT, suggestion(opts.species)));
    const isReco = (group, key) => !!(reco && reco[group] && reco[group].includes(key));
    const followsReco = () => reco && ['shape', 'glaze', 'feet', 'rim'].every((g) => isReco(g, d[g]));
    let tab = 'shape', tool = 'blossom', ink = 'cobalt', size = 1;
    const history = [];
    const remember = () => { history.push(JSON.stringify(d)); if (history.length > 60) history.shift(); };

    const opt = (group, key, o, sel, sw) => `<button class="ps-opt${sel ? ' sel' : ''}${isReco(group, key) ? ' reco' : ''}" data-g="${group}" data-k="${key}" aria-pressed="${sel}">${isReco(group, key) ? `<span class="ps-badge">Suggested</span>` : ''}${sw || ''}<b>${esc(o.name)}</b>${o.jp ? `<span class="jp">${o.jp}</span>` : ''}${o.desc ? `<span class="desc">${esc(o.desc)}</span>` : ''}</button>`;
    const mini = (design) => { const p = render(design, 1); return `<svg viewBox="${f(-p.w / 2 - 14)} -6 ${f(p.w + 28)} ${f(p.h + 12)}" class="ps-mini" aria-hidden="true">${p.defs}${p.body}</svg>`; };

    function tip() {
      if (!reco) return '';
      return `<div class="ps-tip"><span class="ps-who">Haruki-sensei · for your ${treeName}</span><p>${esc(reco.tips[tab])}</p>
        ${tab !== 'decorate' ? (followsReco() ? `<span class="ps-ok">Your pot follows his suggestion.</span>` : `<button class="ps-apply">Use his suggestion</button>`) : ''}</div>`;
    }
    function panel() { return tip() + panelBody(); }
    function panelBody() {
      if (tab === 'shape') return `<div class="ps-grid">${Object.entries(SHAPES).map(([k, o]) => opt('shape', k, o, d.shape === k, mini(Object.assign({}, d, { shape: k, stamps: [], strokes: [] })))).join('')}</div>`;
      if (tab === 'glaze') return `<div class="ps-grid ps-glazes">${Object.entries(GLAZES).filter(([k, o]) => !o.locked || unlocked.has(k) || d.glaze === k).map(([k, o]) => opt('glaze', k, Object.assign({}, o, { desc: o.unglazed ? 'Unglazed clay' : 'Glaze' }), d.glaze === k, `<i class="ps-swatch" style="background:${o.drip ? `linear-gradient(180deg,${o.drip} 0 30%,transparent 30%),` : ''}${o.mottle ? `radial-gradient(circle at 30% 70%,${o.mottle[0]} 0 18%,transparent 19%),radial-gradient(circle at 75% 60%,${o.mottle[2]} 0 14%,transparent 15%),` : ''}linear-gradient(135deg,${o.l},${o.c} 45%,${o.d})"></i>`)).join('')}</div>`;
      if (tab === 'form') return `<div class="ps-sub">Feet</div><div class="ps-grid">${Object.entries(FEET).map(([k, o]) => opt('feet', k, o, d.feet === k)).join('')}</div>
        <div class="ps-sub">Rim</div><div class="ps-grid">${Object.entries(RIMS).map(([k, o]) => opt('rim', k, o, d.rim === k)).join('')}</div>`;
      // decorate
      return `<div class="ps-hint">${tool === 'brush' ? 'Draw on the front of the pot.' : tool === 'band' ? 'Tap the pot to add a band across it.' : 'Tap the pot to stamp a motif.'}</div>
        <div class="ps-tools">${Object.entries(MOTIFS).filter(([k, m]) => !m.locked || unlocked.has(k)).map(([k, m]) => `<button class="ps-tool${tool === k ? ' sel' : ''}" data-tool="${k}" aria-pressed="${tool === k}" title="${m.name}">${m.band ? '<svg viewBox="-12 -12 24 24"><path d="M-10 -2H10M-10 2H10" stroke="currentColor" stroke-width="2"/></svg>' : `<svg viewBox="-12 -12 24 24">${m.svg('currentColor')}</svg>`}<span>${m.name}</span></button>`).join('')}
          <button class="ps-tool${tool === 'brush' ? ' sel' : ''}" data-tool="brush" aria-pressed="${tool === 'brush'}"><svg viewBox="-12 -12 24 24"><path d="M-8 8C-6 2 -2 2 0 0L8 -8M-8 8C-4 7 -2 5 -1 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>Brush</span></button></div>
        <div class="ps-row"><span class="ps-lbl">Colour</span>${Object.entries(INKS).map(([k, c]) => `<button class="ps-ink${ink === k ? ' sel' : ''}" data-ink="${k}" style="background:${c}" aria-label="${INK_NAMES[k]}" aria-pressed="${ink === k}" title="${INK_NAMES[k]}"></button>`).join('')}</div>
        <div class="ps-row"><span class="ps-lbl">Size</span>${[['S', 0.7], ['M', 1], ['L', 1.45]].map(([n, v]) => `<button class="ps-size${size === v ? ' sel' : ''}" data-size="${v}" aria-pressed="${size === v}">${n}</button>`).join('')}
          <span class="ps-gap"></span><button class="ps-act" data-act="undo"${history.length ? '' : ' disabled'}>Undo</button><button class="ps-act" data-act="clear"${d.stamps.length + d.strokes.length ? '' : ' disabled'}>Clear</button></div>`;
    }

    function preview() {
      const p = render(d, 1);
      const decorating = tab === 'decorate';
      const t = BD.tree.render(Object.assign({}, opts, { era: 1 }));
      const top = Math.min(-160, t.top - 20);
      const vb = decorating ? `${f(-p.w / 2 - 24)} -14 ${f(p.w + 48)} ${f(p.h + 26)}` : `${f(-Math.max(220, p.w / 2 + 40))} ${f(top)} ${f(Math.max(440, p.w + 80))} ${f(p.h - top + 30)}`;
      return `<svg class="ps-svg${decorating ? ' drawing' : ''}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" aria-label="Your pot">
        ${decorating ? '' : `<ellipse cx="0" cy="${p.h}" rx="${f(p.w * 0.6)}" ry="8" fill="#000" opacity=".15"/>`}
        <g>${p.defs}${p.soil}${decorating ? '' : t.svg}${p.body}</g></svg>`;
    }

    function draw() {
      host.innerHTML = `<div class="ps-card" role="dialog" aria-modal="true" aria-label="Pot studio">
        <div class="ps-head"><div><div class="ps-jp">鉢をつくる</div><h2>Design your pot</h2></div><div class="ps-name">${esc(describe(d))}</div></div>
        <div class="ps-body"><div class="ps-stage">${preview()}</div>
          <div class="ps-controls">
            <div class="ps-tabs" role="tablist">${[['shape', 'Shape'], ['glaze', 'Glaze & clay'], ['form', 'Feet & rim'], ['decorate', 'Decorate']].map(([k, n]) => `<button role="tab" class="ps-tab${tab === k ? ' on' : ''}" data-tab="${k}" aria-selected="${tab === k}">${n}</button>`).join('')}</div>
            <div class="ps-panel">${panel()}</div>
          </div></div>
        <div class="ps-foot">${extra.cancel ? `<button class="ps-back">${esc(extra.cancel)}</button>` : ''}<span class="ps-note">${esc(extra.note || "You can't change it after it's fired.")}</span><button class="ps-fire">Fire the pot · 焼く</button></div></div>`;
      wire();
    }

    let resolve;
    function wire() {
      host.querySelectorAll('.ps-tab').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
      host.querySelectorAll('.ps-opt').forEach((b) => (b.onclick = () => { remember(); d[b.dataset.g] = b.dataset.k; if (isLive) isLive(d); draw(); }));
      host.querySelectorAll('.ps-tool').forEach((b) => (b.onclick = () => { tool = b.dataset.tool; draw(); }));
      host.querySelectorAll('.ps-ink').forEach((b) => (b.onclick = () => { ink = b.dataset.ink; draw(); }));
      host.querySelectorAll('.ps-size').forEach((b) => (b.onclick = () => { size = +b.dataset.size; draw(); }));
      host.querySelectorAll('.ps-act').forEach((b) => (b.onclick = () => {
        if (b.dataset.act === 'undo' && history.length) d = JSON.parse(history.pop());
        if (b.dataset.act === 'clear') { remember(); d.stamps = []; d.strokes = []; }
        if (isLive) isLive(d);
        draw();
      }));
      const ap = host.querySelector('.ps-apply');
      if (ap) ap.onclick = () => { remember(); Object.assign(d, suggestion(opts.species)); if (isLive) isLive(d); draw(); };
      host.querySelector('.ps-fire').onclick = () => { host.hidden = true; host.innerHTML = ''; resolve(d); };
      const back = host.querySelector('.ps-back');
      if (back) back.onclick = () => { host.hidden = true; host.innerHTML = ''; resolve(null); };
      if (tab === 'decorate') wireDrawing();
    }

    function wireDrawing() {
      const svg = host.querySelector('.ps-svg');
      const bodyPath = () => svg.querySelector(`clipPath path`);
      const g = geom(d);
      const toUV = (e) => {
        const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
        const m = svg.getScreenCTM(); if (!m) return null;
        const p = pt.matrixTransform(m.inverse());
        let inside = true;
        try { const bp = bodyPath(); if (bp && bp.isPointInFill) inside = bp.isPointInFill(p); } catch (err) { /* older browsers: allow */ }
        return { inside, u: clamp(p.x / g.w, -0.6, 0.6), v: clamp((p.y - g.y0 - 3) / (g.y1 - g.y0 - 6), -0.1, 1.1) };
      };
      let cur = null;
      svg.onpointerdown = (e) => {
        const q = toUV(e);
        if (!q || !q.inside) return;
        e.preventDefault();
        remember();
        if (tool === 'brush') {
          cur = { c: ink, w: f(2.4 * size), p: [[f(q.u * 1000) / 1000, f(q.v * 1000) / 1000]] };
          d.strokes.push(cur);
          svg.setPointerCapture(e.pointerId);
          refresh();
        } else {
          d.stamps.push({ m: tool, u: f(q.u * 1000) / 1000, v: f(q.v * 1000) / 1000, s: size, c: ink });
          if (isLive) isLive(d);
          draw();
        }
      };
      svg.onpointermove = (e) => {
        if (!cur) return;
        const q = toUV(e);
        if (!q) return;
        const last = cur.p[cur.p.length - 1];
        if (Math.hypot((q.u - last[0]) * g.w, (q.v - last[1]) * (g.y1 - g.y0)) < 1.5) return;
        if (cur.p.length < 400) cur.p.push([f(q.u * 1000) / 1000, f(q.v * 1000) / 1000]);
        refresh();
      };
      const end = () => { if (cur) { cur = null; if (isLive) isLive(d); draw(); } };
      svg.onpointerup = end; svg.onpointercancel = end;
      // redraw just the preview while drawing (keeps the pointer capture alive)
      function refresh() {
        const p = render(d, 1);
        svg.querySelector('g').innerHTML = `${p.defs}${p.soil}${p.body}`;
        host.querySelector('.ps-name').textContent = describe(d);
      }
    }

    host.hidden = false;
    draw();
    const promise = new Promise((res) => (resolve = res));
    return {
      done: promise,
      close() { host.hidden = true; host.innerHTML = ''; },
    };
  }

  BD.pots = { unlocked, SHAPES, GLAZES, FEET, RIMS, INKS, MOTIFS, RECO, render, describe, phrase, normalise, open };
})();
