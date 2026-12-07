/* Bonsai Days — admin panel (only loaded by admin.html / index.html?admin=1).
   Jump straight to any story day, chapter, the epilogue or Your Garden, set up how things look,
   and fast-forward dialogue. Admin mode uses its own save slots, so real saves are never touched. */
(function () {
  const BD = window.BD;
  const A = BD.game.admin;
  if (!A) return;
  const S = BD.story;
  const $ = (q, el) => (el || document).querySelector(q);
  const GKEY = 'bonsai-days-admin-garden-v1';

  // ---------- story saves ----------
  const TITLES = { 1: 'Ch I begins', 4: 'style choice + wiring', 5: 'first pruning', 6: 'Ch II begins', 7: 'repotting + roots', 8: 'prune: keep the branch', 12: 'prune: keep the buds', 11: 'Ch III begins', 13: 'branch angle', 14: 'damp soil', 15: 'tokonoma display' };
  function journalBefore(day) {
    const ids = [];
    S.DAYS.slice(0, day - 1).forEach((D) => D.intro.forEach((l) => { if (l.j) ids.push(l.j); }));
    return ids;
  }
  function storySave(o) {
    const day = o.day;
    return {
      v: 1, species: o.species, seed: o.seed, day,
      choices: { sun: day > 2 ? o.sun : undefined, style: day > 4 ? o.style : undefined, sweep: day > 13 ? o.sweep : undefined, pot: o.shape },
      potDesign: { shape: o.shape, glaze: o.glaze, feet: o.feet, rim: 'rolled', stamps: [], strokes: [] },
      ramif: Math.floor(day / 3), pruned: Math.max(0, (day - 4) * 1), waterTries: 0, journal: journalBefore(day), done: false,
    };
  }

  // ---------- garden saves ----------
  const pot = (shape, glaze, feet) => ({ shape, glaze, feet: feet || 'cloud', rim: 'rolled', stamps: [], strokes: [] });
  function gTree(i, species, growth, style, sun, p, extra) {
    return Object.assign({ id: 'adm' + i, species, seed: 4000 + i * 97, potDesign: p, choices: { style, sweep: growth >= 0.85 ? ['level', 'droop', 'rising'][i % 3] : null, sun },
      growth, ramif: Math.round(growth * 5), pruned: 6, lastWatered: 0, moisture: 0.8, planted: 0, health: 1, thirst: 0, shoots: 0, shootClock: 0, age: 30, fullness: growth >= 1 ? 1 : 0 }, extra || {});
  }
  const SETS = {
    full: () => [
      gTree(1, 'maple', 1, 'informal', 'morning', pot('oval', 'namako'), { fromStory: true }),
      gTree(2, 'pine', 1, 'formal', 'full', pot('rect', 'brown', 'bracket')),
      gTree(3, 'juniper', 1, 'windswept', 'full', pot('round', 'grey')),
      gTree(4, 'maple', 0.55, 'windswept', 'full', pot('oval', 'celadon')),
      gTree(5, 'pine', 0.3, 'informal', 'shade', pot('hex', 'red', 'bracket')),
    ],
    story: () => [gTree(1, 'maple', 1, 'informal', 'morning', pot('oval', 'shino'), { fromStory: true })],
    young: () => [
      gTree(1, 'pine', 1, 'informal', 'full', pot('rect', 'brown', 'bracket'), { fromStory: true }),
      gTree(2, 'maple', 0.04, null, null, pot('oval', 'cobalt')),
      gTree(3, 'juniper', 0.12, null, 'full', pot('round', 'grey')),
      gTree(4, 'pine', 0.24, null, 'full', pot('hex', 'red', 'bracket')),
    ],
    empty: () => [],
  };
  const CONDITION = {
    healthy: (t) => t,
    dry: (t) => Object.assign(t, { moisture: 0.05 }),
    damp: (t) => Object.assign(t, { moisture: 0.85 }),
    neglected: (t) => Object.assign(t, { moisture: 0, health: 0.35, thirst: 4 }),
    shoots: (t) => Object.assign(t, { moisture: 0.1, shoots: t.growth >= 0.25 ? 3 : 0 }),
  };
  function gardenSave(o) {
    const se = ['spring', 'summer', 'autumn', 'winter'].indexOf(o.season);
    const trees = SETS[o.trees]().map(CONDITION[o.cond]);
    const bench = o.bench ? [gTree(8, 'juniper', 1, 'informal', 'full', pot('rect', 'kaki', 'bracket'), { given: true }), gTree(9, 'pine', 1, 'windswept', 'full', pot('oval', 'oribe'), { waiting: true, fromStory: true })] : [];
    return {
      v: 1, unlocked: true, day: se * BD.garden.SEASON_DAYS + 2, era: o.era, trees, bench,
      adopted: [], unlocks: o.rewards ? BD.garden.REWARDS.map((r) => r.id) : [],
      journal: o.notes ? Object.keys(S.JOURNAL).filter((k) => S.JOURNAL[k].garden) : [],
      lineBag: [], recentLines: [], stats: { planted: trees.length + bench.length, visits: 0 },
    };
  }

  // ---------- panel ----------
  const css = document.createElement('style');
  css.textContent = `
  #adm-toggle { position: fixed; left: 6px; top: 50%; transform: translateY(-50%); z-index: 9999; font: 700 18px system-ui, sans-serif; width: 38px; height: 38px; padding: 0; border-radius: 50%; opacity: .85; border: 2px solid #c23a28; background: #fff; color: #c23a28; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.25); }
  #adm { position: fixed; top: max(8px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 9999; width: min(380px, 94vw); max-height: calc(100dvh - 70px); overflow: auto; background: #fffdf8; color: #222; border: 2px solid #c23a28; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.35); font: 13px/1.4 system-ui, sans-serif; padding: 10px 12px 12px; }
  #adm[hidden] { display: none; }
  #adm h3 { margin: 10px 0 6px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #c23a28; }
  #adm h3:first-child { margin-top: 0; }
  #adm .row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin: 4px 0; }
  #adm label { display: flex; flex-direction: column; gap: 2px; font-size: 11px; color: #555; flex: 1 1 100px; }
  #adm label.chk { flex-direction: row; align-items: center; gap: 6px; font-size: 12.5px; color: #222; flex: 1 1 100%; }
  #adm select { font: 13px system-ui, sans-serif; padding: 4px; border: 1px solid #bbb; border-radius: 5px; background: #fff; color: #222; }
  #adm button { font: 600 12.5px system-ui, sans-serif; padding: 6px 10px; border-radius: 6px; border: 1px solid #999; background: #f4f0e6; color: #222; cursor: pointer; }
  #adm button.go { background: #c23a28; color: #fff; border-color: #c23a28; }
  #adm .note { font-size: 11.5px; color: #666; margin-top: 8px; }`;
  document.head.appendChild(css);

  const opt = (v, label, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${label}</option>`;
  const shapes = Object.entries(BD.pots.SHAPES).map(([k, o]) => opt(k, o.name, k === 'oval')).join('');
  const glazes = Object.entries(BD.pots.GLAZES).map(([k, o]) => opt(k, o.name + (o.locked ? ' (reward)' : ''), k === 'namako')).join('');
  const days = S.DAYS.map((D, i) => opt(i + 1, `Day ${i + 1} · ${S.SEASON_LABEL[i]}${TITLES[i + 1] ? ' · ' + TITLES[i + 1] : ''}`, i === 0)).join('');

  const btn = document.createElement('button');
  btn.id = 'adm-toggle';
  btn.textContent = '⚙';
  btn.title = 'Admin panel';
  btn.setAttribute('aria-label', 'Admin panel');
  const P = document.createElement('div');
  P.id = 'adm';
  P.hidden = true;
  P.innerHTML = `
    <h3>Story <button id="a-close" style="float:right;padding:2px 8px">✕</button></h3>
    <div class="row">
      <label>Tree<select id="a-sp">${opt('pine', 'Black pine')}${opt('maple', 'Maple', true)}${opt('juniper', 'Juniper')}</select></label>
      <label>Day<select id="a-day">${days}</select></label>
    </div>
    <div class="row">
      <label>Style<select id="a-style">${opt('formal', 'Formal upright')}${opt('informal', 'Informal upright', true)}${opt('windswept', 'Windswept')}</select></label>
      <label>Sun<select id="a-sun">${opt('full', 'Full sun')}${opt('morning', 'Morning sun', true)}${opt('shade', 'Bright shade')}</select></label>
      <label>Branches<select id="a-sweep">${opt('droop', 'Sweeping down')}${opt('level', 'Level', true)}${opt('rising', 'Reaching up')}</select></label>
    </div>
    <div class="row">
      <label>Pot shape<select id="a-shape">${shapes}</select></label>
      <label>Glaze<select id="a-glaze">${glazes}</select></label>
      <label>Feet<select id="a-feet">${opt('cloud', 'Cloud', true)}${opt('bracket', 'Bracket')}${opt('none', 'Flat')}</select></label>
    </div>
    <div class="row"><button class="go" id="a-go">Go to day</button><button id="a-skip">Skip dialogue → activity</button></div>
    <div class="row"><button data-day="1">Ch I · Woodblock</button><button data-day="6">Ch II · Ink</button><button data-day="11">Ch III · Light</button><button data-day="15">Tokonoma</button><button id="a-epi">Epilogue</button></div>

    <h3>Your Garden</h3>
    <div class="row">
      <label>Season<select id="g-season">${opt('spring', 'Spring')}${opt('summer', 'Summer')}${opt('autumn', 'Autumn', true)}${opt('winter', 'Winter')}</select></label>
      <label>Art style<select id="g-era">${opt(1, 'Woodblock')}${opt(2, 'Ink')}${opt(3, 'Light', true)}</select></label>
    </div>
    <div class="row">
      <label>Trees<select id="g-trees">${opt('full', 'Full shelves (5)', true)}${opt('young', 'Seedlings + one grown')}${opt('story', 'Just the story tree')}${opt('empty', 'Empty shelves')}</select></label>
      <label>Condition<select id="g-cond">${opt('healthy', 'Healthy')}${opt('dry', 'All dry')}${opt('damp', 'Still damp')}${opt('shoots', 'Dry + long shoots', true)}${opt('neglected', 'Neglected (drooping)')}</select></label>
    </div>
    <div class="row">
      <label class="chk"><input type="checkbox" id="g-bench" checked> Two trees on Sensei’s bench</label>
      <label class="chk"><input type="checkbox" id="g-rewards" checked> All rewards unlocked (glazes, motifs)</label>
      <label class="chk"><input type="checkbox" id="g-notes"> All garden journal notes</label>
    </div>
    <div class="row"><button class="go" id="g-go">Open garden</button><button id="g-season-next">Next season →</button></div>

    <h3>Screens</h3>
    <div class="row"><button id="s-title">Title</button><button id="s-select">Tree picking + pot designer</button><button id="s-reset">Reset admin saves</button><button id="s-lock">Lock admin</button></div>
    <div class="note">Admin mode keeps its own saves. Your real story and garden saves are never touched. Tip: add <b>&amp;fast=1</b> to the address to speed up all animations.</div>`;
  document.body.append(btn, P);
  btn.onclick = () => (P.hidden = !P.hidden);
  $('#a-close', P).onclick = () => (P.hidden = true);

  const v = (id) => $('#' + id, P).value;
  const storyOpts = (day) => ({ species: v('a-sp'), seed: 777 + ['pine', 'maple', 'juniper'].indexOf(v('a-sp')), day: +(day || v('a-day')), style: v('a-style'), sun: v('a-sun'), sweep: v('a-sweep'), shape: v('a-shape'), glaze: v('a-glaze'), feet: v('a-feet') });
  const goDay = (day) => { if (day) $('#a-day', P).value = day; A.story(storySave(storyOpts(day))); P.hidden = true; };
  $('#a-go', P).onclick = () => goDay();
  P.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => goDay(+b.dataset.day)));
  $('#a-skip', P).onclick = () => { A.skipDialogue(); P.hidden = true; };
  $('#a-epi', P).onclick = () => {
    const s = storySave(storyOpts(15));
    s.done = true;
    s.journal = Object.keys(S.JOURNAL).filter((k) => !S.JOURNAL[k].garden);
    A.epilogue(s);
    P.hidden = true;
  };

  const openGarden = () => {
    // the finished story tree that the garden expects
    const s = storySave(Object.assign(storyOpts(15), { species: 'maple' }));
    s.done = true;
    localStorage.setItem(A.SAVE_KEY, JSON.stringify(s));
    const g = gardenSave({ season: v('g-season'), era: +v('g-era'), trees: v('g-trees'), cond: v('g-cond'), bench: $('#g-bench', P).checked, rewards: $('#g-rewards', P).checked, notes: $('#g-notes', P).checked });
    g.adopted = ['maple:' + s.seed]; // its tree is already on the shelves
    localStorage.setItem(GKEY, JSON.stringify(g));
    A.garden();
    P.hidden = true;
  };
  $('#g-go', P).onclick = openGarden;
  $('#g-season-next', P).onclick = () => {
    const G = BD.garden.get();
    G.day = (Math.floor(G.day / BD.garden.SEASON_DAYS) + 1) * BD.garden.SEASON_DAYS + 1;
    BD.garden.save();
    $('#g-season', P).value = BD.garden.season();
    A.garden();
  };
  $('#s-title', P).onclick = () => { A.title(); P.hidden = true; };
  $('#s-select', P).onclick = () => { A.select(); P.hidden = true; };
  $('#s-lock', P).onclick = () => { sessionStorage.removeItem('bd-admin'); location.replace('index.html'); };
  $('#s-reset', P).onclick = () => { localStorage.removeItem(A.SAVE_KEY); localStorage.removeItem(GKEY); A.title(); P.hidden = true; };
})();
