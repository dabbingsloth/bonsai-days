/* Bonsai Days — the room: a wooden windowsill inside a Japanese house, with a window onto
   a garden, a pagoda among wooded hills and a snow-capped mountain. Redrawn in each era's
   art style; time of day (0 = morning, 0.5 = noon, 1 = evening) is animated by updating a
   few attributes.

   Era 1 is drawn like a woodblock print: a limited palette of indigo, Prussian blue, muted
   greens and vermilion; bokashi (graded) bands at the top of the sky and on the mountain;
   kasumi mist bands; carved-looking key lines that swell and taper; patterned repeats;
   and the grain of the printing block showing through flat colour (see css #tex). */
(function () {
  const BD = window.BD;
  const { rng, clamp, lerp, f, rad, mix, ramp, smooth, ribbon } = BD.util;

  const SILL_Y = 488; // pot base sits here
  const WIN = { x0: 240, x1: 760, y0: 60, y1: 470 };

  const SKY = {
    1: [['#6d86ad', '#d6d2bd', '#f2d2a2'], ['#5479aa', '#b4c8d2', '#efe6cc'], ['#3b2f5e', '#c0645a', '#f0a868']],
    2: [['#ffffff', '#ffffff', '#ffffff'], ['#ffffff', '#ffffff', '#ffffff'], ['#ffffff', '#ffffff', '#ffffff']],
    // era 3 is a projection: dawn in rose light, day in aqua, night in violet
    3: [['#140f3a', '#6a2c7a', '#ff9ab8'], ['#0a1d52', '#1f6fb8', '#7fe8ff'], ['#05040f', '#24124a', '#7a2a8a']],
  };
  function skyColours(era, t) {
    const k = SKY[era];
    return [0, 1, 2].map((i) => ramp([[0, k[0][i]], [0.5, k[1][i]], [1, k[2][i]]], t));
  }

  const PAL = {
    1: { wall: '#d8c39a', wallDark: '#c4ab80', wood: '#5b3a26', woodLight: '#83593a', woodDark: '#3a2418', line: '#2a1a10', lw: 1.3,
      sill: '#8f5f3a', sillTop: '#b07c4e', grain: '#5e3c24', shoji: '#f1e6cb', kumiko: '#6a4a30',
      far: '#8ea3bd', far2: '#6e88aa', mountain: '#35558a', mountainShade: '#26406c', snow: '#f6eedb', ridge: '#1f3560',
      hill: '#5b7748', hill2: '#45633a', forest: '#2e4a30', forest2: '#3c5a36', mist: '#f3e5c8',
      gwall: '#ebdcb8', roof: '#3b4250', roofLine: '#20242c', bamboo: '#6f9a44', bambooDark: '#3f6526', bLeaf: '#4c7a30',
      stone: '#a19c8a', stoneDark: '#77725f', stoneLight: '#c5bfaa', pine: '#34553a', pineLight: '#5e7f4c', pineBark: '#5a4232',
      pagoda: '#7a3a2a', pagodaRoof: '#2f3440' },
    // Manga: white paper, black ink for the room, light grey ink for the view outside, a few FLAT greys.
    // (Fine dot screens shimmer on screens, so the scene doesn't use them.)
    2: { wall: '#ffffff', wallDark: '#ececec', wood: '#ffffff', woodLight: '#ffffff', woodDark: '#111', line: '#111', lw: 2.2,
      sill: '#d4d4d4', sillTop: '#ffffff', grain: '#8a8a8a', shoji: '#ffffff', kumiko: '#a8a8a8',
      far: '#f4f4f4', far2: '#ebebeb', mountain: '#ffffff', mountainShade: '#e6e6e6', snow: '#ffffff', ridge: '#8a8a8a',
      hill: '#f3f3f3', hill2: '#ffffff', forest: '#d8d8d8', forest2: '#ececec', mist: '#ffffff',
      gwall: '#ffffff', roof: '#2a2a2a', roofLine: '#111', bamboo: '#ffffff', bambooDark: '#b0b0b0', bLeaf: '#ffffff',
      stone: '#ffffff', stoneDark: '#d6d6d6', stoneLight: '#fff', pine: '#d2d2d2', pineLight: '#f2f2f2', pineBark: '#fff',
      pagoda: '#fff', pagodaRoof: '#2a2a2a' },
    3: { wall: '#ead7c0', wallDark: '#cdb196', wood: '#6b4632', woodLight: '#9a6a4a', woodDark: '#3d261b', line: 'none', lw: 0,
      sill: '#9c6a46', sillTop: '#c4915e', grain: '#7a5034', shoji: '#fbf3e6', kumiko: '#8a6448',
      far: '#a9b8de', far2: '#8aa0d0', mountain: '#5f7fb8', mountainShade: '#45639a', snow: '#f8f4ff', ridge: '#3f5a90',
      hill: '#4f8a64', hill2: '#3f7656', forest: '#2c5e48', forest2: '#3a6e52', mist: '#ffffff',
      gwall: '#efe1cc', roof: '#4a5164', roofLine: '#2c3140', bamboo: '#7dbb5a', bambooDark: '#4f8c3c', bLeaf: '#5aa04a',
      stone: '#a9a8a2', stoneDark: '#7a7974', stoneLight: '#d6d4cc', pine: '#2f6448', pineLight: '#5c9a62', pineBark: '#5e4636',
      pagoda: '#9a4a36', pagodaRoof: '#3a4052' },
  };

  function strokeAttr(P, k) {
    return P.lw ? `stroke="${P.line}" stroke-width="${f(P.lw * (k || 1))}" stroke-linejoin="round"` : '';
  }
  // A key line that swells and tapers like a carved/brushed line (filled ribbon).
  function inkLine(pts, w, col, extra) {
    const n = pts.length;
    const ws = pts.map((_, i) => w * (0.25 + Math.sin((i / (n - 1)) * Math.PI) * 0.75));
    return `<path d="${ribbon(pts, ws).d}" fill="${col}" ${extra || ''}/>`;
  }
  // A ridge line sampled across x
  function ridgePts(x0, x1, step, fn) {
    const p = [];
    for (let x = x0; x <= x1; x += step) p.push([x, fn(x)]);
    return p;
  }

  // hill outlines used both for the shapes and for standing trees on them
  const hillA = (x) => 372 + 12 * Math.sin((x - 180) / 64) + 6 * Math.sin(x / 23 + 1);
  const hillB = (x) => 396 + 9 * Math.sin((x + 40) / 80) + 4 * Math.sin(x / 19);

  // Stylised conifer (sugi): stacked tiers on a short trunk
  function conifer(x, y, h, w) {
    let d = '';
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const ty = y - h * (0.18 + (i / tiers) * 0.82), tw = w * (1 - i / tiers) * 0.5 + 1.2;
      const by = ty + h * 0.32;
      d += `M${f(x)} ${f(ty)}L${f(x + tw)} ${f(by)}Q${f(x)} ${f(by - 2.5)} ${f(x - tw)} ${f(by)}Z`;
    }
    return d;
  }
  // Rounded broadleaf clump
  function clump(x, y, r, R) {
    const pts = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      const rr = r * (0.82 + R() * 0.3);
      pts.push([x + Math.cos(a) * rr * 1.2, y + Math.sin(a) * rr]);
    }
    return smooth(pts, true);
  }

  // Kasumi: a stylised band of mist with rounded, lobed ends (a woodblock convention)
  function kasumi(x, y, w, h) {
    const r = h / 2;
    return `M${f(x + r)} ${f(y)}H${f(x + w - r)}a${f(r)} ${f(r)} 0 0 1 0 ${f(h)}H${f(x + w * 0.62)}a${f(r * 0.7)} ${f(r * 0.7)} 0 0 1 ${f(-r * 1.2)} ${f(-r * 0.3)}H${f(x + r)}a${f(r * 0.85)} ${f(r * 0.85)} 0 0 1 0 ${f(-h + r * 0.3)}Z`;
  }

  // Pine pad: a flat, layered cloud of foliage (seen in garden pines in prints)
  function pinePad(cx, cy, w, h, P, era, R) {
    const pts = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = cx - w / 2 + t * w;
      pts.push([x, cy - h * (0.45 + 0.55 * Math.sin(t * Math.PI)) - (i % 2) * h * 0.18]);
    }
    pts.push([cx + w / 2 - 4, cy + h * 0.25], [cx, cy + h * 0.38], [cx - w / 2 + 4, cy + h * 0.25]);
    const body = smooth(pts, true);
    let s = `<path d="${body}" fill="${era === 3 ? 'url(#padG3)' : P.pine}" ${strokeAttr(P, 0.7)}/>`;
    // upper light band
    s += `<path d="M${f(cx - w * 0.42)} ${f(cy - h * 0.25)}Q${f(cx)} ${f(cy - h * 1.05)} ${f(cx + w * 0.42)} ${f(cy - h * 0.25)}Q${f(cx)} ${f(cy - h * 0.55)} ${f(cx - w * 0.42)} ${f(cy - h * 0.25)}Z" fill="${P.pineLight}" opacity="${era === 2 ? 1 : 0.75}"/>`;
    // needle strokes fanning out of the top edge
    let nd = '';
    for (let i = 0; i < w / 5; i++) {
      const t = (i + 0.5) / (w / 5);
      const x = cx - w / 2 + t * w;
      const y = cy - h * (0.4 + 0.5 * Math.sin(t * Math.PI));
      const a = -Math.PI / 2 + (t - 0.5) * 1.6 + (R() - 0.5) * 0.4;
      const L = 4 + R() * 4;
      nd += `M${f(x)} ${f(y + 3)}l${f(Math.cos(a) * L)} ${f(Math.sin(a) * L)}`;
    }
    s += `<path d="${nd}" stroke="${era === 2 ? '#777' : era === 1 ? '#22381f' : '#1f4a34'}" stroke-width="${era === 3 ? 1 : 0.9}" fill="none" stroke-linecap="round" opacity="${era === 3 ? 0.6 : 0.9}"/>`;
    // underside shadow
    if (era !== 2) s += `<path d="M${f(cx - w * 0.4)} ${f(cy + h * 0.1)}Q${f(cx)} ${f(cy + h * 0.5)} ${f(cx + w * 0.4)} ${f(cy + h * 0.1)}Q${f(cx)} ${f(cy + h * 0.25)} ${f(cx - w * 0.4)} ${f(cy + h * 0.1)}Z" fill="#0f1c12" opacity=".35"/>`;
    return s;
  }

  // ---------- outside the window ----------
  function view(era, P) {
    const S = (k) => strokeAttr(P, k);
    const X0 = WIN.x0 - 20, Y0 = WIN.y0 - 20, VW = WIN.x1 - WIN.x0 + 40, VH = WIN.y1 - WIN.y0 + 40;
    let s = '';
    // sky
    s += `<rect x="${X0}" y="${Y0}" width="${VW}" height="${VH}" fill="url(#skyG)"/>`;
    if (era === 2) s += `<rect id="skyTone" x="${X0}" y="${Y0}" width="${VW}" height="${VH}" fill="#a0a0a0" opacity="0"/>`;
    if (era === 1) {
      // ichimonji bokashi: the deep indigo band printed across the top of the sky
      s += `<rect x="${X0}" y="${Y0}" width="${VW}" height="120" fill="url(#bokashi)"/>`;
      // the grain of the printing block, showing through the flat sky
      s += `<rect x="${X0}" y="${Y0}" width="${VW}" height="330" fill="#1d2f5c" filter="url(#woodfx)" opacity=".5"/>`;
    }
    if (era === 2) {
      // a few horizontal ink strokes give the manga sky some air
      const R = rng(31);
      let h = '';
      for (let i = 0; i < 14; i++) { const y = 80 + i * 9 + R() * 4, x = 250 + R() * 120; h += `M${f(x)} ${f(y)}h${f(60 + R() * 140)}`; }
      s += `<path d="${h}" stroke="#bbb" stroke-width=".8"/>`;
    }
    // sun
    if (era === 1) s += `<circle id="sun" cx="300" cy="300" r="24" fill="#d9472b" stroke="${P.line}" stroke-width=".8"/>`;
    else if (era === 2) s += `<g id="sun"><g id="sunRays">${Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return `<path d="M${f(Math.cos(a) * 36)} ${f(Math.sin(a) * 36)}L${f(Math.cos(a) * (60 + (i % 2) * 22))} ${f(Math.sin(a) * (60 + (i % 2) * 22))}" stroke="#777" stroke-width="1.3"/>`; }).join('')}</g><circle r="28" fill="#fff" stroke="#555" stroke-width="1.8"/></g>`;
    else s += `<g id="sun"><circle r="90" fill="url(#sunGlow)"/><circle r="26" fill="#fff6dc"/></g>`;
    if (era === 3) {
      const R = rng(4);
      s += `<g id="stars" opacity="0">${Array.from({ length: 40 }, () => `<circle cx="${f(WIN.x0 + R() * 520)}" cy="${f(WIN.y0 + R() * 200)}" r="${f(0.6 + R() * 1.3)}" fill="#fff"/>`).join('')}</g>`;
    }

    // high clouds
    if (era === 1) {
      // streaked clouds, like rows of printed lines
      const R = rng(12);
      let c = '';
      for (let i = 0; i < 9; i++) {
        const y = 150 + i * 7 + R() * 3, x = 470 + R() * 60 - i * 8;
        c += `<path d="${kasumi(x, y, 120 + R() * 120, 5)}"/>`;
      }
      s += `<g fill="#f6ecd6" opacity=".8">${c}</g>`;
    } else if (era === 2) {
      s += `<g fill="#fff" stroke="#666" stroke-width="1.3">
        <path d="M262 150q20 -22 50 -8q18 -24 50 -4q30 -6 30 14Z"/><path d="M548 122q22 -18 48 -4q20 -20 46 0q24 0 22 14Z"/></g>
        <path d="M280 146h100M570 118h80" stroke="#999" stroke-width=".8"/>`;
    } else {
      s += `<g opacity=".6" filter="url(#blur4)"><ellipse cx="330" cy="140" rx="90" ry="14" fill="#fff"/><ellipse cx="600" cy="110" rx="120" ry="16" fill="#fff"/><ellipse cx="560" cy="130" rx="60" ry="10" fill="#ffe8f0"/></g>`;
    }

    // geese crossing the sky
    {
      const R = rng(77);
      let g = '';
      for (let i = 0; i < 7; i++) {
        const x = 548 + i * 15 + R() * 4, y = 186 - i * 7 + (i % 2) * 8 + R() * 3, k = 0.8 + R() * 0.4;
        g += `<path transform="translate(${f(x)} ${f(y)}) scale(${f(k)})" d="M-7 0Q-3 -4 0 0Q3 -5 8 -2Q3 -2 0 1.5Q-3 -1.5 -7 0Z"/>`;
      }
      s += `<g fill="${era === 2 ? '#555' : era === 1 ? '#2a2030' : '#33304a'}" opacity="${era === 3 ? 0.6 : 0.9}">${g}</g>`;
    }

    // far ranges (aerial perspective: paler and bluer with distance)
    const far1 = ridgePts(200, 800, 20, (x) => 318 + 16 * Math.sin(x / 47) + 10 * Math.sin(x / 17 + 2));
    const far2 = ridgePts(200, 800, 16, (x) => 340 + 12 * Math.sin(x / 39 + 1) + 7 * Math.sin(x / 13));
    const close = (p) => smooth(p, false) + 'L800 480L200 480Z';
    s += `<path d="${close(far1)}" fill="${era === 1 ? 'url(#farG1)' : era === 3 ? 'url(#farG3)' : P.far}" ${era === 2 ? 'stroke="#aaa" stroke-width="1"' : era === 1 ? 'stroke="#4d6488" stroke-width=".6"' : ''}/>`;

    // mountain — an original snow-capped volcano, off-centre to the left
    const mtn = 'M180 372 C260 320 330 250 372 208 C384 196 398 196 410 208 C452 250 540 320 660 372 Z';
    const shade = 'M391 200 C398 196 404 200 410 208 C452 250 540 320 660 372 L470 372 C450 300 420 250 391 200Z';
    const snow = 'M352 228 C362 216 368 210 372 208 C384 196 398 196 410 208 C418 215 426 224 434 232 L428 246 L420 236 L414 262 L404 240 L396 268 L388 242 L380 256 L374 238 L364 250 L360 236Z';
    s += `<path id="mtn" d="${mtn}" fill="${era === 3 ? 'url(#mtnG)' : era === 1 ? 'url(#mtnG1)' : P.mountain}" ${S()}/>`;
    s += `<path id="mtnShade" d="${shade}" fill="${era === 1 ? 'url(#mtnShadeG1)' : P.mountainShade}" opacity="${era === 3 ? 0.5 : 1}"/>`;
    // gullies running down from the summit
    {
      const R = rng(5);
      let gl = '';
      for (let i = 0; i < 13; i++) {
        const t = i / 12;
        const sx = 360 + t * 70, sy = 224 + Math.abs(t - 0.5) * 16;
        const ex = 250 + t * 360 + (R() - 0.5) * 20, ey = 350 + R() * 16;
        const pts = [[sx, sy], [lerp(sx, ex, 0.35) + (R() - 0.5) * 8, lerp(sy, ey, 0.35)], [lerp(sx, ex, 0.7) + (R() - 0.5) * 10, lerp(sy, ey, 0.7)], [ex, ey]];
        if (era === 2) gl += `<path d="${smooth(pts, false)}" stroke="#9a9a9a" stroke-width=".9" fill="none"/>`;
        else gl += inkLine(pts, era === 1 ? 2.4 : 2, P.ridge, `opacity="${era === 3 ? 0.25 : 0.55}"`);
      }
      s += `<g>${gl}</g>`;
    }
    s += `<path d="${snow}" fill="${P.snow}" ${S(0.7)}/>`;
    if (era !== 2) s += `<path d="M396 204 L404 240 M386 208 L388 236 M410 214 L420 236" stroke="${era === 1 ? '#c9cfdc' : '#dfe6ff'}" stroke-width="1.4" stroke-linecap="round"/>`;

    // nearer range
    s += `<path d="${close(far2)}" fill="${era === 1 ? 'url(#far2G1)' : era === 3 ? 'url(#far2G3)' : P.far2}" ${era === 2 ? 'stroke="#999" stroke-width="1"' : era === 1 ? 'stroke="#3b5276" stroke-width=".7"' : ''}/>`;

    // kasumi mist drifting across the foot of the mountain
    if (era === 1) {
      s += `<g fill="url(#kasumiG)" stroke="#c7a982" stroke-width=".8">
        <path d="${kasumi(196, 344, 230, 20)}"/><path d="${kasumi(332, 356, 190, 16)}"/>
        <path d="${kasumi(560, 338, 230, 22)}"/><path d="${kasumi(486, 362, 160, 14)}"/></g>`;
    } else if (era === 2) {
      s += `<g fill="#fff" stroke="#888" stroke-width="1"><path d="${kasumi(200, 348, 200, 14)}"/><path d="${kasumi(560, 342, 220, 16)}"/></g>`;
    } else {
      s += `<g opacity=".7" filter="url(#blur4)"><ellipse cx="320" cy="356" rx="150" ry="12" fill="#fff"/><ellipse cx="640" cy="350" rx="170" ry="12" fill="#fff"/></g>`;
    }

    // wooded hills with conifers along their ridges
    const hA = ridgePts(180, 800, 10, hillA), hB = ridgePts(180, 800, 10, hillB);
    s += `<path d="${close(hA)}" fill="${era === 3 ? 'url(#hillG)' : P.hill}" ${S(0.8)}/>`;
    {
      const R = rng(8);
      let tr = '', cl = '';
      for (let x = 196; x < 790; x += 9 + R() * 8) {
        const y = hillA(x) + 4 + R() * 4;
        if (R() < 0.65) tr += `<path d="${conifer(x, y, 16 + R() * 14, 10 + R() * 5)}"/>`;
        else cl += `<path d="${clump(x, y + 2, 6 + R() * 4, R)}"/>`;
      }
      const fc = era === 1 ? P.forest : era === 3 ? P.forest : '#fff';
      s += `<g fill="${fc}" ${era === 2 ? 'stroke="#888" stroke-width=".8"' : era === 1 ? 'stroke="#1c2e1d" stroke-width=".5"' : 'opacity=".85"'}>${tr}</g>`;
      s += `<g fill="${era === 2 ? '#f0f0f0' : P.forest2}" ${era === 2 ? 'stroke="#888" stroke-width=".8"' : era === 1 ? 'stroke="#1c2e1d" stroke-width=".5"' : 'opacity=".85"'}>${cl}</g>`;
      // dotted texture on the slope (a printed pattern of distant treetops)
      if (era !== 2) {
        let dots = '';
        for (let i = 0; i < 60; i++) { const x = 190 + R() * 600, y = hillA(x) + 14 + R() * 22; dots += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(2 + R() * 2)}" ry="${f(2.5 + R() * 2)}"/>`; }
        s += `<g fill="${era === 1 ? '#3d5a34' : '#336b4c'}" opacity="${era === 3 ? 0.45 : 0.8}">${dots}</g>`;
      }
    }

    // five-storey pagoda on the hill
    {
      const px = 585, py = 412;
      let pg = '';
      const tiers = 5, H = 92;
      for (let i = 0; i < tiers; i++) {
        const y = py - (i / tiers) * H, bw = 13 - i * 1.6, rw = 26 - i * 2.6;
        pg += `<rect x="${f(px - bw / 2)}" y="${f(y - 14)}" width="${f(bw)}" height="11" fill="${P.pagoda}" ${S(0.5)}/>`;
        if (era !== 2) pg += `<rect x="${f(px - bw / 2 + 2)}" y="${f(y - 12)}" width="${f(bw - 4)}" height="7" fill="#1a1208" opacity=".35"/>`;
        pg += `<path d="M${f(px - rw / 2 - 3)} ${f(y - 15)}Q${f(px - rw / 4)} ${f(y - 15)} ${f(px - bw / 2)} ${f(y - 20)}H${f(px + bw / 2)}Q${f(px + rw / 4)} ${f(y - 15)} ${f(px + rw / 2 + 3)} ${f(y - 15)}Q${f(px)} ${f(y - 12)} ${f(px - rw / 2 - 3)} ${f(y - 15)}Z" fill="${P.pagodaRoof}" ${S(0.5)}/>`;
      }
      // sorin: the spire with rings
      const top = py - H - 18;
      pg += `<path d="M${px} ${f(top)}V${f(py - H + 2)}" stroke="${era === 2 ? '#333' : '#3a3020'}" stroke-width="1.6"/>`;
      for (let k = 0; k < 7; k++) pg += `<path d="M${px - 3} ${f(top + 5 + k * 2.4)}h6" stroke="${era === 2 ? '#333' : '#5a4a2a'}" stroke-width="1"/>`;
      s += `<g opacity="${era === 3 ? 0.85 : 1}">${pg}</g>`;
    }

    // nearer hill
    s += `<path d="${close(hB)}" fill="${era === 3 ? 'url(#hillG2)' : P.hill2}" ${S(0.8)}/>`;
    {
      const R = rng(18);
      let cl = '';
      for (let x = 186; x < 800; x += 14 + R() * 10) cl += `<path d="${clump(x, hillB(x) + 6, 8 + R() * 5, R)}"/>`;
      s += `<g fill="${era === 2 ? '#fff' : mix(P.hill2, '#1a2a14', 0.25)}" ${era === 2 ? 'stroke="#888" stroke-width=".8"' : era === 1 ? 'stroke="#1c2e1d" stroke-width=".5"' : 'opacity=".8"'}>${cl}</g>`;
    }

    // garden wall (tsuiji-bei): plaster with five white rank lines and a tiled roof
    s += `<rect x="200" y="420" width="600" height="60" fill="${P.gwall}" ${S()}/>`;
    if (era !== 3) s += `<rect x="200" y="424" width="600" height="10" fill="#000" opacity="${era === 2 ? 0.08 : 0.12}"/>`;
    else s += `<rect x="200" y="424" width="600" height="18" fill="url(#eaveShade)"/>`;
    {
      let ln = '';
      for (let i = 0; i < 5; i++) ln += `M200 ${440 + i * 6}H800`;
      s += `<path d="${ln}" stroke="${era === 2 ? '#bbb' : '#fff'}" stroke-width="${era === 2 ? 0.9 : 1.6}"/>`;
      if (era !== 2) { let sh = ''; for (let i = 0; i < 5; i++) sh += `M200 ${441.6 + i * 6}H800`; s += `<path d="${sh}" stroke="#7a6a50" stroke-width=".6" opacity=".6"/>`; }
    }
    s += `<path d="M194 424 L206 406 H794 L806 424Z" fill="${P.roof}" ${S()}/>`;
    s += `<rect x="204" y="401" width="592" height="6" fill="${P.roofLine}" ${S(0.5)}/>`;
    {
      let tl = '', ends = '';
      for (let x = 210; x < 800; x += 10) tl += `M${x} 408L${f(x + (x - 500) * 0.02)} 422`;
      for (let x = 204; x < 800; x += 10) ends += `<circle cx="${x}" cy="423" r="2.4"/>`;
      s += `<path d="${tl}" stroke="${era === 2 ? '#888' : era === 3 ? 'rgba(255,255,255,.18)' : '#5a6070'}" stroke-width="1.3"/>`;
      s += `<g fill="${era === 2 ? '#fff' : P.roofLine}" ${era === 2 ? 'stroke="#111" stroke-width=".8"' : ''}>${ends}</g>`;
    }

    // a garden pine on the left, behind the lantern
    {
      const R = rng(41);
      const trunk = [[296, 480], [288, 430], [302, 380], [286, 330], [300, 286], [328, 252], [356, 236]];
      s += `<path d="${ribbon(trunk, [18, 15, 13, 11, 9, 7, 4]).d}" fill="${era === 3 ? 'url(#barkG3)' : P.pineBark}" ${S(0.8)}/>`;
      if (era !== 3) {
        let b = '';
        for (let i = 0; i < 12; i++) { const y = 300 + i * 15, x = 286 + Math.sin(i) * 6; b += `M${f(x)} ${f(y)}q4 -2 8 0`; }
        s += `<path d="${b}" stroke="${era === 2 ? '#111' : '#2a1c12'}" stroke-width=".8" fill="none"/>`;
      }
      // branches
      const br = [[[292, 340], [262, 330], [248, 334]], [[300, 296], [350, 284], [398, 288]], [[330, 252], [372, 262], [420, 258]], [[296, 390], [330, 378], [370, 384]]];
      br.forEach((p) => (s += `<path d="${ribbon(p, [6, 4, 2]).d}" fill="${P.pineBark}" ${S(0.5)}/>`));
      [[256, 326, 70, 18], [372, 282, 92, 20], [400, 252, 84, 18], [350, 230, 66, 16], [344, 378, 64, 15], [300, 226, 50, 14]].forEach(([x, y, w, h]) => (s += pinePad(x, y, w, h, P, era, R)));
    }

    // bamboo grove (right)
    {
      const R = rng(21);
      const stalks = [[620, 8], [646, 11], [672, 9], [700, 13], [728, 10], [752, 12]];
      let bam = '', nodes = '', spurs = '';
      stalks.forEach(([x, w], i) => {
        const lean = (R() - 0.5) * 16;
        const fill = era === 2 ? P.bamboo : era === 3 ? 'url(#bambooG)' : i % 2 ? P.bamboo : mix(P.bamboo, '#2f4f20', 0.25);
        bam += `<path d="M${x} 480 L${f(x + lean)} 40 L${f(x + lean + w)} 40 L${x + w} 480Z" fill="${fill}" ${S(0.6)}/>`;
        if (era === 1) bam += `<path d="M${x + 2} 480 L${f(x + lean + 2)} 40" stroke="#a8c47a" stroke-width="1.4" opacity=".7"/>`;
        for (let y = 450; y > 50; y -= 36 + R() * 10) {
          const xx = x + (lean * (480 - y)) / 440;
          nodes += `M${f(xx - 1)} ${f(y)}h${w + 2}M${f(xx)} ${f(y + 2.5)}h${w}`;
          if (R() < 0.45) { const sd = R() < 0.5 ? -1 : 1; spurs += `M${f(sd < 0 ? xx : xx + w)} ${f(y)}l${f(sd * (10 + R() * 10))} ${f(-6 - R() * 8)}`; }
        }
      });
      // leaves: sprays of narrow blades fanned from a point
      let leaves = '';
      for (let i = 0; i < 26; i++) {
        const x = 600 + R() * 175, y = 60 + R() * 300;
        const base = (R() - 0.5) * 120 + (R() < 0.5 ? 160 : 20);
        const n = 3 + Math.floor(R() * 3);
        for (let j = 0; j < n; j++) {
          const a = base + (j - (n - 1) / 2) * 22 + (R() - 0.5) * 8, L = 20 + R() * 12;
          leaves += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})" d="M0 0 Q${f(L * 0.45)} -3.6 ${f(L)} 0 Q${f(L * 0.45)} 3.6 0 0Z"/>`;
        }
      }
      s += `<g id="bamboo">${bam}<path d="${nodes}" stroke="${P.bambooDark}" stroke-width="${era === 2 ? 1 : 1.4}" fill="none"/>
        <path d="${spurs}" stroke="${P.bambooDark}" stroke-width="1.2" fill="none"/>
        <g fill="${P.bLeaf}" ${era === 2 ? 'stroke="#777" stroke-width=".9"' : era === 1 ? 'stroke="#2a4718" stroke-width=".6"' : 'opacity=".9"'}>${leaves}</g></g>`;
    }

    // stone lantern (kasuga-style tōrō)
    {
      const lx = 330, ly = 478;
      const st = era === 3 ? 'url(#stoneG)' : P.stone;
      const SS = S(0.8);
      let L = '';
      L += `<path d="M${lx - 30} ${ly}h60l-5 -9h-50Z" fill="${P.stoneDark}" ${SS}/>`; // base
      L += `<path d="M${lx - 24} ${ly - 9}h48l-6 -6h-36Z" fill="${st}" ${SS}/>`;
      L += `<rect x="${lx - 7}" y="${ly - 62}" width="14" height="47" fill="${st}" ${SS}/>`; // pillar
      L += `<path d="M${lx - 9} ${ly - 42}h18M${lx - 9} ${ly - 39}h18" stroke="${P.stoneDark}" stroke-width="1"/>`;
      L += `<path d="M${lx - 24} ${ly - 62}h48l-5 -8h-38Z" fill="${st}" ${SS}/>`; // middle platform
      L += `<path d="M${lx - 20} ${ly - 70}q5 -4 10 0q5 -4 10 0q5 -4 10 0q5 -4 10 0" fill="none" stroke="${P.stoneDark}" stroke-width=".9"/>`;
      L += `<rect x="${lx - 16}" y="${ly - 98}" width="32" height="28" fill="${st}" ${SS}/>`; // fire box
      L += `<rect id="lanternWin" x="${lx - 8}" y="${ly - 93}" width="16" height="16" fill="${era === 2 ? '#111' : '#2a2a28'}"/>`;
      L += `<path d="M${lx + 9.5} ${ly - 92}a5 5 0 1 0 4 8a4 4 0 1 1 -4 -8Z" fill="${P.stoneDark}"/>`; // crescent moon carving
      L += `<path d="M${lx - 42} ${ly - 97} Q${lx - 30} ${ly - 101} ${lx - 18} ${ly - 112} L${lx} ${ly - 124} L${lx + 18} ${ly - 112} Q${lx + 30} ${ly - 101} ${lx + 42} ${ly - 97} Q${lx + 46} ${ly - 102} ${lx + 43} ${ly - 105} Q${lx + 40} ${ly - 99} ${lx + 34} ${ly - 101} Q${lx} ${ly - 106} ${lx - 34} ${ly - 101} Q${lx - 40} ${ly - 99} ${lx - 43} ${ly - 105} Q${lx - 46} ${ly - 102} ${lx - 42} ${ly - 97}Z" fill="${P.stoneDark}" ${SS}/>`; // roof with curled corners
      L += `<ellipse cx="${lx}" cy="${ly - 125}" rx="6" ry="2.5" fill="${st}" ${SS}/>`;
      L += `<path d="M${lx} ${ly - 140}q7 6 0 13q-7 -7 0 -13Z" fill="${st}" ${SS}/>`; // jewel
      if (era !== 2) {
        const R = rng(6);
        let lich = '';
        for (let i = 0; i < 18; i++) lich += `<circle cx="${f(lx - 22 + R() * 44)}" cy="${f(ly - 120 + R() * 116)}" r="${f(0.8 + R() * 1.6)}"/>`;
        L += `<g fill="${era === 1 ? '#6f8a4a' : '#7fa060'}" opacity=".55">${lich}</g>`;
        L += `<rect x="${lx + 2}" y="${ly - 62}" width="5" height="47" fill="#000" opacity=".15"/>`;
      }
      s += `<g id="lantern">${L}</g>`;
      s += `<circle id="lanternGlow" cx="${lx}" cy="${ly - 86}" r="${era === 3 ? 60 : 30}" fill="${era === 3 ? 'url(#lampGlow)' : era === 2 ? '#fff' : '#f6c75a'}" opacity="0" ${era === 1 ? 'style="mix-blend-mode:screen"' : ''}/>`;
    }

    // a small cartouche and seal printed on the sky, as a woodblock print would carry
    if (era === 1) {
      // (placed low on the left of the sky, so the zoomed-in camera never cuts it under the HUD)
      s += `<g transform="translate(268 188) scale(.82)">
        <rect width="26" height="104" fill="#f3e7c9" stroke="${P.line}" stroke-width="1"/>
        <rect x="2.5" y="2.5" width="21" height="99" fill="none" stroke="${P.line}" stroke-width=".6"/>
        <text x="13" y="10" font-family="'Shippori Mincho','Yu Mincho',serif" font-size="15" fill="#1f1712" writing-mode="vertical-rl" letter-spacing="2">大宮盆栽</text>
        <rect x="4" y="110" width="18" height="18" fill="#c23a28"/><text x="13" y="124" text-anchor="middle" font-family="'Shippori Mincho',serif" font-size="12" fill="#f4e4c8">春</text></g>`;
    }
    return s;
  }

  // ---------- the room ----------
  function room(era, P) {
    const S = (k) => strokeAttr(P, k);
    let s = '';
    const woodFill = era === 3 ? 'url(#woodV)' : P.wood;
    const grainCol = era === 2 ? '#9a9a9a' : era === 3 ? 'rgba(30,15,5,.28)' : '#3a2416';
    const R = rng(3);
    // wood grain streaks for a vertical member
    const vGrain = (x, y0, w, y1) => {
      let d = '';
      for (let i = 0; i < Math.max(2, w / 6); i++) {
        const gx = x + 3 + R() * (w - 6), a = y0 + R() * 60, b = Math.min(y1, a + 200 + R() * 500);
        d += `M${f(gx)} ${f(a)}C${f(gx + 2)} ${f(lerp(a, b, 0.3))} ${f(gx - 2)} ${f(lerp(a, b, 0.7))} ${f(gx + 1)} ${f(b)}`;
      }
      return `<path d="${d}" stroke="${grainCol}" stroke-width="${era === 2 ? 0.7 : 0.9}" fill="none" opacity="${era === 1 ? 0.6 : 1}"/>`;
    };
    const hGrain = (x0, y, x1, h, n) => {
      let d = '';
      for (let i = 0; i < n; i++) {
        const gy = y + 2 + R() * (h - 4), a = x0 + R() * (x1 - x0) * 0.6, L = Math.min(x1 - a - 2, 120 + R() * 300);
        d += `M${f(a)} ${f(gy)}q${f(L / 2)} ${f((R() - 0.5) * 4)} ${f(L)} 0`;
      }
      return `<path d="${d}" stroke="${grainCol}" stroke-width="${era === 2 ? 0.7 : 0.9}" fill="none" opacity="${era === 1 ? 0.6 : 1}"/>`;
    };

    // window light falling on the wall around the frame
    if (era === 3) s += `<ellipse cx="500" cy="270" rx="560" ry="300" fill="url(#wallLight)"/>`;

    // ceiling above the lintel (seen on tall screens)
    s += `<rect x="-2000" y="-1200" width="5000" height="1060" fill="${era === 2 ? '#fff' : era === 3 ? '#5a3c2c' : '#6a4630'}" ${S()}/>`;
    { let c = ''; for (let x = -600; x < 1600; x += 46) c += `<rect x="${x}" y="-1200" width="9" height="1060" fill="${era === 2 ? '#fff' : P.woodDark}" ${S(0.6)}/>`; s += c; }
    s += `<rect x="-2000" y="-152" width="5000" height="16" fill="${woodFill}" ${S()}/>`;

    // window frame (jambs + head) with the shoji tracks
    s += `<rect x="${WIN.x0 - 18}" y="${WIN.y0 - 20}" width="${WIN.x1 - WIN.x0 + 36}" height="22" fill="${woodFill}" ${S()}/>`;
    s += `<path d="M${WIN.x0 - 18} ${WIN.y0 - 6}H${WIN.x1 + 18}M${WIN.x0 - 18} ${WIN.y0 - 12}H${WIN.x1 + 18}" stroke="${era === 2 ? '#111' : P.woodDark}" stroke-width="${era === 2 ? 1 : 1.4}" opacity="${era === 3 ? 0.5 : 0.8}"/>`;
    s += hGrain(WIN.x0 - 18, WIN.y0 - 20, WIN.x1 + 18, 12, 4);
    s += `<rect x="${WIN.x0 - 18}" y="${WIN.y0}" width="18" height="${WIN.y1 - WIN.y0}" fill="${woodFill}" ${S()}/>`;
    s += `<rect x="${WIN.x1}" y="${WIN.y0}" width="18" height="${WIN.y1 - WIN.y0}" fill="${woodFill}" ${S()}/>`;
    s += vGrain(WIN.x0 - 18, WIN.y0, 18, WIN.y1) + vGrain(WIN.x1, WIN.y0, 18, WIN.y1);
    // inner shadow of the window reveal
    if (era !== 2) s += `<rect x="${WIN.x0}" y="${WIN.y0}" width="${WIN.x1 - WIN.x0}" height="10" fill="url(#revealShade)"/>`;
    else s += `<rect x="${WIN.x0}" y="${WIN.y0}" width="${WIN.x1 - WIN.x0}" height="6" fill="url(#hatch)" opacity=".6"/>`;

    // shoji panels slid to each side
    [[136, 262], [738, 864]].forEach(([a, b], side) => {
      const top = WIN.y0 - 2, H = WIN.y1 - WIN.y0 + 4;
      s += `<rect x="${a}" y="${top}" width="${b - a}" height="${H}" fill="${era === 3 ? 'url(#shojiG3)' : era === 1 ? 'url(#shojiG1)' : P.shoji}" ${era === 3 ? 'opacity=".95"' : ''} ${S()}/>`;
      // paper seams: shoji paper is pasted in horizontal strips
      let seams = '';
      for (let j = 1; j < 7; j++) seams += `M${a} ${f(top + (H * j) / 7 - 3)}H${b}`;
      if (era !== 2) s += `<path d="${seams}" stroke="${era === 1 ? '#d8c8a2' : '#eadfcc'}" stroke-width="2"/>`;
      let k = '';
      for (let i = 1; i < 4; i++) k += `M${f(a + ((b - a) * i) / 4)} ${WIN.y0}V${WIN.y1 - 30}`;
      for (let j = 1; j < 7; j++) k += `M${a} ${f(WIN.y0 + ((WIN.y1 - 30 - WIN.y0) * j) / 7)}H${b}`;
      s += `<path d="${k}" stroke="${P.kumiko}" stroke-width="${era === 2 ? 1.1 : 1.6}" fill="none" ${era === 3 ? 'opacity=".55"' : ''}/>`;
      if (era === 1) s += `<path d="${k}" stroke="#fff6e0" stroke-width=".6" fill="none" transform="translate(1.4 1.4)" opacity=".6"/>`;
      // a mended pane: a small paper cherry blossom pasted over a tear, as old houses do
      if (side === 0) {
        const cx = a + ((b - a) * 2.5) / 4, cy = WIN.y0 + ((WIN.y1 - 30 - WIN.y0) * 4.5) / 7;
        let petals = '';
        for (let p = 0; p < 5; p++) petals += `<ellipse cx="0" cy="-5.5" rx="3.6" ry="5.4" transform="rotate(${p * 72})"/>`;
        s += `<g transform="translate(${f(cx)} ${f(cy)})" fill="${era === 2 ? '#fff' : era === 3 ? '#fde8ec' : '#f6dcd2'}" stroke="${era === 2 ? '#555' : '#c89a8a'}" stroke-width=".7">${petals}<circle r="2" fill="${era === 2 ? '#fff' : '#e8b0a0'}"/></g>`;
      }
      // kickboard (koshi-ita)
      s += `<rect x="${a}" y="${WIN.y1 - 30}" width="${b - a}" height="34" fill="${woodFill}" ${S()}/>`;
      s += hGrain(a, WIN.y1 - 30, b, 34, 5);
      s += `<rect x="${a}" y="${top}" width="${b - a}" height="${H}" fill="none" stroke="${era === 2 ? '#111' : P.woodDark}" stroke-width="${era === 2 ? 2 : 7}"/>`;
      // finger pull
      const hx = side === 0 ? a + 14 : b - 14;
      s += `<rect x="${hx - 4}" y="${WIN.y0 + 200}" width="8" height="24" rx="3" fill="${era === 2 ? '#fff' : era === 3 ? '#2c2018' : '#2a1a10'}" stroke="${era === 2 ? '#111' : era === 3 ? '#c9a06a' : '#8a6a3a'}" stroke-width="1.2"/>`;
    });

    // posts (hashira) and lintel (nageshi), with decorative nail covers (kugikakushi)
    s += `<rect x="-2000" y="0" width="5000" height="26" fill="${woodFill}" ${S()}/>`;
    s += `<path d="M-2000 6H3000" stroke="${era === 2 ? '#111' : P.woodLight}" stroke-width="${era === 2 ? 1 : 2}" opacity="${era === 2 ? 1 : 0.5}"/>`;
    s += hGrain(-600, 0, 1600, 26, 14);
    s += `<rect x="-2000" y="26" width="5000" height="8" fill="#000" opacity="${era === 2 ? 0 : era === 1 ? 0.14 : 0.12}"/>`;
    [92, 882].forEach((x) => {
      s += `<rect x="${x}" y="-136" width="28" height="1800" fill="${woodFill}" ${S()}/>`;
      s += vGrain(x, -136, 28, SILL_Y + 30);
      if (era === 2) s += `<rect x="${x + 17}" y="26" width="10" height="1600" fill="#d8d8d8"/>`;
      else s += `<rect x="${x + 19}" y="26" width="9" height="1600" fill="#000" opacity="${era === 3 ? 0.18 : 0.22}"/>`;
      // nail cover: a six-petalled metal flower where post meets lintel
      let pet = '';
      for (let p = 0; p < 6; p++) pet += `<ellipse cx="0" cy="-4.2" rx="2.6" ry="4" transform="rotate(${p * 60})"/>`;
      s += `<g transform="translate(${x + 14} 13)" fill="${era === 2 ? '#fff' : era === 3 ? '#c9a060' : '#a8843a'}" stroke="${era === 2 ? '#111' : '#3a2810'}" stroke-width=".7">${pet}<circle r="2" fill="${era === 2 ? '#111' : '#5a4018'}"/></g>`;
    });

    // hanging scroll (kakejiku) — right of window, fully mounted
    const sx = 940;
    const mount = era === 1 ? '#5a6a4a' : era === 2 ? '#bdbdbd' : '#3c4a6a';
    const brocade = era === 1 ? '#b8923e' : era === 2 ? '#fff' : '#c9a86a';
    s += `<g id="scroll">
      <path d="M${sx + 70} 34 L${sx + 40} 54 M${sx + 70} 34 L${sx + 100} 54" stroke="${era === 2 ? '#111' : '#4a3a2a'}" stroke-width="1.5"/>
      <circle cx="${sx + 70}" cy="34" r="2.5" fill="${era === 2 ? '#111' : '#3a2a1a'}"/>
      <rect x="${sx + 34}" y="52" width="72" height="8" rx="3" fill="${era === 2 ? '#111' : P.woodDark}"/>
      <rect x="${sx + 30}" y="60" width="80" height="330" fill="${mount}" ${S()}/>
      ${era !== 2 ? `<rect x="${sx + 30}" y="60" width="80" height="330" fill="url(#brocade)" opacity=".5"/>` : ''}
      <rect x="${sx + 47}" y="60" width="5" height="70" fill="${brocade}" ${S(0.4)}/><rect x="${sx + 88}" y="60" width="5" height="70" fill="${brocade}" ${S(0.4)}/>
      <rect x="${sx + 36}" y="80" width="68" height="284" fill="${era === 2 ? '#fff' : era === 3 ? '#e8dcc4' : '#d9c79c'}" ${S(0.5)}/>
      <rect x="${sx + 40}" y="80" width="60" height="5" fill="${brocade}"/><rect x="${sx + 40}" y="359" width="60" height="5" fill="${brocade}"/>
      <rect x="${sx + 40}" y="85" width="60" height="274" fill="${era === 3 ? '#f8f2e8' : P.shoji}" ${S(0.4)}/>
      <text x="${sx + 70}" y="104" font-family="'Shippori Mincho','Yu Mincho',serif" font-size="30" fill="${era === 3 ? '#2a2d40' : '#1a1410'}" writing-mode="vertical-rl" text-anchor="start" letter-spacing="8">一期一会</text>
      <rect x="${sx + 78}" y="330" width="10" height="10" fill="#c23a28"/><rect x="${sx + 78}" y="316" width="10" height="10" fill="none" stroke="#c23a28" stroke-width="1.4"/>
      <rect x="${sx + 26}" y="388" width="88" height="10" rx="5" fill="${era === 2 ? '#111' : P.woodDark}"/>
      <circle cx="${sx + 24}" cy="393" r="5.5" fill="${era === 2 ? '#fff' : era === 3 ? '#e8d8b8' : '#e6d6b0'}" ${S(0.6)}/><circle cx="${sx + 116}" cy="393" r="5.5" fill="${era === 2 ? '#fff' : era === 3 ? '#e8d8b8' : '#e6d6b0'}" ${S(0.6)}/>
      ${era !== 2 ? `<path d="M${sx + 110} 64V388" stroke="#000" stroke-width="5" opacity=".14"/>` : ''}
    </g>`;

    // bamboo flower vase hung on the post, with a single camellia
    {
      const vx = 896, vy = 230;
      const bam = era === 2 ? '#fff' : era === 3 ? '#c9b06a' : '#b89a52';
      s += `<g>
        <path d="M${vx} ${vy - 46}V${vy - 30}" stroke="${era === 2 ? '#111' : '#3a2a1a'}" stroke-width="1"/>
        <path d="M${vx - 6} ${vy - 30} q-4 -16 -14 -26 M${vx + 2} ${vy - 30} q10 -20 24 -24" stroke="${era === 2 ? '#111' : '#3a2a18'}" stroke-width="1.6" fill="none"/>
        <path d="M${vx - 20} ${vy - 56} q-8 -2 -10 6 q8 2 10 -6Z M${vx + 26} ${vy - 54} q6 -6 12 -2 q-6 6 -12 2Z M${vx - 8} ${vy - 44} q-10 0 -12 8 q10 0 12 -8Z" fill="${era === 2 ? '#fff' : era === 3 ? '#2f6a44' : '#2f5532'}" stroke="${era === 2 ? '#111' : '#1c2e1c'}" stroke-width=".7"/>
        <g transform="translate(${vx + 6} ${vy - 40})">${Array.from({ length: 5 }, (_, i) => `<ellipse cx="0" cy="-5" rx="4.6" ry="5.6" transform="rotate(${i * 72})" fill="${era === 2 ? '#fff' : era === 3 ? '#e8384a' : '#c23a28'}" stroke="${era === 2 ? '#111' : '#5a1810'}" stroke-width=".7"/>`).join('')}<circle r="2.8" fill="${era === 2 ? '#111' : '#f0c040'}"/></g>
        <rect x="${vx - 9}" y="${vy - 32}" width="18" height="62" rx="3" fill="${bam}" ${S(0.7)}/>
        <path d="M${vx - 9} ${vy - 4}h18M${vx - 9} ${vy - 1}h18" stroke="${era === 2 ? '#111' : '#6a5226'}" stroke-width="1"/>
        <ellipse cx="${vx}" cy="${vy - 32}" rx="9" ry="2.5" fill="${era === 2 ? '#111' : '#3a2a12'}"/>
        ${era !== 2 ? `<rect x="${vx + 3}" y="${vy - 30}" width="5" height="58" fill="#000" opacity=".15"/>` : ''}
      </g>`;
    }

    // left: a sliding shoji door
    s += `<rect x="-420" y="34" width="512" height="1600" fill="${era === 3 ? 'url(#shojiG3)' : era === 1 ? 'url(#shojiG1)' : P.shoji}" ${S()}/>`;
    let k2 = '';
    for (let x = -380; x < 92; x += 46) k2 += `M${x} 34V1600`;
    for (let y = 80; y < 1600; y += 62) k2 += `M-420 ${y}H92`;
    s += `<path d="${k2}" stroke="${P.kumiko}" stroke-width="${era === 2 ? 1.1 : 1.6}" fill="none" opacity="${era === 3 ? 0.4 : 0.9}"/>`;
    s += `<rect x="72" y="34" width="20" height="1600" fill="${woodFill}" ${S()}/>`;
    s += `<g transform="translate(56 300)"><ellipse rx="8" ry="11" fill="${era === 2 ? '#fff' : '#2a1a10'}" stroke="${era === 2 ? '#111' : '#a8843a'}" stroke-width="2"/><ellipse rx="4" ry="6" fill="${era === 2 ? '#ddd' : '#140c06'}"/></g>`;

    // sill: a thick board with grain, a rounded front edge and end grain
    s += `<path d="M120 ${SILL_Y - 18} H880 L896 ${SILL_Y + 2} H104Z" fill="${era === 3 ? 'url(#sillTopG)' : P.sillTop}" ${S()}/>`;
    s += `<rect x="100" y="${SILL_Y + 2}" width="800" height="24" fill="${era === 3 ? 'url(#sillG)' : P.sill}" ${S()}/>`;
    s += `<path d="M104 ${SILL_Y + 4}H896" stroke="${era === 2 ? '#fff' : P.sillTop}" stroke-width="2" opacity="${era === 2 ? 1 : 0.6}"/>`;
    let grain = '';
    for (let i = 0; i < 12; i++) { const y = SILL_Y - 15 + i * 1.4; const x = 130 + R() * 500; grain += `M${f(x)} ${f(y)}q60 ${f((R() - 0.5) * 3)} ${f(120 + R() * 140)} 0`; }
    for (let i = 0; i < 7; i++) { const y = SILL_Y + 7 + i * 2.8; const x = 110 + R() * 400; grain += `M${f(x)} ${f(y)}q80 ${f((R() - 0.5) * 3)} ${f(160 + R() * 220)} 0`; }
    // a knot with grain flowing around it
    grain += `M640 ${SILL_Y + 14}m-7 0a7 3 0 1 0 14 0a7 3 0 1 0 -14 0M620 ${SILL_Y + 10}q20 -6 40 0M616 ${SILL_Y + 19}q24 6 48 0`;
    s += `<path d="${grain}" stroke="${P.grain}" stroke-width="${era === 2 ? 0.8 : 1}" fill="none" opacity="${era === 3 ? 0.35 : 0.7}"/>`;
    if (era !== 2) s += `<rect x="100" y="${SILL_Y - 18}" width="800" height="44" fill="#000" filter="url(#woodfx)" opacity="${era === 1 ? 0.35 : 0.2}"/>`;
    [[100, 1], [900, -1]].forEach(([x, d]) => (s += `<ellipse cx="${x + d * 3}" cy="${SILL_Y + 14}" rx="2.5" ry="9" fill="none" stroke="${P.grain}" stroke-width=".8" opacity=".6"/>`));

    // wainscot below: a top rail and framed panels, in shadow under the sill
    const low = era === 2 ? '#e6e6e6' : era === 3 ? 'url(#lowG)' : P.woodDark;
    s += `<rect x="-2000" y="${SILL_Y + 26}" width="5000" height="1400" fill="${low}" ${S()}/>`;
    s += `<rect x="-2000" y="${SILL_Y + 26}" width="5000" height="16" fill="${era === 2 ? '#fff' : era === 3 ? '#6b4632' : '#4e3020'}" ${S(0.8)}/>`;
    for (let x = -560; x < 1600; x += 120) {
      s += `<rect x="${x}" y="${SILL_Y + 42}" width="12" height="1400" fill="${era === 2 ? '#fff' : era === 3 ? 'rgba(255,220,180,.08)' : '#2c1a10'}" ${era === 2 ? 'stroke="#b5b5b5" stroke-width="1.2"' : ''}/>`;
      s += `<rect x="${x + 18}" y="${SILL_Y + 50}" width="96" height="1400" fill="none" stroke="${era === 2 ? '#c8c8c8' : era === 3 ? 'rgba(0,0,0,.2)' : '#24150e'}" stroke-width="1.2"/>`;
      if (era === 1) {
        let g = '';
        for (let i = 0; i < 4; i++) { const gx = x + 28 + i * 22 + R() * 6; g += `M${f(gx)} ${SILL_Y + 56}c-4 40 6 80 0 140c-5 50 4 90 0 160`; }
        s += `<path d="${g}" stroke="#55361f" stroke-width="1" fill="none" opacity=".6"/>`;
      }
    }
    if (era === 2) s += `<rect x="-2000" y="${SILL_Y + 26}" width="5000" height="34" fill="url(#hatch)" opacity=".5"/>`;
    else s += `<rect x="-2000" y="${SILL_Y + 26}" width="5000" height="60" fill="url(#underSill)"/>`;

    // a folded hand towel (tenugui) printed with a pattern, with the shears on it
    {
      const tx = 168, ty = SILL_Y - 13;
      const cloth = era === 2 ? '#fff' : era === 3 ? '#3a4f86' : '#2d4a7a';
      s += `<g transform="translate(${tx} ${ty})">
        <path d="M0 0 L78 -2 L84 8 L6 10Z" fill="${cloth}" ${S(0.6)}/>
        <path d="M0 0 L78 -2 L84 8 L6 10Z" fill="${era === 2 ? 'url(#hatch)' : 'url(#asanoha)'}" opacity="${era === 2 ? 0.25 : 0.9}"/>
        <path d="M6 10 L84 8 L84 11 L6 13Z" fill="${era === 2 ? '#ddd' : mix(era === 3 ? '#3a4f86' : '#2d4a7a', '#000', 0.35)}" ${S(0.4)}/>
      </g>`;
    }
    // bonsai shears (large finger loops, short blades)
    const tc = era === 2 ? '#111' : era === 3 ? '#2a2a35' : '#2a2420';
    s += `<g transform="translate(212 ${SILL_Y - 12}) rotate(-6)" fill="none" stroke="${tc}" stroke-width="3" stroke-linecap="round">
      <ellipse cx="-18" cy="-4" rx="10" ry="6.5"/><ellipse cx="-18" cy="6" rx="10" ry="6.5"/>
      <path d="M-8 -2 L34 3 M-8 4 L34 1" stroke-width="3.4"/><circle cx="6" cy="1.6" r="1.6" fill="${era === 2 ? '#fff' : '#9a8a70'}" stroke-width="1"/>
      ${era !== 2 ? `<path d="M10 0.5L32 2.4" stroke="#c8c0b0" stroke-width="1" opacity=".7"/>` : ''}</g>`;
    return s;
  }

  // ---------- watering can (jōro): copper body, long spout, sprinkler rose ----------
  const ROSE = [136, -100]; // centre of the rose, in the can's own coordinates (origin = bottom of the body)
  const SPOUT_ANG = -38.7; // spout direction, degrees
  function wateringCan(era) {
    const c = era === 2 ? '#fff' : era === 3 ? 'url(#canG)' : '#b0683a';
    const cflat = era === 2 ? '#fff' : era === 3 ? '#c7814c' : '#b0683a';
    const cd = era === 2 ? '#c4c4c4' : era === 3 ? '#7a3e1e' : '#7a4224';
    const cl = era === 2 ? '#fff' : era === 3 ? '#ffd6a8' : '#e0a26c';
    const l = era === 2 ? '#111' : era === 1 ? '#24170f' : 'rgba(70,30,10,.6)';
    const lw = era === 2 ? 1.8 : era === 1 ? 1.4 : 0.9;
    const S = `stroke="${l}" stroke-width="${lw}" stroke-linejoin="round"`;
    const tube = (d, w) => `<path d="${d}" fill="none" stroke="${l}" stroke-width="${w + lw * 2}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${cflat}" stroke-width="${w}" stroke-linecap="round"/>`;
    let s = '<g class="can">';
    // rear handle
    s += tube('M-32 -58C-58 -56 -60 -18 -33 -13', 6);
    // spout (tapered tube) and its brace
    const spout = BD.util.ribbon([[26, -16], [60, -43], [94, -70], [126, -93.5]], [12, 8.5, 6.5, 5.5]).d;
    s += `<path d="${spout}" fill="${cflat}" ${S}/>`;
    if (era !== 2) s += `<path d="M38 -30L118 -92" stroke="${cl}" stroke-width="1.6" opacity=".7" stroke-linecap="round"/>`;
    s += `<path d="M30 -50L66 -48" stroke="${l}" stroke-width="${4 + lw * 2}" stroke-linecap="round"/><path d="M30 -50L66 -48" stroke="${cd}" stroke-width="4" stroke-linecap="round"/>`;
    // rose: a flared cone and a perforated disc, at right angles to the spout
    s += `<g transform="translate(${ROSE[0]} ${ROSE[1]}) rotate(${SPOUT_ANG})">
      <path d="M-15 -3.2L-3 -10L-3 10L-15 3.2Z" fill="${cflat}" ${S}/>
      <ellipse cx="-1" cy="0" rx="4.5" ry="13" fill="${cd}" ${S}/>
      <ellipse cx="1" cy="0" rx="2.8" ry="11.2" fill="${era === 2 ? '#fff' : cl}" ${S}/>
      ${[-8.4, -5.6, -2.8, 0, 2.8, 5.6, 8.4].map((y) => `<circle cx="1.3" cy="${y}" r=".75" fill="${era === 2 ? '#111' : '#4a2410'}"/>`).join('')}
    </g>`;
    // body
    const body = 'M-34 -2Q-39 -34 -31 -66L31 -66Q39 -34 34 -2Q0 3 -34 -2Z';
    s += `<path d="${body}" fill="${c}" ${S}/>`;
    // form: shadow side, highlight streak, hammered dents
    s += `<path d="M13 -65Q22 -34 17 -1Q27 0 34 -2Q39 -34 31 -66Z" fill="${era === 2 ? '#000' : cd}" opacity="${era === 2 ? 0.13 : 0.55}"/>`;
    if (era === 2) {
      let h = '';
      for (let y = -60; y < -6; y += 5) h += `M20 ${y}l10 -4`;
      s += `<path d="${h}" stroke="#111" stroke-width=".8"/>`;
    } else {
      s += `<path d="M-23 -60Q-28 -34 -24 -8" stroke="${era === 3 ? '#fff' : cl}" stroke-width="4" opacity="${era === 3 ? 0.65 : 0.7}" fill="none" stroke-linecap="round"/>`;
      let dents = '';
      const R = BD.util.rng(5);
      for (let k = 0; k < 22; k++) { const x = -26 + R() * 50, y = -60 + R() * 52; dents += `M${f(x)} ${f(y)}a3 2 0 0 1 5 0`; }
      s += `<path d="${dents}" stroke="${era === 3 ? '#fff' : cd}" stroke-width=".8" fill="none" opacity="${era === 3 ? 0.3 : 0.55}"/>`;
    }
    // rolled seams with rivets
    [-10, -57].forEach((y) => {
      s += `<path d="M${y < -30 ? -32 : -35} ${y}Q0 ${y + 4} ${y < -30 ? 32 : 35} ${y}" fill="none" stroke="${l}" stroke-width="${lw * 0.8}"/>`;
      for (let x = -26; x <= 26; x += 13) s += `<circle cx="${x}" cy="${f(y + 1.6 - Math.abs(x) * 0.02)}" r="1.3" fill="${era === 2 ? '#111' : cd}"/>`;
    });
    // opening
    s += `<ellipse cx="0" cy="-66" rx="31" ry="6" fill="${era === 2 ? '#fff' : cd}" ${S}/><ellipse cx="0" cy="-65.5" rx="26" ry="4" fill="${era === 2 ? '#111' : '#2a160c'}"/>`;
    // top handle
    s += tube('M-22 -66C-20 -96 18 -98 20 -66', 5);
    s += '</g>';
    return s;
  }

  // The can held over the pot by its top handle. At rest (tilt 0) the spout points gently forward
  // over the soil; while pouring (tilt 1) it tips around the hand and the rose sits just above the
  // soil, so the shower lands in the pot. The game animates tilt between the two.
  const HANDLE = [0, -88]; // where the hand holds the can, in the can's own coordinates
  const TILT_REST = 8, TILT_POUR = 55;
  const rot = (p, a) => { const r = (a * Math.PI) / 180; return [p[0] * Math.cos(r) - p[1] * Math.sin(r), p[0] * Math.sin(r) + p[1] * Math.cos(r)]; };
  function canPose(roseX, soilY, K) {
    // place the hand so that, fully tipped, the rose is 30 units above the soil at roseX
    const r = rot([(ROSE[0] - HANDLE[0]) * K, (ROSE[1] - HANDLE[1]) * K], TILT_POUR);
    const hx = roseX - r[0], hy = soilY - 30 - r[1];
    return (tilt) => `translate(${f(hx)} ${f(hy)}) rotate(${f(lerp(TILT_REST, TILT_POUR, tilt))}) scale(${f(K * 100) / 100}) translate(${-HANDLE[0]} ${-HANDLE[1]})`;
  }
  function pourMarkup(era, roseX, soilY, K) {
    const pose = canPose(roseX, soilY, K);
    const rose = [roseX, soilY - 30];
    const a = ((SPOUT_ANG + TILT_POUR) * Math.PI) / 180, dir = [Math.cos(a), Math.sin(a)], perp = [-Math.sin(a), Math.cos(a)];
    const col = era === 2 ? '#444' : era === 3 ? '#c4f8ff' : '#6f9fd8';
    let st = '';
    for (let i = -3; i <= 3; i++) {
      // each jet leaves the rose along the spout, then falls to the soil
      const sx = rose[0] + perp[0] * i * 2.6 * K + dir[0] * 4 * K, sy = rose[1] + perp[1] * i * 2.6 * K + dir[1] * 4 * K;
      const ex = sx + 12 + i * 2.2, ey = soilY - 1;
      const cx = sx + dir[0] * 12, cy = sy + dir[1] * 12;
      st += `<path d="M${f(sx)} ${f(sy)}Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}" stroke-dasharray="${5 + (i & 1) * 3} 4"><animate attributeName="stroke-dashoffset" from="${i * 3}" to="${i * 3 - 18}" dur="${0.34 + (i & 1) * 0.08}s" repeatCount="indefinite"/></path>`;
    }
    let splash = '';
    for (let i = 0; i < 6; i++) {
      const x = rose[0] + 12 + (i - 2.5) * 4;
      const dur = 0.5 + (i % 3) * 0.12;
      splash += `<circle cx="${f(x)}" cy="${soilY - 2}" r="1.3" fill="${col}"><animate attributeName="cy" values="${soilY - 2};${soilY - 8 - (i % 3) * 2};${soilY - 2}" dur="${dur}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0" dur="${dur}s" repeatCount="indefinite"/></circle>`;
    }
    return {
      pose,
      svg: `<g id="pourCan" transform="${pose(0)}">${wateringCan(era)}</g>
      <g id="stream" opacity="0"><g fill="none" stroke="${col}" stroke-width="${era === 2 ? 1 : 1.3}" stroke-linecap="round" ${era === 3 ? 'filter="url(#glow)"' : ''}>${st}</g>${splash}</g>`,
    };
  }

  // =====================================================================================
  // Era 3 · Light & Pixels — the room becomes an immersive digital artwork: a dark space
  // whose architecture is traced in light, a window that is a living projection, light
  // flowers that bloom and scatter, and a still, dark water floor.
  // =====================================================================================
  const NEON = { cyan: '#8fe7ff', violet: '#b28bff', pink: '#ff8fc8', gold: '#ffd38f', mint: '#8fffd0' };
  const NEONS = [NEON.cyan, NEON.violet, NEON.pink, NEON.gold, NEON.mint];

  // A light flower that slowly blooms, holds, and scatters (each on its own clock).
  function lightFlower(x, y, r, col, R, opts) {
    opts = opts || {};
    const n = opts.petals || 5;
    const dur = f(7 + R() * 9), begin = f(-R() * 16);
    let petals = '';
    for (let i = 0; i < n; i++) {
      petals += `<path transform="rotate(${f((360 / n) * i)})" d="M0 0C${f(-r * 0.55)} ${f(-r * 0.35)} ${f(-r * 0.45)} ${f(-r * 1.05)} 0 ${f(-r)}C${f(r * 0.45)} ${f(-r * 1.05)} ${f(r * 0.55)} ${f(-r * 0.35)} 0 0Z"/>`;
    }
    const still = opts.still;
    const anim = still ? '' : `<animate attributeName="opacity" values="0;.95;.95;0" keyTimes="0;.3;.75;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>
      <animateTransform attributeName="transform" type="scale" additive="sum" values=".3;1;1.08;1.4" keyTimes="0;.3;.75;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`;
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(R() * 72)})" opacity="${still ? 0.9 : 0}">${anim}
      <g fill="${col}" fill-opacity=".22" stroke="${col}" stroke-width="1.1">${petals}</g>
      <circle r="${f(r * 0.18)}" fill="#fff"/>
      ${Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return `<circle cx="${f(Math.cos(a) * r * 0.32)}" cy="${f(Math.sin(a) * r * 0.32)}" r="1" fill="#fff"/>`; }).join('')}</g>`;
  }

  function view3() {
    const X0 = WIN.x0 - 20, Y0 = WIN.y0 - 20, VW = WIN.x1 - WIN.x0 + 40, VH = WIN.y1 - WIN.y0 + 40;
    let s = `<rect x="${X0}" y="${Y0}" width="${VW}" height="${VH}" fill="url(#skyG)"/>`;
    // fine pixel grid: the projection's own surface
    s += `<rect x="${X0}" y="${Y0}" width="${VW}" height="${VH}" fill="url(#pix)" opacity=".35"/>`;
    // stars, brighter at night
    {
      const R = rng(4);
      s += `<g id="stars" opacity="0">${Array.from({ length: 60 }, () => `<circle cx="${f(WIN.x0 + R() * 520)}" cy="${f(WIN.y0 + R() * 240)}" r="${f(0.5 + R() * 1.2)}" fill="#fff"/>`).join('')}</g>`;
    }
    // sun: a white disc inside rings of light
    s += `<g id="sun"><circle r="80" fill="url(#sunGlow)"/><circle r="40" fill="none" stroke="#fff" stroke-width=".8" opacity=".5"/><circle r="52" fill="none" stroke="#fff" stroke-width=".5" opacity=".3" stroke-dasharray="2 5"/><circle r="22" fill="#fffaf0"/></g>`;

    // the ensō: a single brush circle, drawn in light
    {
      const cx = 520, cy = 168, r = 62, pts = [];
      for (let i = 0; i <= 28; i++) { const a = -1.2 + (i / 28) * Math.PI * 1.86; pts.push([cx + Math.cos(a) * r * (1 + Math.sin(i * 0.9) * 0.015), cy + Math.sin(a) * r]); }
      const ws = pts.map((_, i) => 1 + 9 * Math.sin((i / 28) * Math.PI * 0.95 + 0.15));
      s += `<g filter="url(#glow3)"><path d="${ribbon(pts, ws).d}" fill="url(#ensoG)" opacity=".9"><animate attributeName="opacity" values=".55;.95;.55" dur="9s" repeatCount="indefinite"/></path></g>`;
      // dry-brush split along the stroke
      s += `<path d="${smooth(pts.slice(3, 22).map(([x, y]) => [cx + (x - cx) * 1.05, cy + (y - cy) * 1.05]), false)}" stroke="#fff" stroke-width=".7" fill="none" opacity=".45"/>`;
    }

    // far ridges as single lines of light
    const far1 = ridgePts(200, 800, 16, (x) => 318 + 16 * Math.sin(x / 47) + 10 * Math.sin(x / 17 + 2));
    const far2 = ridgePts(200, 800, 14, (x) => 342 + 12 * Math.sin(x / 39 + 1) + 7 * Math.sin(x / 13));
    s += `<path d="${smooth(far1, false)}L800 480L200 480Z" fill="#1a1450" opacity=".5"/>`;
    s += `<path d="${smooth(far1, false)}" stroke="${NEON.violet}" stroke-width="1" fill="none" opacity=".7"/>`;

    // the mountain, drawn as contour lines of light (a topographic map come alive)
    const mtn = 'M180 372 C260 320 330 250 372 208 C384 196 398 196 410 208 C452 250 540 320 660 372 Z';
    s += `<path id="mtn" d="${mtn}" fill="url(#mtnG)" opacity=".55"/>`;
    {
      let c = '';
      for (let y = 206; y < 372; y += 6) {
        let d = '';
        for (let x = 180; x <= 660; x += 12) d += `${x === 180 ? 'M' : 'L'}${x} ${f(y + Math.sin(x / 30 + y / 9) * 1.6)}`;
        c += `<path d="${d}"/>`;
      }
      s += `<g clip-path="url(#mtnClip)" stroke="url(#contourG)" stroke-width=".9" fill="none">${c}</g>`;
      s += `<path d="${mtn}" fill="none" stroke="#fff" stroke-width="1.4" opacity=".85" filter="url(#glow3)"/>`;
      s += `<path d="M352 228 C362 216 368 210 372 208 C384 196 398 196 410 208 C418 215 426 224 434 232 L420 238 L410 228 L398 244 L388 230 L376 246 L366 234Z" fill="#fff" opacity=".9" filter="url(#glow3)"/>`;
      // streams of light running down the slopes
      const R = rng(9);
      let st = '';
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const sx = 368 + t * 50, ex = 250 + t * 360 + (R() - 0.5) * 20;
        const pts = [[sx, 222], [lerp(sx, ex, 0.4) + (R() - 0.5) * 12, 270], [lerp(sx, ex, 0.75) + (R() - 0.5) * 12, 320], [ex, 372]];
        const dur = f(2.5 + R() * 3);
        st += `<path d="${smooth(pts, false)}" stroke-dasharray="${f(4 + R() * 10)} ${f(14 + R() * 20)}"><animate attributeName="stroke-dashoffset" from="0" to="-120" dur="${dur}s" repeatCount="indefinite"/></path>`;
      }
      s += `<g stroke="#e8fbff" stroke-width="1.3" fill="none" stroke-linecap="round" opacity=".8">${st}</g>`;
    }
    s += `<path d="${smooth(far2, false)}L800 480L200 480Z" fill="#120c38" opacity=".75"/>`;
    s += `<path d="${smooth(far2, false)}" stroke="${NEON.cyan}" stroke-width="1.2" fill="none" opacity=".8"/>`;

    // a flock of light birds sweeping along a curve
    {
      const R = rng(33);
      let b = '';
      for (let i = 0; i < 14; i++) {
        const t = i / 13, x = 450 + t * 200, y = 250 - Math.sin(t * Math.PI) * 60 + (R() - 0.5) * 14;
        b += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(-20 + t * 30)})" d="M-6 0Q-2 -3 0 0Q2 -3 6 0"/>`;
      }
      s += `<g stroke="#fff" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".75"><animateTransform attributeName="transform" type="translate" values="0 0;8 -4;0 0" dur="6s" repeatCount="indefinite"/>${b}</g>`;
    }

    // ground: a field of light with flowers opening over it
    s += `<path d="M200 404 C300 396 420 398 520 402 C620 406 700 398 800 402 V480 H200Z" fill="url(#field3)"/>`;
    s += `<path d="M200 404 C300 396 420 398 520 402 C620 406 700 398 800 402" stroke="${NEON.mint}" stroke-width="1.2" fill="none" opacity=".8" filter="url(#glow3)"/>`;
    {
      const R = rng(61);
      let fl = '';
      for (let i = 0; i < 22; i++) fl += lightFlower(250 + R() * 500, 380 + R() * 90, 6 + R() * 12, NEONS[i % NEONS.length], R);
      for (let i = 0; i < 8; i++) fl += lightFlower(270 + R() * 460, 110 + R() * 200, 8 + R() * 10, NEONS[(i + 2) % NEONS.length], R);
      s += `<g>${fl}</g>`;
    }

    // bamboo as columns of light
    {
      const R = rng(21);
      let bm = '';
      [[668, 5], [694, 7], [722, 6], [748, 8]].forEach(([x, w]) => {
        bm += `<rect x="${x}" y="40" width="${w}" height="440" fill="url(#bambooL)"/>`;
        for (let y = 450; y > 60; y -= 38 + R() * 10) bm += `<rect x="${x - 1.5}" y="${f(y)}" width="${w + 3}" height="1.6" fill="#fff" opacity=".9"/>`;
      });
      let lv = '';
      for (let i = 0; i < 30; i++) {
        const x = 650 + R() * 120, y = 60 + R() * 300, a = (R() < 0.5 ? 160 : 20) + (R() - 0.5) * 60, L = 16 + R() * 10;
        lv += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})" d="M0 0 Q${f(L * 0.45)} -3 ${f(L)} 0 Q${f(L * 0.45)} 3 0 0Z"/>`;
      }
      s += `<g id="bamboo" opacity=".85">${bm}<g fill="${NEON.mint}" fill-opacity=".25" stroke="${NEON.mint}" stroke-width=".7">${lv}</g></g>`;
    }

    // the stone lantern, traced in warm light
    {
      const lx = 330, ly = 478;
      s += `<g id="lantern" fill="#0d0a22" stroke="${NEON.gold}" stroke-width="1.1" stroke-linejoin="round" filter="url(#glow3)">
        <path d="M${lx - 28} ${ly}h56l-5 -9h-46Z"/><rect x="${lx - 7}" y="${ly - 62}" width="14" height="53"/>
        <path d="M${lx - 24} ${ly - 62}h48l-5 -8h-38Z"/><rect x="${lx - 16}" y="${ly - 98}" width="32" height="28"/>
        <path d="M${lx - 42} ${ly - 97} Q${lx - 30} ${ly - 101} ${lx - 18} ${ly - 112} L${lx} ${ly - 124} L${lx + 18} ${ly - 112} Q${lx + 30} ${ly - 101} ${lx + 42} ${ly - 97} Q${lx} ${ly - 104} ${lx - 42} ${ly - 97}Z"/>
        <path d="M${lx} ${ly - 140}q7 6 0 13q-7 -7 0 -13Z"/></g>`;
      s += `<rect id="lanternWin" x="${lx - 8}" y="${ly - 93}" width="16" height="16" fill="#ffd26a" opacity=".9"/>`;
      s += `<circle id="lanternGlow" cx="${lx}" cy="${ly - 86}" r="60" fill="url(#lampGlow)" opacity=".4"/>`;
    }
    return s;
  }

  function wall3() {
    let s = '';
    // wall: deep night, with slow drifting light flowers projected onto it
    s += `<rect x="-2000" y="-1200" width="5000" height="${1200 + SILL_Y + 26}" fill="url(#wall3)"/>`;
    s += `<rect x="-2000" y="-1200" width="5000" height="${1200 + SILL_Y + 26}" fill="url(#pix)" opacity=".18"/>`;
    {
      const R = rng(71);
      let fl = '';
      for (let i = 0; i < 26; i++) {
        let x = -500 + R() * 2000;
        const y = -200 + R() * 680;
        if (x > 200 && x < 800 && y > 30) x += x < 500 ? -340 : 340; // keep the window clear
        fl += lightFlower(x, y, 10 + R() * 22, NEONS[i % NEONS.length], R);
      }
      s += `<g opacity=".8"><animateTransform attributeName="transform" type="translate" values="0 0;0 -14;0 0" dur="20s" repeatCount="indefinite"/>${fl}</g>`;
    }

    return s;
  }

  function room3() {
    let s = '';
    const line = (d, col, w, o) => `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" opacity="${o == null ? 1 : o}" stroke-linecap="round"/>`;
    // the architecture, traced in light (projection-mapped onto a dark room)
    const frame = (x, y, w, h, col) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0b0920" fill-opacity=".85" stroke="${col}" stroke-width="1.2"/>`;
    s += `<g filter="url(#glow3)">`;
    s += frame(-2000, 0, 5000, 26, NEON.violet);
    s += frame(92, 0, 28, 1600, NEON.violet) + frame(882, 0, 28, 1600, NEON.violet);
    s += frame(WIN.x0 - 18, WIN.y0 - 20, WIN.x1 - WIN.x0 + 36, 22, NEON.cyan);
    s += frame(WIN.x0 - 18, WIN.y0, 18, WIN.y1 - WIN.y0, NEON.cyan) + frame(WIN.x1, WIN.y0, 18, WIN.y1 - WIN.y0, NEON.cyan);
    s += `</g>`;
    // pulses of light travelling along the lintel and down the posts
    s += `<path d="M-600 13H1600" stroke="#fff" stroke-width="2" stroke-dasharray="60 900" opacity=".8"><animate attributeName="stroke-dashoffset" from="0" to="-960" dur="7s" repeatCount="indefinite"/></path>`;
    [106, 896].forEach((x, i) => (s += `<path d="M${x} 26V${SILL_Y + 30}" stroke="#fff" stroke-width="1.6" stroke-dasharray="40 600" opacity=".7"><animate attributeName="stroke-dashoffset" from="${i * 300}" to="${i * 300 - 640}" dur="5s" repeatCount="indefinite"/></path>`));

    // shoji panels: frosted glass with a grid of light
    [[136, 262], [738, 864]].forEach(([a, b]) => {
      const top = WIN.y0 - 2, H = WIN.y1 - WIN.y0 + 4;
      s += `<rect x="${a}" y="${top}" width="${b - a}" height="${H}" fill="url(#glass3)" stroke="${NEON.cyan}" stroke-width="1.2"/>`;
      let k = '';
      for (let i = 1; i < 4; i++) k += `M${f(a + ((b - a) * i) / 4)} ${WIN.y0}V${WIN.y1}`;
      for (let j = 1; j < 7; j++) k += `M${a} ${f(WIN.y0 + ((WIN.y1 - WIN.y0) * j) / 7)}H${b}`;
      s += line(k, NEON.cyan, 0.8, 0.45);
    });
    // left sliding door, also glass
    s += `<rect x="-420" y="34" width="512" height="1600" fill="url(#glass3)" stroke="${NEON.violet}" stroke-width="1.2"/>`;
    { let k = ''; for (let x = -380; x < 92; x += 46) k += `M${x} 34V${SILL_Y + 26}`; for (let y = 80; y < SILL_Y + 26; y += 62) k += `M-420 ${y}H92`; s += line(k, NEON.violet, 0.8, 0.35); }

    // hanging scroll as a slim glowing screen; the calligraphy is written in light
    const sx = 940;
    s += `<g id="scroll">
      <path d="M${sx + 70} 34 L${sx + 40} 54 M${sx + 70} 34 L${sx + 100} 54" stroke="${NEON.violet}" stroke-width="1"/>
      <rect x="${sx + 30}" y="56" width="80" height="338" rx="4" fill="#0a0820" stroke="url(#ensoG)" stroke-width="2" filter="url(#glow3)"/>
      <rect x="${sx + 40}" y="80" width="60" height="282" fill="url(#screen3)"/>
      <text x="${sx + 70}" y="104" font-family="'Shippori Mincho','Yu Mincho',serif" font-size="30" fill="#fff" writing-mode="vertical-rl" letter-spacing="8" filter="url(#glow3)">一期一会</text>
      <rect x="${sx + 78}" y="330" width="10" height="10" fill="${NEON.pink}" filter="url(#glow3)"/>
    </g>`;
    // bamboo vase on the post with a single glowing camellia
    s += `<g filter="url(#glow3)"><rect x="887" y="198" width="18" height="62" rx="3" fill="#0b0920" stroke="${NEON.gold}" stroke-width="1"/>
      <path d="M890 198q-4 -16 -14 -26M898 198q10 -20 24 -24" stroke="${NEON.mint}" stroke-width="1.2" fill="none"/></g>`;
    s += lightFlower(902, 190, 9, NEON.pink, rng(3), { still: true });

    // the sill: black lacquer with an edge of light
    s += `<path d="M120 ${SILL_Y - 18} H880 L896 ${SILL_Y + 2} H104Z" fill="url(#lacquerTop)"/>`;
    s += `<rect x="100" y="${SILL_Y + 2}" width="800" height="24" fill="#07061a"/>`;
    s += `<path d="M104 ${SILL_Y + 2}H896" stroke="url(#edgeG)" stroke-width="2" filter="url(#glow3)"/>`;
    s += `<path d="M120 ${SILL_Y - 18}H880" stroke="#fff" stroke-width=".6" opacity=".4"/>`;

    // the floor: still dark water with ripples of light and flowers drifting on it
    s += `<rect x="-2000" y="${SILL_Y + 26}" width="5000" height="1400" fill="url(#water3)"/>`;
    {
      const R = rng(81);
      let rp = '';
      for (let i = 0; i < 22; i++) {
        const y = SILL_Y + 40 + i * i * 1.6, x = -300 + R() * 1400, w = 40 + R() * 160;
        rp += `<path d="M${f(x)} ${f(y)}h${f(w)}"><animate attributeName="opacity" values=".1;.6;.1" dur="${f(3 + R() * 4)}s" begin="${f(-R() * 6)}s" repeatCount="indefinite"/></path>`;
      }
      s += `<g stroke="${NEON.cyan}" stroke-width=".8" opacity=".7">${rp}</g>`;
      let fl = '';
      for (let i = 0; i < 18; i++) fl += lightFlower(-400 + R() * 1800, SILL_Y + 60 + R() * 300, 10 + R() * 14, NEONS[i % NEONS.length], R);
      s += `<g><animateTransform attributeName="transform" type="translate" values="-40 0;40 0;-40 0" dur="30s" repeatCount="indefinite"/>${fl}</g>`;
    }

    // bonsai shears: dark steel with a fine edge of light (no glow, so they stay crisp)
    s += `<g transform="translate(214 ${SILL_Y - 11}) rotate(-6)">
      <path d="M-4 -1.6 C10 -3 26 -1.4 40 1.2 C26 1.2 10 0.6 -4 1.4Z" fill="url(#steel3)" stroke="${NEON.cyan}" stroke-width=".6"/>
      <path d="M-4 3.4 C10 4.6 26 3.2 40 1.2 C26 2.6 10 3 -4 0.6Z" fill="url(#steel3)" stroke="${NEON.cyan}" stroke-width=".6"/>
      <path d="M-4 -1 C-12 -4 -20 -10 -30 -8 C-38 -6 -38 2 -30 1 C-22 0 -14 -1 -4 1" fill="none" stroke="#0b0920" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M-4 -1 C-12 -4 -20 -10 -30 -8 C-38 -6 -38 2 -30 1 C-22 0 -14 -1 -4 1" fill="none" stroke="${NEON.violet}" stroke-width="1.1" stroke-linecap="round"/>
      <path d="M-4 3 C-12 6 -20 12 -30 10 C-38 8 -38 0 -30 1.6 C-22 2.6 -14 2.4 -4 1.4" fill="none" stroke="#0b0920" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M-4 3 C-12 6 -20 12 -30 10 C-38 8 -38 0 -30 1.6 C-22 2.6 -14 2.4 -4 1.4" fill="none" stroke="${NEON.violet}" stroke-width="1.1" stroke-linecap="round"/>
      <circle cx="-3" cy="1.2" r="2.2" fill="#0b0920" stroke="${NEON.cyan}" stroke-width=".8"/>
      <path d="M4 0.2 L36 1" stroke="#fff" stroke-width=".5" opacity=".7"/></g>`;
    return s;
  }

  function defs3() {
    return `<defs>
      <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop id="sky0" offset="0"/><stop id="sky1" offset=".6"/><stop id="sky2" offset="1"/></linearGradient>
      <clipPath id="winClip"><rect x="${WIN.x0}" y="${WIN.y0}" width="${WIN.x1 - WIN.x0}" height="${WIN.y1 - WIN.y0}"/></clipPath>
      <clipPath id="mtnClip"><path d="M180 372 C260 320 330 250 372 208 C384 196 398 196 410 208 C452 250 540 320 660 372 Z"/></clipPath>
      <radialGradient id="sunGlow"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".3" stop-color="#ffd3f0" stop-opacity=".4"/><stop offset="1" stop-color="#b28bff" stop-opacity="0"/></radialGradient>
      <radialGradient id="lampGlow"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset=".35" stop-color="#ffc060" stop-opacity=".45"/><stop offset="1" stop-color="#ff9040" stop-opacity="0"/></radialGradient>
      <linearGradient id="mtnG" x1="0" y1="0" x2="0" y2="1"><stop id="mtn0" offset="0" stop-color="#6f8fca"/><stop id="mtn1" offset="1" stop-color="#c9d6ee"/></linearGradient>
      <linearGradient id="contourG" x1="0" y1="200" x2="0" y2="372" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${NEON.cyan}"/><stop offset="1" stop-color="${NEON.violet}"/></linearGradient>
      <linearGradient id="ensoG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${NEON.cyan}"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="${NEON.pink}"/></linearGradient>
      <linearGradient id="field3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c4a5a" stop-opacity=".9"/><stop offset="1" stop-color="#0a0a26"/></linearGradient>
      <linearGradient id="bambooL" x1="0" x2="1"><stop offset="0" stop-color="${NEON.mint}" stop-opacity=".1"/><stop offset=".5" stop-color="${NEON.mint}" stop-opacity=".8"/><stop offset="1" stop-color="${NEON.mint}" stop-opacity=".1"/></linearGradient>
      <linearGradient id="wall3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05040f"/><stop offset=".5" stop-color="#110c30"/><stop offset="1" stop-color="#1c1240"/></linearGradient>
      <linearGradient id="glass3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fe7ff" stop-opacity=".14"/><stop offset=".5" stop-color="#b28bff" stop-opacity=".06"/><stop offset="1" stop-color="#ff8fc8" stop-opacity=".12"/></linearGradient>
      <linearGradient id="screen3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1450"/><stop offset="1" stop-color="#3a1a5a"/></linearGradient>
      <linearGradient id="lacquerTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0818"/><stop offset="1" stop-color="#241a48"/></linearGradient>
      <linearGradient id="edgeG" x1="0" x2="1"><stop offset="0" stop-color="${NEON.cyan}" stop-opacity="0"/><stop offset=".3" stop-color="${NEON.cyan}"/><stop offset=".7" stop-color="${NEON.pink}"/><stop offset="1" stop-color="${NEON.pink}" stop-opacity="0"/></linearGradient>
      <linearGradient id="water3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140e36"/><stop offset=".5" stop-color="#07061a"/><stop offset="1" stop-color="#03020a"/></linearGradient>
      <linearGradient id="canG" x1="0" x2="1"><stop offset="0" stop-color="#e2a46a"/><stop offset="1" stop-color="#8a5226"/></linearGradient>
      <linearGradient id="steel3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8d4ff"/><stop offset="1" stop-color="#3a3a6a"/></linearGradient>
      <pattern id="pix" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#fff" opacity=".25"/></pattern>
      <filter id="glow3" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>`;
  }

  function defsFor(era) {
    // plaster: flecks of straw and sand in clay wall plaster
    const R = rng(55);
    let fleck = '';
    for (let i = 0; i < 26; i++) {
      const x = R() * 90, y = R() * 90, a = R() * 180, L = 2 + R() * 5;
      fleck += `<path d="M${f(x)} ${f(y)}l${f(Math.cos(a) * L)} ${f(Math.sin(a) * L)}" stroke="${R() < 0.5 ? (era === 1 ? '#9a7c50' : '#b89a78') : era === 1 ? '#efe0bc' : '#f6ead8'}" stroke-width="${f(0.6 + R() * 0.6)}"/>`;
    }
    for (let i = 0; i < 30; i++) fleck += `<circle cx="${f(R() * 90)}" cy="${f(R() * 90)}" r="${f(0.4 + R() * 0.6)}" fill="${era === 1 ? '#8a6c44' : '#a88a68'}" opacity=".6"/>`;
    // asanoha (hemp-leaf) pattern for the printed cloth
    const as = 'M0 0L5 8.66L10 0M0 0L10 0M0 17.32L5 8.66L10 17.32M5 8.66V0M5 8.66L0 0M5 8.66L10 17.32M5 8.66L0 17.32M5 8.66L10 0';
    return `<defs>
      <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop id="sky0" offset="0"/><stop id="sky1" offset=".6"/><stop id="sky2" offset="1"/></linearGradient>
      <linearGradient id="bokashi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a55" stop-opacity=".97"/><stop offset=".45" stop-color="#22386a" stop-opacity=".7"/><stop offset="1" stop-color="#2a4478" stop-opacity="0"/></linearGradient>
      <clipPath id="winClip"><rect x="${WIN.x0}" y="${WIN.y0}" width="${WIN.x1 - WIN.x0}" height="${WIN.y1 - WIN.y0}"/></clipPath>
      <radialGradient id="sunGlow"><stop offset="0" stop-color="#fff2c0" stop-opacity=".95"/><stop offset=".3" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient>
      <radialGradient id="lampGlow"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset=".35" stop-color="#ffc060" stop-opacity=".45"/><stop offset="1" stop-color="#ff9040" stop-opacity="0"/></radialGradient>
      <linearGradient id="mtnG" x1="0" y1="0" x2="0" y2="1"><stop id="mtn0" offset="0" stop-color="#6f8fca"/><stop id="mtn1" offset="1" stop-color="#c9d6ee"/></linearGradient>
      <linearGradient id="mtnG1" x1="0" y1="200" x2="0" y2="372" gradientUnits="userSpaceOnUse"><stop id="mtnA" offset=".1" stop-color="#22396a"/><stop id="mtnB" offset=".55" stop-color="#35558a"/><stop id="mtnC" offset="1" stop-color="#8ea6c2"/></linearGradient>
      <linearGradient id="mtnShadeG1" x1="0" y1="200" x2="0" y2="372" gradientUnits="userSpaceOnUse"><stop id="mtnSA" offset=".1" stop-color="#16284e"/><stop id="mtnSB" offset="1" stop-color="#4a6890"/></linearGradient>
      <linearGradient id="farG1" x1="0" y1="290" x2="0" y2="380" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6f8aae"/><stop offset="1" stop-color="#d7d4c0"/></linearGradient>
      <linearGradient id="far2G1" x1="0" y1="320" x2="0" y2="390" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#4f6c94"/><stop offset="1" stop-color="#b9c0b8"/></linearGradient>
      <linearGradient id="farG3" x1="0" y1="290" x2="0" y2="380" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9fb0dc"/><stop offset="1" stop-color="#e8eef8"/></linearGradient>
      <linearGradient id="far2G3" x1="0" y1="320" x2="0" y2="390" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7f98cc"/><stop offset="1" stop-color="#d0dcef"/></linearGradient>
      <linearGradient id="kasumiG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8eed8"/><stop offset="1" stop-color="#efcfb4"/></linearGradient>
      <linearGradient id="hillG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6aa47a"/><stop offset="1" stop-color="#2f6a4a"/></linearGradient>
      <linearGradient id="hillG2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f8a5e"/><stop offset="1" stop-color="#24543a"/></linearGradient>
      <linearGradient id="padG3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f8a5a"/><stop offset="1" stop-color="#1f4a34"/></linearGradient>
      <linearGradient id="barkG3" x1="0" x2="1"><stop offset="0" stop-color="#8a6a52"/><stop offset="1" stop-color="#3e2a20"/></linearGradient>
      <linearGradient id="bambooG" x1="0" x2="1"><stop offset="0" stop-color="#a6d880"/><stop offset=".5" stop-color="#7dbb5a"/><stop offset="1" stop-color="#4f8c3c"/></linearGradient>
      <linearGradient id="eaveShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
      <linearGradient id="stoneG" x1="0" x2="1"><stop offset="0" stop-color="#d6d4cc"/><stop offset="1" stop-color="#85847e"/></linearGradient>
      <linearGradient id="woodV" x1="0" x2="1"><stop offset="0" stop-color="#8a5c40"/><stop offset=".5" stop-color="#6b4632"/><stop offset="1" stop-color="#4a3022"/></linearGradient>
      <linearGradient id="sillTopG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98654"/><stop offset="1" stop-color="#dcae7a"/></linearGradient>
      <linearGradient id="sillG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a87650"/><stop offset="1" stop-color="#6e4630"/></linearGradient>
      <linearGradient id="lowG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3226"/><stop offset=".4" stop-color="#2a1c18"/></linearGradient>
      <linearGradient id="wallG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9d3bb"/><stop offset="1" stop-color="#d7b998"/></linearGradient>
      <radialGradient id="wallLight"><stop offset="0" stop-color="#fff4dc" stop-opacity=".35"/><stop offset="1" stop-color="#fff4dc" stop-opacity="0"/></radialGradient>
      <linearGradient id="revealShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1008" stop-opacity="${era === 1 ? 0.45 : 0.3}"/><stop offset="1" stop-color="#1a1008" stop-opacity="0"/></linearGradient>
      <linearGradient id="underSill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="${era === 1 ? 0.5 : 0.45}"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
      <linearGradient id="shojiG1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4ead2"/><stop offset=".7" stop-color="#efe2c4"/><stop offset="1" stop-color="#dcc8a0"/></linearGradient>
      <linearGradient id="shojiG3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f0e0c8"/></linearGradient>
      <linearGradient id="canG" x1="0" x2="1"><stop offset="0" stop-color="#e2a46a"/><stop offset="1" stop-color="#8a5226"/></linearGradient>
      <linearGradient id="shaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4d6" stop-opacity=".0"/><stop offset=".4" stop-color="#fff4d6" stop-opacity=".22"/><stop offset="1" stop-color="#fff4d6" stop-opacity="0"/></linearGradient>
      <pattern id="plaster" width="90" height="90" patternUnits="userSpaceOnUse">${fleck}</pattern>
      <pattern id="brocade" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M6 1L11 6L6 11L1 6Z" fill="none" stroke="${era === 3 ? '#8aa0d0' : '#8a9a6a'}" stroke-width=".7"/><circle cx="6" cy="6" r="1" fill="${era === 3 ? '#c9a86a' : '#b8923e'}"/></pattern>
      <pattern id="asanoha" width="10" height="17.32" patternUnits="userSpaceOnUse"><path d="${as}" stroke="#e8dcc0" stroke-width=".5" fill="none"/></pattern>
    </defs>`;
  }

  // Build the whole scene for an era. Returns the SVG inner markup.
  function build(era, variant) {
    if (variant === 'toko') return buildToko();
    if (era === 3) return build3();
    const P = PAL[era];
    const wallFill = era === 3 ? 'url(#wallG)' : P.wall;
    let s = defsFor(era);
    s += `<g id="cam">`;
    s += `<rect x="-2000" y="-2000" width="5000" height="5000" fill="${wallFill}"/>`;
    if (era === 1) s += `<rect x="-2000" y="-2000" width="5000" height="5000" fill="#fff" filter="url(#paperfx)" opacity=".5"/>`;
    // plaster texture on the wall (fine straw and sand in clay plaster)
    if (era !== 2) s += `<rect x="-2000" y="-400" width="5000" height="${SILL_Y + 424}" fill="url(#plaster)" opacity="${era === 1 ? 0.7 : 0.5}"/>`;
    s += `<g id="view" clip-path="url(#winClip)">${view(era, era === 2 ? Object.assign({}, P, { line: '#5a5a5a', lw: 1.3 }) : P)}</g>`;
    s += room(era, P);
    if (era === 3) {
      s += `<g id="shafts" style="mix-blend-mode:screen">
        <path d="M300 60 L460 60 L620 ${SILL_Y} L380 ${SILL_Y}Z" fill="url(#shaft)"/>
        <path d="M520 60 L600 60 L760 ${SILL_Y} L640 ${SILL_Y}Z" fill="url(#shaft)" opacity=".7"/></g>`;
    }
    // pot shadow + tree assembly
    s += `<ellipse id="potShadow" cx="500" cy="${SILL_Y - 2}" rx="150" ry="9" fill="#000" opacity="${era === 2 ? 0.16 : 0.25}"/>`;
    s += `<g id="potWrap"><g id="potDefs"></g><g id="soilG"></g><g id="treeG"></g><g id="mossG"></g><g id="potBody"></g><g id="dripG"></g><g id="shootsG"></g></g>`;
    s += `<g id="canRest" transform="translate(772 ${SILL_Y - 5}) scale(.5)">${wateringCan(era)}</g>`;
    s += `<g id="fx"></g>`;
    s += `</g>`; // cam
    s += `<rect id="tint" x="-2000" y="-2000" width="5000" height="5000" fill="${era === 2 ? '#000' : '#2a1840'}" opacity="0" pointer-events="none" ${era === 2 ? '' : 'style="mix-blend-mode:multiply"'}/>`;
    s += `<rect id="warm" x="-2000" y="-2000" width="5000" height="5000" fill="#ff9a40" opacity="0" pointer-events="none" style="mix-blend-mode:soft-light"/>`;
    return s;
  }

  function build3() {
    let s = defs3();
    s += `<g id="cam">`;
    s += wall3();
    s += `<g id="view" clip-path="url(#winClip)">${view3()}</g>`;
    s += room3();
    s += `<ellipse id="potShadow" cx="500" cy="${SILL_Y - 2}" rx="150" ry="9" fill="${NEON.cyan}" opacity=".18" filter="url(#glow3)"/>`;
    s += `<g id="potWrap"><g id="potDefs"></g><g id="soilG"></g><g id="treeG"></g><g id="mossG"></g><g id="potBody"></g><g id="dripG"></g><g id="shootsG"></g></g>`;
    s += `<g id="canRest" transform="translate(772 ${SILL_Y - 5}) scale(.5)">${wateringCan(3)}</g>`;
    s += `<g id="fx"></g>`;
    s += `</g>`;
    s += `<rect id="tint" x="-2000" y="-2000" width="5000" height="5000" fill="#2a1840" opacity="0" pointer-events="none" style="mix-blend-mode:multiply"/>`;
    s += `<rect id="warm" x="-2000" y="-2000" width="5000" height="5000" fill="#ff9a40" opacity="0" pointer-events="none" style="mix-blend-mode:soft-light"/>`;
    return s;
  }

  // Day 15: the tree leaves the windowsill for the tokonoma (display alcove), drawn in the
  // chapter III light style: the alcove traced in light, a hanging scroll on the back wall,
  // the tree on a thin display slab, and a small accent plant (shitakusa) beside it.
  function buildToko() {
    let s = defs3();
    s += `<defs>
      <linearGradient id="tokoWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0820"/><stop offset=".7" stop-color="#1a1240"/><stop offset="1" stop-color="#2a1a50"/></linearGradient>
      <radialGradient id="tokoPool" cx=".5" cy=".75" r=".6"><stop offset="0" stop-color="#ffd38f" stop-opacity=".22"/><stop offset="1" stop-color="#ffd38f" stop-opacity="0"/></radialGradient>
      <linearGradient id="tokoBoard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a5a"/><stop offset="1" stop-color="#140e2a"/></linearGradient>
      <linearGradient id="scrollPaper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1650"/><stop offset="1" stop-color="#2c1a54"/></linearGradient></defs>`;
    s += `<g id="cam">`;
    const line = (d, col, w, o) => `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" opacity="${o == null ? 1 : o}" stroke-linecap="round"/>`;
    // room wall around the alcove, and the alcove's own back wall
    s += `<rect x="-2000" y="-1200" width="5000" height="${1200 + SILL_Y + 40}" fill="url(#wall3)"/>`;
    s += `<rect x="40" y="40" width="900" height="${SILL_Y - 40}" fill="url(#tokoWall)"/>`;
    s += `<rect x="40" y="40" width="900" height="${SILL_Y - 40}" fill="url(#pix)" opacity=".2"/>`;
    s += `<ellipse cx="500" cy="${SILL_Y - 140}" rx="420" ry="260" fill="url(#tokoPool)"/>`;
    // a few light flowers drifting on the room wall outside the alcove
    {
      const R = rng(19);
      let fl = '';
      for (let i = 0; i < 12; i++) {
        const x = R() < 0.5 ? -420 + R() * 420 : 980 + R() * 420, y = -120 + R() * 560;
        fl += lightFlower(x, y, 10 + R() * 18, NEONS[i % NEONS.length], R);
      }
      s += `<g opacity=".75">${fl}</g>`;
    }
    // the alcove frame traced in light: lintel (otoshigake), alcove post (tokobashira), side wall
    s += `<g filter="url(#glow3)">
      <rect x="20" y="16" width="940" height="26" fill="#0b0920" stroke="${NEON.violet}" stroke-width="1.2"/>
      <rect x="944" y="16" width="26" height="${SILL_Y + 40}" fill="#120c26" stroke="${NEON.gold}" stroke-width="1.2"/>
      <rect x="14" y="16" width="26" height="${SILL_Y + 40}" fill="#0b0920" stroke="${NEON.violet}" stroke-width="1.2"/></g>`;
    // natural wood of the alcove post, drawn as fine lines of light
    s += line(`M951 50C953 160 949 300 952 ${SILL_Y + 20}M958 40C961 180 956 320 960 ${SILL_Y + 30}M964 60C962 200 966 340 963 ${SILL_Y}`, NEON.gold, 0.6, 0.45);
    s += `<path d="M-600 29H1600" stroke="#fff" stroke-width="2" stroke-dasharray="60 900" opacity=".8"><animate attributeName="stroke-dashoffset" from="0" to="-960" dur="7s" repeatCount="indefinite"/></path>`;
    s += `<path d="M957 42V${SILL_Y + 30}" stroke="#fff" stroke-width="1.4" stroke-dasharray="40 600" opacity=".7"><animate attributeName="stroke-dashoffset" from="0" to="-640" dur="5s" repeatCount="indefinite"/></path>`;
    // hanging scroll (kakejiku): a late-autumn moon with geese, painted in light
    {
      const sx = 120, top = 104, W = 104, H = 300;
      s += `<g id="scroll">
        <path d="M${sx + W / 2} 72L${sx + 18} ${top}M${sx + W / 2} 72L${sx + W - 18} ${top}" stroke="${NEON.violet}" stroke-width="1"/>
        <rect x="${sx}" y="${top}" width="${W}" height="${H}" rx="3" fill="#0a0820" stroke="url(#ensoG)" stroke-width="2" filter="url(#glow3)"/>
        <rect x="${sx + 10}" y="${top + 26}" width="${W - 20}" height="${H - 52}" fill="url(#scrollPaper)"/>
        <rect x="${sx + 12}" y="${top + 8}" width="${W - 24}" height="5" fill="${NEON.gold}" opacity=".6"/><rect x="${sx + 12}" y="${top + H - 13}" width="${W - 24}" height="5" fill="${NEON.gold}" opacity=".6"/>
        <circle cx="${sx + W / 2 + 8}" cy="${top + 92}" r="26" fill="#fff6dc" opacity=".92" filter="url(#glow3)"/>
        <circle cx="${sx + W / 2 + 8}" cy="${top + 92}" r="34" fill="none" stroke="#fff" stroke-width=".7" opacity=".4"/>
        <g fill="none" stroke="${NEON.cyan}" stroke-width="1.3" stroke-linecap="round" filter="url(#glow3)">
          ${[[0, 0], [14, 9], [-12, 13]].map(([dx, dy]) => `<path d="M${sx + 58 + dx} ${top + 150 + dy}q5 -5 9 0q5 -6 10 -1"/>`).join('')}</g>
        <path d="M${sx + 16} ${top + H - 40}C${sx + 40} ${top + H - 64} ${sx + 64} ${top + H - 58} ${sx + W - 16} ${top + H - 80}" stroke="${NEON.violet}" stroke-width="1.2" fill="none" opacity=".8"/>
        <text x="${sx + 30}" y="${top + 140}" font-family="'Shippori Mincho','Yu Mincho',serif" font-size="17" fill="#fff" writing-mode="vertical-rl" letter-spacing="4" filter="url(#glow3)">秋深し</text>
        <rect x="${sx + 22}" y="${top + 230}" width="9" height="9" fill="${NEON.pink}" filter="url(#glow3)"/>
        <rect x="${sx - 4}" y="${top + H - 2}" width="${W + 8}" height="10" rx="5" fill="#0b0920" stroke="${NEON.gold}" stroke-width="1"/>
      </g>`;
    }
    // the display board (toko-ita) with its lacquered front edge (tokogamachi), then the tatami floor
    s += `<path d="M40 ${SILL_Y + 6}H944V${SILL_Y + 22}H40Z" fill="url(#tokoBoard)"/>`;
    s += `<path d="M40 ${SILL_Y + 6}H944" stroke="#fff" stroke-width=".7" opacity=".5"/>`;
    s += `<rect x="30" y="${SILL_Y + 22}" width="924" height="16" fill="#07061a" stroke="url(#edgeG)" stroke-width="1.6" filter="url(#glow3)"/>`;
    s += `<rect x="-2000" y="${SILL_Y + 38}" width="5000" height="1400" fill="url(#water3)"/>`;
    {
      let t = '';
      for (let x = -700; x < 1700; x += 180) t += `M${x} ${SILL_Y + 38}V1800`;
      for (let y = SILL_Y + 130; y < 1600; y += 260) t += `M-2000 ${y}H3000`;
      s += line(t, NEON.mint, 0.8, 0.3);
      s += line(`M-2000 ${SILL_Y + 46}H3000`, NEON.mint, 1, 0.45);
    }
    // a thin display slab (jita) under the tree
    s += `<rect x="318" y="${SILL_Y - 1}" width="364" height="7" rx="2" fill="#2a1d44" stroke="${NEON.gold}" stroke-width=".9" filter="url(#glow3)"/>`;
    // accent plant (shitakusa): a tuft of autumn grass with one small light flower, in a tiny pot
    {
      const ax = 830, ay = SILL_Y + 6;
      let blades = '';
      const R = rng(23);
      for (let i = 0; i < 11; i++) {
        const a = -90 + (i - 5) * 9 + (R() - 0.5) * 8, L = 34 + R() * 30;
        const ex = ax + Math.cos(rad(a)) * L, ey = ay - 16 + Math.sin(rad(a)) * L;
        blades += `M${ax + (i - 5) * 1.2} ${ay - 16}Q${f(ax + (ex - ax) * 0.4)} ${f(ay - 16 - L * 0.6)} ${f(ex + (i < 5 ? -8 : 8))} ${f(ey + 6)}`;
      }
      s += `<path d="${blades}" stroke="${NEON.mint}" stroke-width="1.1" fill="none" stroke-linecap="round" filter="url(#glow3)"/>`;
      s += lightFlower(ax + 14, ay - 58, 7, NEON.pink, rng(5), { still: true });
      s += `<path d="M${ax - 22} ${ay - 16}H${ax + 22}L${ax + 17} ${ay}H${ax - 17}Z" fill="#14102e" stroke="${NEON.cyan}" stroke-width="1" filter="url(#glow3)"/>`;
      s += `<ellipse cx="${ax}" cy="${ay + 1}" rx="26" ry="3" fill="${NEON.cyan}" opacity=".15"/>`;
    }
    s += `<ellipse id="potShadow" cx="500" cy="${SILL_Y - 2}" rx="150" ry="9" fill="${NEON.gold}" opacity=".16" filter="url(#glow3)"/>`;
    s += `<g id="potWrap"><g id="potDefs"></g><g id="soilG"></g><g id="treeG"></g><g id="mossG"></g><g id="potBody"></g><g id="dripG"></g><g id="shootsG"></g></g>`;
    s += `<g id="fx"></g>`;
    s += `</g>`;
    s += `<rect id="tint" x="-2000" y="-2000" width="5000" height="5000" fill="#2a1840" opacity="0" pointer-events="none" style="mix-blend-mode:multiply"/>`;
    s += `<rect id="warm" x="-2000" y="-2000" width="5000" height="5000" fill="#ff9a40" opacity="0" pointer-events="none" style="mix-blend-mode:soft-light"/>`;
    return s;
  }

  function setTime(svg, era, t) {
    t = clamp(t, 0, 1);
    const c = skyColours(era, t);
    ['sky0', 'sky1', 'sky2'].forEach((id, i) => { const el = svg.querySelector('#' + id); if (el) el.setAttribute('stop-color', c[i]); });
    // the sun's arc stays low enough that it is never cut off by the top of the screen
    const sx = lerp(290, 700, t), sy = 205 + Math.pow((t - 0.5) * 2, 2) * 155;
    const sun = svg.querySelector('#sun');
    if (sun) {
      if (era === 1) {
        sun.setAttribute('cx', f(sx)); sun.setAttribute('cy', f(sy));
        sun.setAttribute('fill', ramp([[0, '#e8a050'], [0.35, '#f6eccc'], [0.65, '#f6eccc'], [1, '#d9472b']], t));
      } else sun.setAttribute('transform', `translate(${f(sx)} ${f(sy)})`);
    }
    const night = clamp((t - 0.65) / 0.35, 0, 1);
    const glow = svg.querySelector('#lanternGlow');
    if (glow) glow.setAttribute('opacity', f(night * (era === 2 ? 0 : 0.9) * 10) / 10);
    const lw = svg.querySelector('#lanternWin');
    if (lw) lw.setAttribute('fill', night > 0.3 ? (era === 2 ? '#fff' : '#ffd26a') : era === 2 ? '#111' : '#2a2a28');
    const stars = svg.querySelector('#stars');
    if (stars) stars.setAttribute('opacity', f(night));
    const tint = svg.querySelector('#tint');
    if (tint) tint.setAttribute('opacity', f((era === 2 ? night * 0.2 : era === 3 ? night * 0.12 : night * 0.32) * 100) / 100);
    const warm = svg.querySelector('#warm');
    const golden = Math.max(0, 1 - Math.abs(t - 0.85) / 0.25) * 0.5 + Math.max(0, 0.12 - t) * 2;
    if (warm) warm.setAttribute('opacity', f(era === 2 ? 0 : golden * 100) / 100);
    if (era === 1) {
      // the mountain blushes red at dusk, like a red-mountain print
      const set = (id, v) => { const el = svg.querySelector('#' + id); if (el) el.setAttribute('stop-color', v); };
      set('mtnA', ramp([[0, '#22396a'], [0.65, '#22396a'], [1, '#6e2418']], t));
      set('mtnB', ramp([[0, '#35558a'], [0.65, '#35558a'], [1, '#a8452e']], t));
      set('mtnC', ramp([[0, '#9cb0c8'], [0.5, '#8ea6c2'], [1, '#d88a5a']], t));
      set('mtnSA', ramp([[0, '#16284e'], [0.65, '#16284e'], [1, '#4e1810']], t));
      set('mtnSB', ramp([[0, '#4a6890'], [0.65, '#4a6890'], [1, '#8a3a24']], t));
    }
    if (era === 2) {
      const tone = svg.querySelector('#skyTone');
      if (tone) tone.setAttribute('opacity', f((night * 0.9 + (t < 0.2 ? (0.2 - t) * 1.5 : 0)) * 100) / 100);
    }
    if (era === 3) {
      if (glow) glow.setAttribute('opacity', f((0.35 + night * 0.6) * 100) / 100);
      if (lw) lw.setAttribute('fill', '#ffd26a');
      if (stars) stars.setAttribute('opacity', f((0.25 + night * 0.75) * 100) / 100);
      const m0 = svg.querySelector('#mtn0'), m1 = svg.querySelector('#mtn1');
      if (m0) m0.setAttribute('stop-color', ramp([[0, '#ff9ac9'], [0.5, '#8fe7ff'], [1, '#b28bff']], t));
      if (m1) m1.setAttribute('stop-color', ramp([[0, '#2a1450'], [0.5, '#0a2a5a'], [1, '#14082a']], t));
      const sh = svg.querySelector('#shafts');
      if (sh) sh.setAttribute('opacity', f((1 - night) * 100) / 100);
    }
  }

  // a grey, sunless day (used for the sad chapter of the story)
  function setOvercast(svg, era, on) {
    const sun = svg.querySelector('#sun'), v = svg.querySelector('#view');
    if (sun) sun.style.display = on ? 'none' : '';
    if (v) v.style.filter = on ? (era === 2 ? 'contrast(.85) brightness(.92)' : 'grayscale(.75) brightness(.9)') : '';
  }

  BD.scene = { build, setTime, setOvercast, wateringCan, pourMarkup, SILL_Y, WIN };
})();
