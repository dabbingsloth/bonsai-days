/* Bonsai Days — game flow: screens, visual-novel dialogue, hands-on moments, saving. */
(function () {
  const BD = window.BD;
  const { clamp, lerp, ease, f, mix, esc } = BD.util;
  const S = BD.story;
  const $ = (q, el) => (el || document).querySelector(q);
  const NS = 'http://www.w3.org/2000/svg';
  const FAST = /[?&]fast=1/.test(location.search); // used by automated tests
  const T = (ms) => (FAST ? Math.min(ms, 40) : ms);
  // admin.html runs the game with ?admin=1 and its own save slots, so jumping around never touches real saves
  const ADMIN = !!window.BD_ADMIN;
  const SAVE_KEY = ADMIN ? 'bonsai-days-admin-save-v1' : 'bonsai-days-save-v1';
  const KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];

  let st = null; // game state (saved)
  // Garden care visit in progress: { tree }. While set, `st` is a stand-in built from the garden tree,
  // and save() writes the garden save, never the story save.
  let gctx = null;
  let run = 0; // bumped to abandon the running day (Menu button)
  class Abort extends Error {}
  const guard = (id) => { if (id !== run) throw new Abort(); };
  const sleep = (ms, id) => new Promise((res, rej) => setTimeout(() => (id != null && id !== run ? rej(new Abort()) : res()), T(ms)));

  // ---------- storage (never trusted to exist) ----------
  function loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && BD.tree.SPECIES[s.species] && s.day >= 1 && s.day <= 15) return s;
    } catch (e) { /* private mode etc. */ }
    return null;
  }
  function save() {
    if (gctx) { BD.garden.save(); return; }
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(st)); } catch (e) { /* ignore */ }
  }

  // ---------- screens ----------
  const SCREENS = ['title', 'select', 'game', 'epilogue', 'garden'];
  function show(id) {
    SCREENS.forEach((s) => ($('#' + s).hidden = s !== id));
    if (id !== 'game') particles.stop();
    if (id !== 'garden' && typeof gParticles !== 'undefined') gParticles.set(null);
  }
  function setBodyEra(e) {
    document.body.classList.remove('era-1', 'era-2', 'era-3');
    document.body.classList.add('era-' + e);
  }

  // ---------- title ----------
  // On tall phone screens, frame the print on the mountain peak and the wave's curl.
  function fitTitle() {
    const a = innerWidth / innerHeight, el = $('#title-art');
    if (a < 1.2) { const vw = Math.max(420, 900 * a); el.setAttribute('viewBox', `${f(760 - vw / 2)} 0 ${f(vw)} 900`); }
    else el.setAttribute('viewBox', '0 0 1600 900');
  }
  addEventListener('resize', fitTitle);
  function initTitle() {
    $('#title-art').innerHTML = BD.art.title();
    fitTitle();
    // admin door: one spray dot above the wave's crest. A single tap opens the (password-protected) admin page.
    // It sits on top of the print's paper texture so it can be tapped; the larger invisible ring makes it easy to hit.
    $('#title-art').insertAdjacentHTML('beforeend', `<g id="wave-door" style="cursor:pointer">
      <circle cx="930" cy="252" r="26" fill="#000" opacity="0" pointer-events="all"/>
      <circle cx="930" cy="252" r="7" fill="#f6efdc" opacity=".95"/></g>`);
    const door = (e) => { e.preventDefault(); location.href = 'admin.html'; };
    $('#wave-door').addEventListener('click', door);
    $('#wave-door').addEventListener('touchend', door);
    const bar = $('.loadbar i'), txt = $('.load-text');
    const steps = ['Grinding ink', 'Carving the woodblock', 'Soaking the paper', 'Pressing the print'];
    let i = 0;
    const tick = () => {
      i++;
      bar.style.width = (i / steps.length) * 100 + '%';
      txt.textContent = steps[Math.min(i, steps.length - 1)] + '…';
      if (i < steps.length) setTimeout(tick, T(380));
      else setTimeout(() => {
        $('.loadwrap').hidden = true;
        $('#start-btn').hidden = false;
        $('#title-garden').hidden = !BD.garden.isUnlocked();
        $('#start-btn').focus({ preventScroll: true });
      }, T(300));
    };
    setTimeout(tick, T(250));
    $('#start-btn').onclick = showSelect;
    $('#title-garden').onclick = showGarden;
  }

  // ---------- selection ----------
  const DESC = {
    pine: { p: 'The classic bonsai of Japan. Tough, sun-loving and evergreen, with stiff paired needles and bark that cracks into plates as it ages.', li: ['Needles in pairs', 'Loves full sun', 'Spring "candles" to prune'] },
    maple: { p: 'Delicate hand-shaped leaves that open fresh green and turn fiery red in autumn. A tree that shows every season.', li: ['Leaves with 5–7 pointed lobes', 'Morning sun, afternoon shade', 'Brilliant autumn colour'] },
    juniper: { p: 'A mountain tree with soft, scale-like foliage and twisting red-brown bark, often with bleached silver deadwood.', li: ['Scale-like foliage', 'Full sun and moving air', 'Dramatic deadwood'] },
  };
  let cardsBuilt = false;
  function showSelect() {
    show('select');
    setBodyEra(1);
    if (!cardsBuilt) {
      const html = ['pine', 'maple', 'juniper'].map((k) => {
        const sp = BD.tree.SPECIES[k];
        return `<article class="card">
          <div class="print">${BD.art.selectPrint(k)}</div>
          <div class="info">
            <h3>${sp.name}</h3>
            <div class="romaji">${sp.jp} · ${sp.romaji}</div>
            <p>${DESC[k].p}</p>
            <ul>${DESC[k].li.map((x) => `<li>${x}</li>`).join('')}</ul>
          </div>
          <button class="btn-print plant" data-sp="${k}">Plant this tree</button>
        </article>`;
      }).join('');
      $('.cards').innerHTML = html;
      document.querySelectorAll('.plant').forEach((b) => (b.onclick = () => pick(b.dataset.sp)));
      cardsBuilt = true;
    }
    const sv = loadSave();
    $('#sel-garden').hidden = !BD.garden.isUnlocked();
    $('#sel-garden').onclick = showGarden;
    const cw = $('#continue-wrap');
    if (sv) {
      cw.hidden = false;
      const sp = BD.tree.SPECIES[sv.species];
      $('#continue-btn').textContent = sv.done ? 'See your finished tree' : 'Continue';
      $('#continue-meta').textContent = sv.done ? `${sp.name} · all 15 days complete` : `${sp.name} · Day ${sv.day} of 15 · ${S.SEASON_LABEL[sv.day - 1]}`;
      $('#continue-btn').onclick = () => {
        st = sv;
        if (st.done) epilogue();
        else if (!st.potDesign && !st.choices.pot) makePot(() => startGame(false)); // saves from before the pot studio
        else startGame(false);
      };
    } else cw.hidden = true;
  }
  // The first thing a new keeper does: design the pot their tree will live in.
  async function makePot(then, onBack) {
    const studio = BD.pots.open(opts({ g: 0.45 }), st.potDraft || null, (d) => { st.potDraft = d; if (!onBack) save(); }, // preview: the tree a few years on
      { cancel: onBack ? 'Back to trees' : null, note: 'Your tree will live in this pot. You can’t change it once it’s fired.' });
    const design = await studio.done;
    if (!design) { if (onBack) onBack(); return; }
    st.potDesign = design;
    st.choices.pot = design.shape;
    delete st.potDraft;
    save();
    then();
  }
  function pick(species) {
    BD.garden.load(); // a finished story tree moves into the garden before its save is replaced
    const sv = loadSave();
    const go = () => {
      st = { v: 1, species, seed: (Math.random() * 1e9) >>> 0, day: 1, choices: {}, ramif: 0, pruned: 0, waterTries: 0, journal: [], done: false };
      makePot(() => { save(); startGame(true); }, () => { st = null; });
    };
    if (sv && !sv.done) confirmBox(`You already have a ${BD.tree.SPECIES[sv.species].name} on Day ${sv.day}. Plant a new tree instead? Your old save will be replaced.`, 'Plant a new tree', go);
    else go();
  }

  // ---------- game scene ----------
  const svg = $('#scene');
  let era = 0, timeT = 0, lastRender = null, lastPot = null, zoom = 1.6, soilWet = 0;

  const eraOf = (d) => (d <= 5 ? 1 : d <= 10 ? 2 : 3);
  const gOf = (d) => clamp((d - 1) / 14, 0, 1);
  // Visible area (set by fit): view width and the top edge just below the HUD, in scene units.
  let view = { w: 1000, hudY: 76 };
  // The camera zooms in on the young tree and out as it grows, about the pot on the sill. It never
  // zooms so far that the window view (sun, print cartouche, at y >= 175) is cut under the HUD,
  // and never so far that the crown leaves the screen.
  function camZoom(g, top, pH, halfW) {
    const room = BD.scene.SILL_Y - view.hudY;
    const cap = clamp(room / (BD.scene.SILL_Y - 175), 1, 1.8);
    const z = Math.min(lerp(cap, 1, ease(clamp(g * 1.6, 0, 1))), (view.w / 2 - 10) / halfW, (room * 0.97) / (pH - top));
    return clamp(z, 0.75, 1.8);
  }
  let zoomTarget = 1;
  // The pot is drawn smaller while the tree is a seedling and reaches full size by repotting day (7),
  // so the tree always looks right in it.
  const potScaleFor = (g) => lerp(0.5, 1, ease(clamp(g / (6 / 14), 0, 1)));
  // Tallest the tree may stand above the sill, so its crown stays inside the window frame.
  const MAX_ABOVE_SILL = BD.scene.SILL_Y - BD.scene.WIN.y0 - 22;

  function fit() {
    const w = innerWidth, h = innerHeight;
    const narrow = w < 760;
    const r = narrow ? 0.36 : 0.24; // bottom share reserved for dialogue
    const focusTop = 24, focusH = 500, minW = narrow ? 500 : 640;
    const s = Math.min((h * (1 - r)) / focusH, w / minW);
    const vbW = w / s, vbH = h / s;
    const avail = (h * (1 - r)) / s;
    // portrait phones: sit the sill just above the dialogue; otherwise centre the room
    const y = avail > focusH * 1.15 ? focusTop + focusH - avail + 6 : focusTop - (avail - focusH) / 2;
    svg.setAttribute('viewBox', `${f(500 - vbW / 2)} ${f(y)} ${f(vbW)} ${f(vbH)}`);
    view = { w: vbW, hudY: y + 70 / s };
  }
  addEventListener('resize', () => { fit(); particles.resize(); gParticles.resize(); });

  let sceneKey = '';
  // variant: undefined for the windowsill, 'toko' for the day-15 tokonoma display
  function setEra(e, variant) {
    const key = e + ':' + (variant || '');
    if (key === sceneKey) return;
    sceneKey = key;
    era = e;
    setBodyEra(e);
    svg.innerHTML = BD.scene.build(e, variant);
    fit();
    BD.scene.setTime(svg, e, timeT);
    applyZoom(zoom);
  }
  function opts(over) {
    const t = gctx && gctx.tree;
    return Object.assign({
      species: st.species, seed: st.seed, g: t ? t.growth : gOf(st.day), style: st.choices.style || 'none', sweep: st.choices.sweep || null,
      sun: st.choices.sun || 'morning', season: t ? BD.garden.renderSeason() : S.SEASONS[st.day - 1], era, ramif: st.ramif + (t ? Math.floor(t.fullness || 0) : 0), wilt: t ? BD.garden.wilt(t) : 0,
    }, over || {});
  }
  // the player's own pot design (new saves), a legacy pot id (old saves), or the training pot
  const potSpec = () => st.potDesign || st.choices.pot || 'training';
  const hasMoss = () => (gctx ? gctx.tree.growth > 0.2 : st.day > 3 || st.journal.includes('care-moss'));

  function drawTree(over, fade) {
    over = over || {};
    const o = opts(over);
    const r = BD.tree.render(o);
    const pt = BD.tree.pot(over.pot || potSpec(), era);
    const ps = potScaleFor(o.g);
    const pW = pt.w * ps, pH = pt.h * ps;
    // keep the crown inside the window frame and the width of the view
    const halfW = Math.max(40, ...r.pads.map((p) => Math.abs(p.cx) + p.w / 2));
    let ts = 1;
    if (pH - r.top > MAX_ABOVE_SILL) ts = (MAX_ABOVE_SILL - pH) / -r.top;
    ts = clamp(Math.min(ts, 300 / halfW), 0.6, 1);
    $('#potWrap', svg).setAttribute('transform', `translate(500 ${f(BD.scene.SILL_Y - pH)})`);
    $('#potDefs', svg).innerHTML = pt.defs;
    $('#soilG', svg).innerHTML = `<g transform="scale(${f(ps * 1000) / 1000})">${pt.soil}</g>`;
    const tg = $('#treeG', svg);
    const tsAttr = ts < 1 ? `scale(${f(ts * 1000) / 1000})` : '';
    tg.setAttribute('transform', tsAttr);
    $('#shootsG', svg).setAttribute('transform', tsAttr);
    if (fade) {
      const old = [...tg.children];
      const g = document.createElementNS(NS, 'g');
      g.innerHTML = r.svg;
      g.style.opacity = '0';
      g.style.transition = `opacity ${T(700)}ms`;
      tg.appendChild(g);
      requestAnimationFrame(() => requestAnimationFrame(() => (g.style.opacity = '1')));
      setTimeout(() => old.forEach((n) => n.remove()), T(760));
    } else tg.innerHTML = `<g>${r.svg}</g>`;
    $('#mossG', svg).innerHTML = hasMoss() ? BD.tree.moss(era, pW, o.g, st.seed) : '';
    $('#potBody', svg).innerHTML = `<g transform="scale(${f(ps * 1000) / 1000})">${pt.body}</g>`;
    $('#potShadow', svg).setAttribute('rx', f(pW * 0.56));
    lastRender = r; lastPot = { w: pW, h: pH, drip: pt.drip * ps, scale: ps, treeScale: ts };
    if (soilWet) soilTint(soilWet);
    zoomTarget = camZoom(o.g, r.top * ts, pH, halfW * ts);
    animZoom(zoomTarget);
  }

  // The camera only zooms about the pot on the sill. It never pans when a panel opens:
  // fit() leaves room at the bottom of the screen for the tallest panel instead.
  function applyZoom(z) {
    const cam = $('#cam', svg);
    if (cam) cam.setAttribute('transform', `translate(500 ${BD.scene.SILL_Y}) scale(${f(z * 1000) / 1000}) translate(-500 ${-BD.scene.SILL_Y})`);
  }
  let zoomRaf = 0;
  function animZoom(to) {
    cancelAnimationFrame(zoomRaf);
    const from = zoom, t0 = performance.now(), D = T(1400);
    const step = (now) => {
      const k = clamp((now - t0) / D, 0, 1);
      zoom = lerp(from, to, ease(k));
      applyZoom(zoom);
      if (k < 1) zoomRaf = requestAnimationFrame(step);
    };
    zoomRaf = requestAnimationFrame(step);
  }

  function setT(t) { timeT = t; BD.scene.setTime(svg, era, t); }
  function animT(to, ms, id) {
    return new Promise((res) => {
      const from = timeT, t0 = performance.now(), D = T(ms);
      const step = (now) => {
        if (id !== run) return res();
        const k = clamp((now - t0) / D, 0, 1);
        setT(lerp(from, to, ease(k)));
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
  }

  // ---------- dialogue ----------
  const dlg = $('#dialogue'), dbox = $('.dbox'), dname = $('.dname'), dtext = $('.dtext'), portraitEl = $('#portrait'), sr = $('#sr-line');
  let advance = null, curPortrait = '', holdMode = false;
  function onAdvance() { if (advance) { const a = advance; advance = null; a(); } }
  dbox.addEventListener('click', onAdvance);
  svg.addEventListener('click', () => { if (!dlg.classList.contains('hide')) onAdvance(); });

  function resolveText(t) {
    if (typeof t === 'function') return t(st);
    if (t && typeof t === 'object') return t[st.species] || '';
    return t;
  }
  async function say(line, id) {
    const who = line.who, text = resolveText(line.t);
    dlg.classList.remove('hide');
    $('#activity').hidden = true;
    const hasP = who === 'sensei' || who === 'aoi';
    dlg.classList.toggle('noportrait', !hasP);
    if (hasP && curPortrait !== who + era) { portraitEl.innerHTML = BD.art.portrait(who, era); curPortrait = who + era; }
    const C = S.CHAR[who];
    dname.innerHTML = C.name ? `${C.name}<small>${C.jp}</small>` : '';
    dname.className = 'dname ' + who;
    dtext.className = 'dtext' + (who === 'narr' ? ' narr' : '');
    dbox.classList.remove('ready');
    sr.textContent = (C.name ? C.name + ': ' : '') + text;
    await new Promise((res) => {
      if (FAST) { dtext.textContent = text; return res(); }
      let i = 0;
      const timer = setInterval(() => {
        i += 2;
        dtext.textContent = text.slice(0, i);
        if (i >= text.length) { clearInterval(timer); advance = null; res(); }
      }, 28);
      advance = () => { clearInterval(timer); dtext.textContent = text; res(); };
    });
    guard(id);
    dbox.classList.add('ready');
    if (line.j) unlock(line.j);
    await new Promise((res) => (advance = res));
    guard(id);
  }
  const hideDialogue = () => dlg.classList.add('hide');

  // ---------- journal + toast ----------
  const toastQ = [];
  let toasting = false;
  function toast(msg) {
    toastQ.push(msg);
    if (toasting) return;
    const next = () => {
      const m = toastQ.shift();
      if (!m) { toasting = false; return; }
      toasting = true;
      const el = $('#toast');
      el.innerHTML = m;
      el.classList.add('on');
      setTimeout(() => { el.classList.remove('on'); setTimeout(next, 350); }, FAST ? 200 : 2400);
    };
    next();
  }
  function unlock(j) {
    if (S.JOURNAL[j] && S.JOURNAL[j].garden) { if (BD.garden.note(j)) { toast(`<b>${era === 2 ? 'NEW!' : 'Journal'}</b> · ${esc(S.JOURNAL[j].title)}`); const jd = $('#jdot'); if (jd) jd.hidden = false; } return; }
    if (!S.JOURNAL[j] || st.journal.includes(j)) return;
    st.journal.push(j);
    save();
    toast(`<b>${era === 2 ? 'NEW!' : 'Journal'}</b> · ${esc(S.JOURNAL[j].title)}`);
    $('#jdot').hidden = false;
    if (j === 'care-moss') drawTree();
  }
  let jFilter = 'All';
  function openJournal() {
    const J = $('#journal');
    const ids = Object.keys(S.JOURNAL);
    // story notes (from the story save) plus notes found in the garden
    const sv = gctx ? loadSave() : st;
    const gj = BD.garden.isUnlocked() ? BD.garden.get().journal : [];
    const have = [...new Set([...(sv && sv.journal ? sv.journal : []), ...gj])];
    const cats = ['All', 'History', 'Care', 'Design'];
    const list = ids.filter((k) => jFilter === 'All' || S.JOURNAL[k].cat === jFilter);
    const got = list.filter((k) => have.includes(k)), locked = list.length - got.length;
    J.innerHTML = `<div class="jbook" role="dialog" aria-modal="true" aria-label="Journal">
      <div class="jhead"><h2>Journal<small>${have.length} / ${ids.length} notes</small></h2><button class="jclose">Close ✕</button></div>
      <div class="jtabs">${cats.map((c) => `<button class="jtab${c === jFilter ? ' on' : ''}" data-c="${c}">${c}</button>`).join('')}</div>
      <div class="jlist">${got.map((k) => { const e = S.JOURNAL[k]; return `<div class="jentry"><div class="cat">${e.cat}</div><h4>${esc(e.title)}</h4>${esc(e.text)}</div>`; }).join('')}
      ${locked ? `<div class="jentry locked">${locked} more ${locked === 1 ? 'note' : 'notes'} to discover…</div>` : ''}</div></div>`;
    J.hidden = false;
    $('.jclose', J).onclick = closeJournal;
    J.onclick = (e) => { if (e.target === J) closeJournal(); };
    J.querySelectorAll('.jtab').forEach((b) => (b.onclick = () => { jFilter = b.dataset.c; openJournal(); }));
    $('#jdot').hidden = true;
    $('.jclose', J).focus({ preventScroll: true });
  }
  function closeJournal() { $('#journal').hidden = true; }

  // ---------- confirm ----------
  function confirmBox(msg, okLabel, onOk) {
    const c = $('#confirm');
    c.innerHTML = `<div class="cbox" role="alertdialog" aria-modal="true"><div>${esc(msg)}</div><div class="cbtns"><button class="btn-print c-no">Cancel</button><button class="btn-print red c-ok">${esc(okLabel)}</button></div></div>`;
    c.hidden = false;
    $('.c-no', c).onclick = () => (c.hidden = true);
    $('.c-ok', c).onclick = () => { c.hidden = true; onOk(); };
    $('.c-ok', c).focus();
  }

  // ---------- cards & captions ----------
  async function dayCard(d, id) {
    const dc = $('#daycard');
    const jump = S.DAYS[d - 1].jump;
    const season = S.SEASON_LABEL[d - 1] + (jump ? ` · ${jump}` : '');
    let bg = '';
    if (era === 2) {
      let lines = '';
      for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI * 2; lines += `M${f(800 + Math.cos(a) * 300)} ${f(450 + Math.sin(a) * 220)}L${f(800 + Math.cos(a) * 1300)} ${f(450 + Math.sin(a) * 1300)}`; }
      bg = `<svg class="daycard-bg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><path d="${lines}" stroke="#111" stroke-width="3"/></svg>`;
    }
    const inner = era === 1
      ? `<div class="dc"><div class="k">${KANJI[d - 1]}日目</div><div class="e"><b>Day ${d}</b><span>${season}</span></div></div>`
      : era === 2
        ? `<div class="dc"><div class="k">${KANJI[d - 1]}日目 · ${season}</div><div class="e"><b>DAY ${d}!</b></div></div>`
        : `<div class="dc"><div class="k">${KANJI[d - 1]}日目</div><div class="e"><b>Day ${d}</b><span>${season}</span></div></div>`;
    dc.innerHTML = bg + inner;
    dc.classList.add('on');
    await sleep(1700, id);
    dc.classList.remove('on');
    await sleep(350, id);
  }
  function caption(text) { const c = $('#caption'); c.textContent = text; c.classList.toggle('on', !!text); }
  function fade(on, instant) {
    const el = $('#fade');
    if (instant) { el.style.transition = 'none'; el.classList.toggle('on', on); void el.offsetWidth; el.style.transition = ''; }
    else el.classList.toggle('on', on);
  }

  function chapterCard(e) {
    return new Promise((res) => {
      const E = S.ERAS[e];
      const c = $('#chapter');
      fade(true, true); // the game scene must never show through while the card fades in or out
      c.className = 'overlay c' + e;
      c.innerHTML = `<div class="art">${BD.art.chapterArt(e)}</div>
        <div class="inner"><div class="jp">${E.jp}</div><div class="num">CHAPTER ${E.num}</div><h2>${E.title}</h2>
        <div class="sub">${E.sub}</div><div class="style">Drawn as: ${E.style}</div><div class="tap">TAP TO CONTINUE</div></div>`;
      c.hidden = false;
      let ready = false;
      const go = () => { if (!ready) return; c.hidden = true; c.onclick = null; removeEventListener('keydown', key); res(); };
      const key = (ev) => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); go(); } };
      c.onclick = go;
      addEventListener('keydown', key);
      setTimeout(() => (ready = true), T(900));
    });
  }

  // ---------- particles (petals / leaves / snow / motes) ----------
  // One small canvas system, used by the windowsill and by the garden. Drawn to suit the art era:
  // woodblock = coloured shapes with a fine outline, ink = white with a black line, light = glowing.
  function makeParticles(cv) {
    const ctx = cv.getContext('2d');
    let mode = null, pe = 1, items = [], raf = 0, last = 0;
    const dpr = Math.min(2, devicePixelRatio || 1);
    function resize() { cv.width = cv.clientWidth * dpr || innerWidth * dpr; cv.height = cv.clientHeight * dpr || innerHeight * dpr; }
    function set(m, era) {
      mode = m; pe = era || 1; items = [];
      if (!m) { stop(); ctx.clearRect(0, 0, cv.width, cv.height); return; }
      resize();
      const n = { motes: 40, snow: 60, leaves: 16, petals: 16 }[m] || 14;
      for (let i = 0; i < n; i++) items.push(spawn(true));
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    }
    function spawn(any) {
      const W = cv.width, H = cv.height;
      if (mode === 'motes') return { x: Math.random() * W, y: any ? Math.random() * H : H + 10, r: (1 + Math.random() * 2.6) * dpr, v: (8 + Math.random() * 18) * dpr, ph: Math.random() * 6 };
      if (mode === 'snow') return { x: Math.random() * W, y: any ? Math.random() * H : -10, r: (1.4 + Math.random() * 2.8) * dpr, v: (14 + Math.random() * 22) * dpr, ph: Math.random() * 6 };
      const leafCols = ['#d4462a', '#e8722f', '#c9902a', '#b0302a'];
      return { x: Math.random() * W, y: any ? Math.random() * H : -10, r: (mode === 'leaves' ? 5 + Math.random() * 4 : 4 + Math.random() * 4) * dpr, v: (20 + Math.random() * 25) * dpr, ph: Math.random() * 6, rot: Math.random() * 6, c: leafCols[Math.floor(Math.random() * 4)] };
    }
    function leafPath(r) { // a small five-lobed maple leaf
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) { const a = -Math.PI / 2 + (k / 10) * Math.PI * 2, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath();
    }
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < items.length; i++) {
        const p = items[i];
        p.ph += dt;
        if (mode === 'motes') {
          p.y -= p.v * dt; p.x += Math.sin(p.ph * 0.8) * 10 * dt * dpr;
          const a = 0.35 + 0.35 * Math.sin(p.ph * 2);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
          g.addColorStop(0, `rgba(255,250,215,${a})`); g.addColorStop(1, 'rgba(255,230,160,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, 7); ctx.fill();
          if (p.y < -20) items[i] = spawn(false);
          continue;
        }
        if (mode === 'snow') {
          p.y += p.v * dt; p.x += Math.sin(p.ph * 0.9) * 12 * dt * dpr;
          if (pe === 3) { const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3); g.addColorStop(0, 'rgba(232,244,255,.95)'); g.addColorStop(1, 'rgba(180,220,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3, 0, 7); ctx.fill(); }
          else { ctx.fillStyle = '#fff'; ctx.strokeStyle = pe === 2 ? '#111' : 'rgba(90,100,120,.6)'; ctx.lineWidth = (pe === 2 ? 1 : 0.6) * dpr; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.stroke(); }
          if (p.y > cv.height + 10) items[i] = spawn(false);
          continue;
        }
        // petals and leaves drift down, turning
        p.y += p.v * dt; p.x += Math.sin(p.ph) * 18 * dt * dpr + 10 * dt * dpr; p.rot += dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        const fill = pe === 2 ? (mode === 'leaves' ? '#bdbdbd' : '#fff') : mode === 'leaves' ? p.c : '#f2b8c0';
        ctx.fillStyle = fill; ctx.strokeStyle = pe === 2 ? '#111' : pe === 3 ? 'rgba(255,255,255,.7)' : mode === 'leaves' ? '#5a2014' : '#7a3a40';
        ctx.lineWidth = (pe === 2 ? 1.2 : 0.8) * dpr;
        if (pe === 3) { ctx.shadowColor = mode === 'leaves' ? '#ffb070' : '#ff9fd0'; ctx.shadowBlur = 10 * dpr; }
        if (mode === 'leaves') leafPath(p.r); else { ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, 7); }
        ctx.fill(); ctx.stroke(); ctx.restore();
        if (p.y > cv.height + 20) items[i] = spawn(false);
      }
      raf = requestAnimationFrame(loop);
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; }
    return { set, stop, resize };
  }
  const particles = makeParticles($('#particles'));
  const gParticles = makeParticles($('#gparticles'));
  // the garden's season, as particles: petals in spring, leaves in autumn, snow in winter (motes in the Light style)
  const seasonParticles = (se, e) => (se === 'winter' ? 'snow' : se === 'autumn' ? 'leaves' : e === 3 ? 'motes' : se === 'spring' ? 'petals' : null);
  function particleMode(d) {
    const e = eraOf(d);
    particles.set(e === 3 ? 'motes' : e === 1 && S.SEASONS[d - 1] === 'spring' ? 'petals' : null);
  }

  // ---------- hands-on: water ----------
  // 0 = dry and pale, 1 = soaked and dark. Kept for the rest of the visit (drawTree reapplies it).
  function soilTint(k) {
    soilWet = clamp(k, 0, 1);
    svg.querySelectorAll('.soil-wet').forEach((el) => el.setAttribute('opacity', f(soilWet * 0.85 * 100) / 100));
  }
  function panel(html) { const p = $('#activity'); p.innerHTML = html; p.hidden = false; hideDialogue(); return p; }

  // Mistakes are tracked in the save so the epilogue (and sensei) can remember them. Old saves lack it.
  const mist = () => (st.mist = Object.assign({ overwater: 0, leftDry: 0, wrongCut: 0, feeder: 0 }, st.mist || {}));
  const senseiNote = (t) => `<div class="sensei-note"><b>Haruki-sensei</b> ${esc(t)}</div>`;

  async function water(act, id) {
    const [lo, hi] = act.zone;
    const damp = !!act.damp;
    const rate = act.rate || 0.26; // fraction per second; slower inside the target zone so it is fair
    let rootsRes = null;
    if (act.roots) { rootsRes = await rootTrim(id); guard(id); }
    const P = panel(`<div class="prompt">${era === 2 ? 'POUR IT!' : 'Water the tree'}</div>
      <div class="hint" id="whint"></div><div id="wnote"></div>
      <div class="gauge" data-lo="${lo}" data-hi="${hi}"><div class="track"><div class="zone" style="left:${lo * 100}%;width:${(hi - lo) * 100}%"></div><div class="fill"></div></div>
      <span class="lbl" style="left:${((lo + hi) / 2) * 100}%">water reaches the roots</span></div>
      <div class="wbtns"><button class="hold" aria-label="Hold to pour water">Hold to pour</button>${act.tutorial ? '' : '<button class="leave">Leave it today</button>'}</div>`);
    const hint = $('#whint'), note = $('#wnote'), fill = $('.fill', P), btn = $('.hold', P), gauge = $('.gauge', P), leaveBtn = $('.leave', P);
    const soilY = BD.scene.SILL_Y - lastPot.h;
    const fx = $('#fx', svg);
    if (damp) soilTint(0.62); // still dark from the night's rain
    const howTo = 'Hold the button (or Space) to pour. Let go when the water reaches the green zone.';
    const feel = damp ? 'Cool and dark, and it sticks to your finger. Still damp from the night.' : 'Dry and pale on top, barely cool underneath. Time to water.';

    // touch the soil: required on the first day, offered on every other watering day
    let touched = false;
    const ring = () => {
      fx.innerHTML = `<g class="soil-hit"><ellipse class="ring" cx="500" cy="${soilY + 2}" rx="${lastPot.w * 0.42}" ry="16" fill="${era === 2 ? 'none' : 'rgba(255,220,120,.25)'}" stroke="${era === 2 ? '#111' : '#f0b030'}" stroke-width="4" stroke-dasharray="10 6"/>
        <ellipse cx="500" cy="${soilY}" rx="${lastPot.w * 0.5}" ry="40" fill="transparent"/></g>`;
      return new Promise((res) => ($('.soil-hit', fx).onclick = (e) => { e.stopPropagation(); touched = true; fx.innerHTML = ''; res(); }));
    };
    if (act.tutorial) {
      btn.disabled = true;
      hint.textContent = 'First, touch the soil to feel if it is dry.';
      await ring();
      guard(id);
      hint.textContent = feel;
      await sleep(1600, id);
      btn.disabled = false;
      hint.textContent = howTo;
    } else {
      hint.textContent = act.hint || 'Touch the soil to check it. Then water, or leave it for today.';
      ring().then(() => { if (id === run && !finishedFlag) hint.textContent = feel; });
    }
    let finishedFlag = false;

    let pm = null, can = null, stream = null;
    const drip = $('#dripG', svg);
    const dripCol = era === 2 ? '#111' : era === 3 ? '#9ff0ff' : '#5f8fcf';
    drip.innerHTML = [-0.22, 0.05, 0.25].map((x, i) => `<circle cx="${f(x * lastPot.w)}" cy="${lastPot.drip}" r="3" fill="${dripCol}" opacity="0"><animate attributeName="cy" values="${lastPot.drip};${lastPot.drip + 22}" dur=".9s" begin="${i * 0.3}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0" dur=".9s" begin="${i * 0.3}s" repeatCount="indefinite"/></circle>`).join('');
    drip.style.display = 'none';
    // the can comes off the sill only when you start to pour
    const takeCan = () => {
      if (pm) return;
      fx.innerHTML = '';
      $('#canRest', svg).style.display = 'none';
      // the rose pours onto the left part of the soil, clear of the trunk
      const roseX = 500 - clamp(lastPot.w * 0.3, 22, 80);
      const canK = clamp(lastPot.w / 330, 0.5, 0.8);
      pm = BD.scene.pourMarkup(era, roseX, soilY, canK);
      fx.innerHTML = pm.svg;
      can = $('#pourCan', fx); stream = $('#stream', fx);
    };

    let level = 0, holding = false, busy = false, done = false, tries = 0, tilt = 0, left = false, over = false;
    const wet0 = soilWet;
    let rafId = 0, last = performance.now();
    const render = () => {
      fill.style.width = level * 100 + '%';
      gauge.dataset.level = level.toFixed(3);
      soilTint(Math.max(wet0, level / hi));
      drip.style.display = level > lo * 0.92 ? '' : 'none';
      if (can) { can.setAttribute('transform', pm.pose(ease(tilt))); stream.setAttribute('opacity', tilt > 0.85 && holding ? 1 : 0); }
    };
    let resolveDone;
    const finished = new Promise((r) => (resolveDone = r));
    const finish = () => { done = true; finishedFlag = true; btn.disabled = true; if (leaveBtn) leaveBtn.disabled = true; resolveDone(); };
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (id !== run) return;
      tilt = clamp(tilt + (holding ? 1 : -1) * dt * 5, 0, 1); // tip the can toward the soil, then back
      if (holding && !busy && tilt > 0.85) {
        level = Math.min(1, level + dt * (level >= lo && level <= hi ? rate * 0.62 : rate));
        if (damp && level > 0.08) {
          // watering soil that is still wet: sensei stops you, gently
          holding = false; btn.classList.remove('on'); busy = true; over = true;
          mist().overwater++;
          hint.textContent = '';
          note.innerHTML = senseiNote('Wait. Touch the soil first: it is still damp from the night. Roots need air too. If the pot stays wet, they cannot breathe.');
          setTimeout(finish, T(2600));
        } else if (level >= 1) release();
      }
      render();
      if (!done) rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    function press(e) { if (e) e.preventDefault(); if (busy || done || btn.disabled) return; takeCan(); holding = true; btn.classList.add('on'); }
    function release() {
      if (!holding) return;
      holding = false; btn.classList.remove('on');
      if (level < lo) {
        hint.textContent = level < lo * 0.5 ? 'Only the surface is wet. Keep pouring.' : 'Almost. The water hasn’t reached the bottom yet. Pour a little more.';
      } else if (level <= hi) {
        hint.textContent = era === 2 ? 'PERFECT! Water drips from the drainage holes.' : 'Water drips from the drainage holes. The roots are soaked.';
        finish();
      } else {
        tries++;
        busy = true;
        hint.textContent = act.gentle ? 'Too fast! New soil washes out if you rush it. Let it drain, then pour slowly.' : 'Too much at once! Water is spilling over the rim. Let it drain, then try again, a little gentler.';
        const from = level, t0 = performance.now();
        const drain = (now) => {
          const k = clamp((now - t0) / T(1500), 0, 1);
          level = from * (1 - k);
          if (k < 1) requestAnimationFrame(drain);
          else { busy = false; hint.textContent = 'Drained. Try again: hold, and let go in the green zone.'; }
        };
        requestAnimationFrame(drain);
      }
    }
    if (leaveBtn) leaveBtn.onclick = () => {
      if (busy || done) return;
      if (damp) {
        left = true;
        hint.textContent = touched ? 'You leave the can on the sill. The roots can breathe today.' : 'You leave the can on the sill.';
        finish();
      } else {
        mist().leftDry++;
        note.innerHTML = senseiNote(touched ? 'Touch it again. It is dry all the way down. Today it needs a full drink.' : 'Touch the soil before you decide. It is pale and dry. Today it needs a full drink.');
        hint.textContent = howTo;
      }
    };
    btn.addEventListener('pointerdown', press);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, release));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    holdMode = true;
    const kd = (e) => { if (e.code === 'Space' && !e.repeat && $('#journal').hidden) { press(e); } };
    const ku = (e) => { if (e.code === 'Space') release(); };
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    try {
      await Promise.race([finished, new Promise((_, rej) => { const chk = setInterval(() => { if (id !== run) { clearInterval(chk); rej(new Abort()); } if (done) clearInterval(chk); }, 200); })]);
    } finally {
      holdMode = false;
      removeEventListener('keydown', kd); removeEventListener('keyup', ku);
      cancelAnimationFrame(rafId);
    }
    if (can) { stream.setAttribute('opacity', 0); can.setAttribute('transform', pm.pose(0)); }
    await sleep(1600, id);
    fx.innerHTML = '';
    drip.style.display = 'none';
    $('#canRest', svg).style.display = '';
    st.waterTries += tries;
    save();
    return { tries, left, over, touched, roots: rootsRes };
  }

  // ---------- hands-on: root trim (repotting day) ----------
  // A close-up of the root ball in the panel. Cut the circling and over-long roots; leave the fine feeder roots.
  async function rootTrim(id) {
    const c = era === 2 ? { soil: '#e4e4e4', soilD: '#bdbdbd', root: '#fff', line: '#111', bad: '#fff', bg: '#fff' }
      : era === 3 ? { soil: '#3b2a44', soilD: '#2a1d33', root: '#ffd9a8', line: '#ffd9a8', bad: '#ffd9a8', bg: 'rgba(20,10,40,.6)' }
        : { soil: '#6b4a32', soilD: '#4f3524', root: '#d9b48a', line: '#24170f', bad: '#d9b48a', bg: '#efe3c6' };
    const ow = era === 3 ? 0 : era === 2 ? 1.6 : 1.1;
    const roots = [
      { k: 'circle', d: 'M-96 70C-110 108 -60 132 0 132C58 132 104 110 98 72', w: 5 },
      { k: 'circle', d: 'M-70 112C-40 126 30 128 70 112C96 100 104 86 100 70', w: 4 },
      { k: 'long', d: 'M-40 128C-46 150 -36 168 -48 190', w: 4.5 },
      { k: 'long', d: 'M44 128C52 152 40 170 54 192', w: 4 },
      { k: 'feeder', d: 'M-104 40c-10 2 -16 -2 -22 4M-104 40c-9 8 -14 6 -18 14M-104 40c-12 -3 -15 -9 -21 -8', w: 1.4 },
      { k: 'feeder', d: 'M104 46c10 0 16 -4 22 2M104 46c9 7 14 6 18 13M104 46c11 -4 15 -10 21 -9', w: 1.4 },
      { k: 'feeder', d: 'M-10 130c-4 10 -1 15 -7 21M-10 130c3 9 8 12 7 19M-10 130c-9 6 -14 6 -17 12', w: 1.4 },
    ];
    const P = panel(`<div class="prompt">${era === 2 ? 'TRIM THE ROOTS!' : 'Trim the roots'}</div>
      <div class="hint" id="rhint">Cut the thick roots that circle the pot or hang too long. Leave the fine feeder roots: they drink for the tree.</div><div id="rnote"></div>
      <svg class="rootball" viewBox="-150 -6 300 206" role="group" aria-label="Root ball">
        <rect x="-150" y="-6" width="300" height="206" fill="${c.bg}" rx="8"/>
        <path d="M-12 -6L-14 30H14L12 -6Z" fill="${era === 2 ? '#fff' : era === 3 ? '#8a6a5a' : '#55402f'}" stroke="${c.line}" stroke-width="${ow || 0}"/>
        <path d="M-104 30Q-112 92 -88 118Q0 142 88 118Q112 92 104 30Q0 18 -104 30Z" fill="${c.soil}" stroke="${c.line}" stroke-width="${ow * 1.4}"/>
        <path d="M-96 60Q0 80 96 60M-90 92Q0 112 90 92" stroke="${c.soilD}" stroke-width="3" fill="none" opacity=".7"/>
        ${roots.map((r, i) => `<g class="root" data-i="${i}" role="button" aria-label="${r.k === 'feeder' ? 'fine root' : 'thick root'}">
          ${ow ? `<path d="${r.d}" stroke="${c.line}" stroke-width="${r.w + ow * 2}" fill="none" stroke-linecap="round"/>` : ''}
          <path class="rl" d="${r.d}" stroke="${r.k === 'feeder' ? c.root : c.bad}" stroke-width="${r.w}" fill="none" stroke-linecap="round"${era === 3 ? ' filter="url(#glow)"' : ''}/>
          <path d="${r.d}" stroke="transparent" stroke-width="${r.k === 'feeder' ? 22 : 26}" fill="none" stroke-linecap="round"/></g>`).join('')}
      </svg>`);
    const need = roots.filter((r) => r.k !== 'feeder').length;
    let cut = 0, wrong = 0;
    await new Promise((res, rej) => {
      P.querySelectorAll('.root').forEach((el) => {
        el.addEventListener('click', () => {
          if (el.classList.contains('cut') || id !== run) return;
          const r = roots[+el.dataset.i];
          el.classList.add('cut');
          if (r.k === 'feeder') {
            wrong++; mist().feeder++;
            $('#rnote').innerHTML = senseiNote('Ah, not those. The fine hairs are feeder roots: they do the drinking. Cut only the thick ones that circle or hang down.');
          } else {
            cut++;
            $('#rhint').textContent = cut >= need ? 'Clean. The tree goes back into its pot with fresh, gritty soil.' : `Good. (${cut} / ${need})`;
            if (cut >= need) res();
          }
        });
      });
      const chk = setInterval(() => { if (id !== run) { clearInterval(chk); rej(new Abort()); } if (cut >= need) clearInterval(chk); }, 200);
    });
    save();
    await sleep(1400, id);
    return { wrong };
  }

  // ---------- hands-on: wiring (after the style choice) ----------
  // Drag along the red line on the trunk, from the soil up, to wrap copper wire around it (or hold Space).
  async function wire(id) {
    drawTree();
    const line = lastRender.trunkLine;
    if (!line || line.length < 3) return {};
    // densify the trunk line so progress moves smoothly
    const pts = [];
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < 4; k++) { const t = k / 4; pts.push(line[i].map((v, j) => lerp(v, line[i + 1][j], t))); }
    pts.push(line[line.length - 1]);
    const n = pts.length - 1;
    const sg = $('#shootsG', svg);
    const red = era === 2 ? '#111' : era === 3 ? '#bff' : '#b8322a';
    const copper = era === 2 ? '#111' : era === 3 ? '#ffb070' : '#c0692c';
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('');
    sg.innerHTML = `<g id="wireG"><path d="${path}" fill="none" stroke="${red}" stroke-width="3" stroke-dasharray="7 7" opacity=".85" stroke-linecap="round"/>
      <path id="wireCoil" fill="none" stroke="${copper}" stroke-width="${era === 2 ? 2.2 : 2.6}" stroke-linecap="round"/>
      <circle id="wireTip" cx="${f(pts[0][0])}" cy="${f(pts[0][1])}" r="11" fill="${era === 2 ? '#fff' : 'rgba(255,200,120,.35)'}" stroke="${copper}" stroke-width="2.5"><animate attributeName="r" values="9;13;9" dur="1.2s" repeatCount="indefinite"/></circle>
      <path d="${path}" stroke="transparent" stroke-width="44" fill="none" class="wirehit" style="cursor:pointer"/></g>`;
    const coil = $('#wireCoil', sg), tip = $('#wireTip', sg);
    const P = panel(`<div class="prompt">${era === 2 ? 'WIRE IT!' : 'Wire the trunk'}</div>
      <div class="hint" id="wihint">Drag along the red line, from the soil up, to wrap the copper wire around the trunk. (Or hold Space.)</div>
      <div class="gauge"><div class="track"><div class="fill"></div></div></div>`);
    const fillEl = $('.fill', P);
    let prog = 0, drag = false, resolveW;
    const draw = () => {
      // a coil: the wire crosses the trunk at a steady angle, about every 9 units
      let d = '', side = 1;
      for (let i = 0; i <= prog; i += 2) {
        const p = pts[i], q = pts[Math.min(n, i + 1)];
        let tx = q[0] - p[0], ty = q[1] - p[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
        const r = Math.max(2.5, p[2] + 1.2);
        d += `${i ? 'L' : 'M'}${f(p[0] - ty * r * side)} ${f(p[1] + tx * r * side)}`;
        side = -side;
      }
      coil.setAttribute('d', d);
      tip.setAttribute('cx', f(pts[prog][0])); tip.setAttribute('cy', f(pts[prog][1]));
      fillEl.style.width = (prog / n) * 100 + '%';
      if (prog >= n && resolveW) { const r = resolveW; resolveW = null; r(); }
    };
    const local = (e) => { const m = sg.getScreenCTM(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, p.y]; };
    const tolerance = () => 30 / Math.max(0.3, (sg.getScreenCTM() || { a: 1 }).a); // about 30 screen px
    const onDown = (e) => { const [x, y] = local(e); if (Math.hypot(x - pts[prog][0], y - pts[prog][1]) < tolerance() * 1.5) { drag = true; e.preventDefault(); } };
    const onMove = (e) => {
      if (!drag) return;
      const [x, y] = local(e);
      let best = -1, bd = tolerance();
      for (let i = prog; i <= Math.min(n, prog + 10); i++) { const dd = Math.hypot(x - pts[i][0], y - pts[i][1]); if (dd < bd) { bd = dd; best = i; } }
      if (best > prog) { prog = best; draw(); }
      else if (best < 0) $('#wihint').textContent = 'Stay on the red line. Start again from where the wire ends.';
    };
    const onUp = () => { drag = false; };
    svg.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
    let spaceT = 0;
    holdMode = true;
    const kd = (e) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); clearInterval(spaceT); spaceT = setInterval(() => { if (prog < n) { prog = Math.min(n, prog + Math.max(1, Math.round(n / 60))); draw(); } }, T(45)); } };
    const ku = (e) => { if (e.code === 'Space') clearInterval(spaceT); };
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    svg.style.touchAction = 'none';
    try {
      await new Promise((res, rej) => { resolveW = res; draw(); const chk = setInterval(() => { if (id !== run) { clearInterval(chk); rej(new Abort()); } if (!resolveW) clearInterval(chk); }, 200); });
    } finally {
      holdMode = false; clearInterval(spaceT); svg.style.touchAction = '';
      svg.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp);
      removeEventListener('keydown', kd); removeEventListener('keyup', ku);
    }
    tip.remove();
    $('#wireG path', sg).remove(); // the red guide goes; the copper wire stays for the rest of the visit
    $('#wihint').textContent = era === 2 ? 'WIRED! The trunk will follow the line as it grows.' : 'Wired. Over the coming months the trunk will follow the line.';
    await sleep(1500, id);
    return { wired: true };
  }

  // ---------- hands-on: prune ----------
  async function prune(act, id) {
    const sh = BD.tree.shoots(opts(), lastRender, act.n, st.day, act.keep);
    if (!sh.length) return { cut: 0 };
    const need = sh.filter((s) => s.kind === 'cut').length;
    const label = (n) => act.keep ? `Not every shoot should go. Cut only the ones that need it. (${n} / ${need})` : `${era === 2 ? 'Snip the shoots!' : 'Tap the glowing shoots to prune them.'} (${n} / ${need})`;
    const P = panel(`<div class="prompt">${era === 2 ? 'PRUNE!' : 'Prune the long shoots'}</div><div class="hint" id="phint">${label(0)}</div><div id="pnote"></div>
      <div class="hint" style="opacity:.8;font-size:14px">${(act.tip && typeof act.tip === 'object' ? act.tip[st.species] : act.tip) || { pine: 'Black pine: pinch back the long candles.', maple: 'Maple: cut back to one or two pairs of leaves.', juniper: 'Juniper: cut inside the foliage with scissors, never shear it flat.' }[st.species]}</div>`);
    const sg = $('#shootsG', svg);
    sg.innerHTML = sh.map((s) => `<g class="shoot" data-id="${s.id}" role="button" aria-label="shoot">${s.svg}</g>`).join('');
    let cut = 0, wrong = 0;
    const WRONG = {
      branch: 'Ah. That one was a branch, not a shoot. Woody, growing into an empty space: the design needed it there. It will take a few years to grow another. Look before you cut.',
      bud: { maple: 'Hm. That was next spring’s bud. No new leaves there next year now. The tree has others, but buds are promises. Leave them.', pine: 'Hm. That fat bud was next year’s candle. The tree has others, but leave the buds: they are next spring.', juniper: 'Hm. That small tip was new growth the pad needed to fill in. The tree will recover. Cut only what sticks out.' }[st.species],
    };
    await new Promise((res, rej) => {
      sg.querySelectorAll('.shoot').forEach((el, i) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          if (el.classList.contains('cut') || id !== run) return;
          el.classList.add('cut');
          snipFx(sh[i].x, sh[i].y);
          if (sh[i].kind !== 'cut') {
            wrong++; mist().wrongCut++;
            (st.mist.cuts = st.mist.cuts || []).push(sh[i].kind);
            $('#pnote').innerHTML = senseiNote(WRONG[sh[i].kind]);
            save();
            return;
          }
          cut++;
          $('#phint').textContent = label(cut);
          if (cut >= need) res();
        });
      });
      const chk = setInterval(() => { if (id !== run) { clearInterval(chk); rej(new Abort()); } if (cut >= need) clearInterval(chk); }, 200);
    });
    guard(id);
    $('#phint').textContent = era === 2 ? 'CLEAN!' : 'Clean lines. Light can reach the inner branches now.';
    st.ramif += 1; st.pruned += cut;
    // the shoots that should have stayed stay on the tree; leave the panel up a moment longer if sensei spoke
    sg.querySelectorAll('.shoot:not(.cut)').forEach((el) => el.classList.add('kept'));
    await sleep(wrong ? 2400 : 1000, id);
    sg.innerHTML = '';
    drawTree(null, true);
    await sleep(900, id);
    return { cut, wrong };
  }
  function snipFx(x, y) {
    const sg = $('#shootsG', svg);
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'snipfx');
    if (era === 2) g.innerHTML = `<g transform="translate(${f(x)} ${f(y - 14)}) rotate(-12)"><path d="M-38 -4 L-30 -18 L-14 -12 L-6 -26 L6 -14 L22 -22 L26 -8 L42 -6 L30 6 L36 18 L18 14 L8 26 L-2 12 L-18 20 L-20 6 L-36 8Z" fill="#fff" stroke="#111" stroke-width="2.5"/><text x="0" y="6" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="20" fill="#111">SNIP!</text></g>`;
    else if (era === 3) g.innerHTML = `<g transform="translate(${f(x)} ${f(y)})" filter="url(#glow)">${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `<path d="M${f(Math.cos(a) * 6)} ${f(Math.sin(a) * 6)}L${f(Math.cos(a) * 20)} ${f(Math.sin(a) * 20)}" stroke="#bffcff" stroke-width="2.5" stroke-linecap="round"/>`; }).join('')}<circle r="5" fill="#fff"/></g>`;
    else g.innerHTML = `<g transform="translate(${f(x)} ${f(y - 6)})"><rect x="-13" y="-13" width="26" height="26" rx="3" fill="#c23a28" transform="rotate(-6)"/><text x="0" y="6" text-anchor="middle" font-family="'Shippori Mincho',serif" font-size="16" font-weight="800" fill="#fbeedd">切</text></g>`;
    sg.appendChild(g);
    setTimeout(() => g.remove(), 950);
  }

  // ---------- hands-on: choice ----------
  async function choice(act, id) {
    const key = act.key;
    const P = panel(`<div class="prompt">${esc(act.prompt)}</div>
      <div class="hint choice-hint">Tap an option to preview it on your tree, then confirm.</div>
      <div class="options">${act.options.map((o) => `<button class="opt" data-id="${o.id}"><b>${esc(o.label)}</b><span class="jp">${esc(o.jp)}</span><span class="desc">${esc(o.desc)}</span></button>`).join('')}</div>
      <button class="confirm" disabled>Confirm</button>`);
    let sel = null;
    const preview = (v) => {
      const over = { [key]: v };
      if (key === 'style') { over.guide = true; over.wb = 1; }
      drawTree(over, false);
    };
    P.querySelectorAll('.opt').forEach((b) => (b.onclick = () => {
      sel = b.dataset.id;
      P.querySelectorAll('.opt').forEach((x) => x.classList.toggle('sel', x === b));
      $('.confirm', P).disabled = false;
      preview(sel);
    }));
    await new Promise((res, rej) => {
      $('.confirm', P).onclick = () => { if (sel) res(); };
      const chk = setInterval(() => { if (id !== run) { clearInterval(chk); rej(new Abort()); } }, 200);
      $('.confirm', P).addEventListener('click', () => clearInterval(chk));
    });
    guard(id);
    st.choices[key] = sel;
    save();
    drawTree(null, false);
    return { choice: sel };
  }

  // ---------- day loop ----------
  async function playDay() {
    const id = ++run;
    const d = st.day;
    const D = S.DAYS[d - 1];
    timeT = 0.04;
    setEra(eraOf(d), D.scene);
    setT(0.04);
    hideDialogue();
    $('#activity').hidden = true;
    caption('');
    updateHud();
    soilWet = 0; // each visit starts with the surface dried out
    drawTree();
    BD.scene.setOvercast(svg, era, !!D.overcast);
    particleMode(d);
    fade(false);
    await dayCard(d, id);
    for (let i = 0; i < D.intro.length; i++) {
      animT(Math.min(0.42, 0.06 + i * 0.045), 900, id);
      await say(D.intro[i], id);
    }
    animT(0.48, 1200, id);
    let res;
    if (D.act.type === 'water') res = await water(D.act, id);
    else if (D.act.type === 'prune') res = await prune(D.act, id);
    else res = await choice(D.act, id);
    guard(id);
    if (D.act.wire) { await wire(id); guard(id); }
    $('#activity').hidden = true;
    const after = D.after(st, res);
    for (const line of after) { animT(Math.min(0.62, timeT + 0.05), 900, id); await say(line, id); }
    hideDialogue();
    await passTime(d, id);
    guard(id);
    if (d === 15) { st.done = true; save(); fade(false); return epilogue(); }
    st.day = d + 1;
    save();
    if (eraOf(st.day) !== eraOf(d)) { await chapterCard(eraOf(st.day)); guard(id); }
    return playDay();
  }

  async function passTime(d, id) {
    caption(S.PASS[d - 1]);
    $('#shootsG', svg).innerHTML = ''; // the wire comes off before it bites into the bark
    const g0 = gOf(d), g1 = d < 15 ? gOf(d + 1) : g0;
    const tA = animT(1, 3600, id);
    if (g1 > g0) {
      for (let i = 1; i <= 3; i++) {
        await sleep(1000, id);
        soilWet *= 0.55; // the soil slowly dries as time passes
        drawTree({ g: lerp(g0, g1, i / 3), season: i === 3 ? S.SEASONS[d] : S.SEASONS[d - 1] }, true);
      }
    }
    await tA;
    guard(id);
    await sleep(d === 15 ? 1500 : 700, id);
    caption('');
    fade(true);
    await sleep(1000, id);
  }

  function updateHud() {
    if (gctx) {
      const se = BD.garden.season();
      $('#daylabel').innerHTML = `Your Garden · 庭<small>${BD.garden.dayLabel()} · ${BD.tree.SPECIES[st.species].name}</small>`;
      return;
    }
    const jump = S.DAYS[st.day - 1].jump;
    $('#daylabel').innerHTML = `Day ${st.day} <span style="opacity:.6">/ 15</span>${jump ? ` <span class="jump">· ${jump}</span>` : ''}<small>${S.SEASON_LABEL[st.day - 1]} · ${BD.tree.SPECIES[st.species].name}</small>`;
  }

  function stopRun() {
    run++;
    advance = null;
    hideDialogue();
    $('#activity').hidden = true;
    caption('');
    fade(false);
    $('#daycard').classList.remove('on');
    $('#chapter').hidden = true;
    const fx = $('#fx', svg); if (fx) fx.innerHTML = '';
    const sg = $('#shootsG', svg); if (sg) sg.innerHTML = '';
    const cr = $('#canRest', svg); if (cr) cr.style.display = '';
  }

  async function startGame(isNew) {
    stopRun();
    show('game');
    era = 0; sceneKey = '';
    setEra(eraOf(st.day), S.DAYS[st.day - 1].scene);
    setT(0.04);
    drawTree();
    cancelAnimationFrame(zoomRaf); zoom = zoomTarget; applyZoom(zoom); // start framed, no zoom sweep
    updateHud();
    $('#jdot').hidden = true;
    await chapterCard(eraOf(st.day));
    playDay().catch((e) => { if (!(e instanceof Abort)) console.error(e); });
  }

  // ---------- epilogue ----------
  function epilogue() {
    stopRun();
    show('epilogue');
    setBodyEra(3);
    const sp = BD.tree.SPECIES[st.species];
    const base = { species: st.species, seed: st.seed, g: 1, style: st.choices.style || 'informal', sweep: st.choices.sweep, sun: st.choices.sun, season: 'late', ramif: st.ramif };
    const bgs = {
      1: `<rect x="-300" y="-470" width="600" height="640" fill="#efe3c6"/><rect x="-300" y="-470" width="600" height="120" fill="url(#bokashi-e)"/><circle cx="170" cy="-330" r="44" fill="#c23a28"/><rect x="-300" y="60" width="600" height="110" fill="#b08a5a"/><rect x="-300" y="-470" width="600" height="640" fill="#fff" filter="url(#paperfx)" opacity=".5"/>`,
      2: `<rect x="-300" y="-470" width="600" height="640" fill="#fff"/><rect x="-300" y="-470" width="600" height="200" fill="#efefef"/><rect x="-300" y="60" width="600" height="110" fill="#dcdcdc"/><path d="M-300 60H300" stroke="#111" stroke-width="3"/>`,
      3: `<rect x="-300" y="-470" width="600" height="640" fill="url(#epi3)"/><circle cx="-160" cy="-320" r="120" fill="#fff" opacity=".12"/><rect x="-300" y="60" width="600" height="110" fill="#2a1f3a" opacity=".7"/>`,
    };
    const trip = [1, 2, 3].map((e) => {
      const t = BD.tree.render(Object.assign({}, base, { era: e }));
      const p = BD.tree.pot(st.potDesign || st.choices.pot || 'rect', e);
      return `<figure class="p${e}"><svg viewBox="-300 -470 600 640" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id="bokashi-e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22386a"/><stop offset="1" stop-color="#22386a" stop-opacity="0"/></linearGradient>
        <linearGradient id="epi3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f8a"/><stop offset=".6" stop-color="#d86aa0"/><stop offset="1" stop-color="#ffb070"/></linearGradient></defs>
        ${bgs[e]}<g transform="translate(0 ${60 - p.h})">${p.defs}${p.soil}${t.svg}${BD.tree.moss(e, p.w, 1, st.seed)}${p.body}</g></svg>
        <figcaption>${['WOODBLOCK', 'INK', 'LIGHT'][e - 1]}</figcaption></figure>`;
    }).join('');
    const label = (opts, id) => (opts.find((o) => o.id === id) || { label: '—' }).label;
    const styleName = { formal: 'formal upright', informal: 'informal upright', windswept: 'windswept' }[st.choices.style] || 'young';
    const potLabel = st.potDesign ? BD.pots.describe(st.potDesign) : (BD.tree.POTS[st.choices.pot] || { name: 'Clay pot' }).name;
    // inside a sentence: species and glaze names keep their capitals ("Japanese maple", "Shino white")
    const potName = st.potDesign ? BD.pots.phrase(st.potDesign) : potLabel.toLowerCase();
    const total = Object.keys(S.JOURNAL).filter((k) => !S.JOURNAL[k].garden).length;
    // reaching the epilogue unlocks Your Garden, and the finished tree moves in
    BD.garden.markUnlocked();
    BD.garden.adopt(st);
    // where the tree is now: on the shelves, or waiting on Sensei's bench
    const same = (t) => t.fromStory && t.species === st.species && t.seed === st.seed;
    const adopted = BD.garden.get().trees.some(same) ? true : BD.garden.get().bench.some((t) => same(t) && t.waiting) ? 'full' : null;
    // what the player's choices did to the tree, remembered kindly
    const sunNote = {
      pine: { full: 'Years of full sun kept its needles short and its pads tight.', morning: 'With only morning sun its needles grew a little long, but the pads stayed full.', shade: 'In the shade it grew sparse and leggy, needles stretched toward the light. Sensei calls it “a pine with long arms”. It has its own charm.' },
      maple: { full: 'Every summer the full sun crisps its leaf edges brown. Every autumn it turns the deepest red in the garden. A fair trade.', morning: 'Morning sun and afternoon shade kept its leaves fresh all summer and red in autumn.', shade: 'In bright shade its leaves grew large and soft, and its autumn colour leans gold.' },
      juniper: { full: 'In full sun and moving air its foliage grew dense and strong.', morning: 'Its foliage grew a little looser and paler than a sun-grown juniper. It never seemed to mind.', shade: 'In the shade its foliage stayed sparse, but it forgave you, as Sensei said it would.' },
    }[st.species][st.choices.sun] || '';
    const m = st.mist || {};
    const slips = [];
    if (m.wrongCut) slips.push(m.wrongCut === 1 ? 'one cut you would take back' : `${m.wrongCut} cuts you would take back`);
    if (m.feeder) slips.push('a few feeder roots snipped by mistake');
    if (m.overwater) slips.push('a watering on a day the soil was still damp');
    const slipNote = slips.length ? `There were slips along the way: ${slips.join(', ').replace(/, ([^,]*)$/, ' and $1')}. The tree grew past every one of them. Trees forgive us, slowly.` : 'You never cut what the tree needed, and you never drowned it. Sensei will not say so out loud, but he noticed.';
    $('#epilogue').innerHTML = `<div class="wrap">
      <div class="jp">終章 · EPILOGUE</div>
      <h1>Many springs later</h1>
      <div class="trip">${trip}</div>
      <div class="epi-text">
        <p>Haruki-sensei still reads the soil each morning before he reads the newspaper. These days he mostly watches from the bench and lets Aoi do the cutting.</p>
        <p>Aoi kept the old white pine alive through its first winter in her care. Her bonsai manga, the one that started in a sketchbook on this windowsill, now has readers in countries she has never visited.</p>
        <p>Your ${sp.phrase} — ${styleName}, in its ${esc(potName)} — still sits by the window in Ōmiya when it is not out on the bench. ${sunNote} It will very likely outlive everyone in this story. That was always the point.</p>
        <p>${slipNote}</p>
        <p>Three pictures of one tree: a woodblock print, a manga panel, a glowing screen. The way people draw bonsai keeps changing. The way you care for it hasn’t: look at the soil, water deeply, cut a little, and wait.</p>
      </div>
      <div class="stats">
        <div class="stat"><b>Tree</b><span>${sp.name}</span></div>
        <div class="stat"><b>Style</b><span>${label(BD.story.DAYS[3].act.options, st.choices.style)}</span></div>
        <div class="stat"><b>Pot</b><span>${esc(potLabel)}</span></div>
        <div class="stat"><b>Light</b><span>${label(BD.story.DAYS[1].act.options, st.choices.sun)}</span></div>
        <div class="stat"><b>Branches</b><span>${label(BD.story.DAYS[12].act.options, st.choices.sweep)}</span></div>
        <div class="stat"><b>Shoots pruned</b><span>${st.pruned}</span></div>
        <div class="stat"><b>Journal</b><span>${st.journal.length} / ${total} notes</span></div>
      </div>
      <div class="realtip"><b>Want to try it for real?</b> Start with a hardy young tree from a local nursery, keep it outdoors, and join a bonsai club near you. Water when the soil surface dries. Prune in small steps. Be patient. And forgive yourself if a tree dies: every keeper has lost one.</div>
      ${adopted === 'full' ? '<p class="epi-full">Your garden shelves are full, so this tree waits on <b>Sensei’s bench</b>, where he looks after it. Open Your Garden and bring it in whenever a spot is free.</p>' : adopted ? '<p class="epi-full">Your tree has moved into <b>Your Garden · 庭</b>. Keep caring for it there, through every season.</p>' : ''}
      <div class="epi-btns"><button class="primary" id="epi-again">Grow another tree</button><button id="epi-garden">Your Garden · 庭</button><button id="epi-journal">Read your journal</button><button id="epi-title">Title screen</button></div>
    </div>`;
    $('#epi-again').onclick = showSelect;
    $('#epi-garden').onclick = showGarden;
    $('#epi-journal').onclick = openJournal;
    $('#epi-title').onclick = () => { show('title'); setBodyEra(1); };
    $('#epilogue').scrollTop = 0;
  }

  // ---------- Your Garden (庭) ----------
  let gPortrait = null;
  function showGarden() {
    stopRun();
    gctx = null;
    const G = BD.garden.load();
    G.unlocked = true;
    show('garden');
    setBodyEra(G.era);
    drawGarden();
    gParticles.set(seasonParticles(BD.garden.season(), G.era), G.era);
    $('#g-bench').hidden = !G.bench.length;
    $('#g-bench').textContent = innerWidth < 600 ? `Bench (${G.bench.length})` : `Sensei’s bench (${G.bench.length})`;
    $('#g-bench').setAttribute('aria-label', `Sensei’s bench, ${G.bench.length} trees`);
    // sensei leaves a short note when a tree has been ignored
    const sad = G.trees.find((t) => BD.garden.neglected(t));
    const n = $('#gnote');
    if (sad) {
      n.innerHTML = `<button class="gnote-x" aria-label="Close note">✕</button><b>A note from Haruki-sensei</b>Your ${S.TREE_WORD[sad.species]} is drooping. The soil has been dry for days. Go and see it. Trees forgive us, slowly.`;
      n.hidden = false;
      n.onclick = () => (n.hidden = true); // one tap folds the note away
    } else n.hidden = true;
  }
  function drawGarden() {
    const G = BD.garden.get();
    gPortrait = innerWidth < innerHeight * 0.9;
    const d = BD.garden.draw(G.era, gPortrait);
    const gs = $('#garden-scene');
    gs.setAttribute('viewBox', `0 0 ${d.W} ${d.H}`);
    gs.setAttribute('preserveAspectRatio', 'xMidYMid meet'); // the backdrop runs past the frame, so any screen shape is filled
    gs.innerHTML = d.svg;
    $('#glabel').innerHTML = `Your Garden · 庭<small>${BD.garden.dayLabel()}</small>`;
    document.querySelectorAll('.gstyle .hud-btn').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.era === G.era)));
    const act = (el, fn) => { el.onclick = fn; el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }; };
    gs.querySelectorAll('.gtree').forEach((el) => act(el, () => gardenVisit(G.trees.find((t) => t.id === el.dataset.id))));
    gs.querySelectorAll('.gspot').forEach((el) => act(el, plantSeedling));
  }
  addEventListener('resize', () => { if (!$('#garden').hidden && (innerWidth < innerHeight * 0.9) !== gPortrait) drawGarden(); });
  document.querySelectorAll('.gstyle .hud-btn').forEach((b) => (b.onclick = () => {
    const G = BD.garden.get();
    G.era = +b.dataset.era;
    BD.garden.save();
    setBodyEra(G.era);
    drawGarden();
    gParticles.set(seasonParticles(BD.garden.season(), G.era), G.era);
  }));
  let gBusy = false;
  $('#g-next').onclick = async () => {
    if (gBusy) return;
    gBusy = true;
    const before = BD.garden.season();
    const nextSe = (() => { const G = BD.garden.get(); return ['spring', 'summer', 'autumn', 'winter'][Math.floor((G.day + 1) / BD.garden.SEASON_DAYS) % 4]; })();
    const gf = $('#gfade');
    gf.textContent = nextSe !== before ? `${BD.garden.SEASON_JP[nextSe]} · ${BD.garden.SEASON_NAME[nextSe]}` : (BD.garden.get().era === 2 ? 'NEXT DAY…' : '一日 · A day passes');
    gf.classList.add('on');
    await new Promise((r) => setTimeout(r, T(nextSe !== before ? 1300 : 750)));
    const news = BD.garden.nextDay();
    const se = BD.garden.season();
    showGarden();
    gf.classList.remove('on');
    setTimeout(() => (gBusy = false), T(500));
    if (se !== before) toast(`<b>${BD.garden.SEASON_JP[se]}</b> · ${BD.garden.SEASON_NAME[se]} has come to the garden`);
    if (se === 'winter') unlock('garden-frost');
    news.forEach((r) => toast(`<b>Unlocked</b> · ${esc(r.name)} for the pot studio (${esc(r.why)})`));
  };
  $('#g-journal').onclick = openJournal;
  // Sensei's bench: trees given to Sensei, or finished story trees waiting for a free spot
  function openBench() {
    const G = BD.garden.get();
    const c = $('#confirm');
    const free = G.trees.length < BD.garden.SPOTS;
    c.innerHTML = `<div class="cbox wide" role="dialog" aria-modal="true" aria-label="Sensei’s bench"><div><b>Sensei’s bench</b><br>${free ? 'Haruki-sensei is looking after these. Bring one back to a free spot on your shelves.' : 'Your shelves are full. Give a tree to Sensei (at the end of a care visit) to free a spot.'}</div>
      <div class="bench-list">${G.bench.map((t, i) => `<div class="bench-item">${BD.garden.thumb(t, G.era)}<span>${BD.tree.SPECIES[t.species].name}<br><small>${t.waiting ? 'waiting to move in' : 'given to Sensei'}</small></span><button class="btn-print" data-i="${i}"${free ? '' : ' disabled'}>Bring it home</button></div>`).join('')}</div>
      <div class="cbtns"><button class="btn-print c-no">Close</button></div></div>`;
    c.hidden = false;
    $('.c-no', c).onclick = () => (c.hidden = true);
    c.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => {
      const t = G.bench[+b.dataset.i];
      if (BD.garden.bringBack(t)) { c.hidden = true; showGarden(); toast(`<b>Home</b> · your ${S.TREE_WORD[t.species]} is back on the shelf`); }
    }));
  }
  $('#g-bench').onclick = openBench;
  $('#g-title').onclick = () => { show('title'); setBodyEra(1); $('#title-garden').hidden = false; };

  // Plant a seedling: choose a species, then the familiar pot designer. No story.
  function plantSeedling() {
    const c = $('#confirm');
    c.innerHTML = `<div class="cbox" role="alertdialog" aria-modal="true"><div>Which seedling will you plant?</div>
      <div class="picker">${['pine', 'maple', 'juniper'].map((k) => `<button class="btn-print" data-sp="${k}">${BD.tree.SPECIES[k].name}</button>`).join('')}</div>
      <div class="cbtns"><button class="btn-print c-no">Cancel</button></div></div>`;
    c.hidden = false;
    $('.c-no', c).onclick = () => (c.hidden = true);
    c.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => {
      c.hidden = true;
      const species = b.dataset.sp;
      const seed = (Math.random() * 1e9) >>> 0;
      // the stand-in state the pot designer works on; gctx keeps it out of the story save
      gctx = { tree: { species, seed, growth: 0.45, health: 1, choices: {} } };
      st = { v: 1, species, seed, day: 1, choices: {}, ramif: 0, pruned: 0, waterTries: 0, journal: [], done: false };
      makePot(() => {
        const t = BD.garden.plant(species, st.potDesign, seed);
        gctx = null; st = loadSave();
        const news = BD.garden.REWARDS.filter((r) => !BD.garden.get().unlocks.includes(r.id) && r.test(BD.garden.get()));
        BD.garden.load(); // applies any milestone the new tree reached (e.g. three trees planted)
        showGarden();
        if (t) toast(`<b>Planted</b> · a ${S.TREE_WORD[species]} seedling`);
        news.forEach((r) => toast(`<b>Unlocked</b> · ${esc(r.name)} for the pot studio (${esc(r.why)})`));
      }, () => { gctx = null; st = loadSave(); showGarden(); });
    }));
  }

  // A care visit: the familiar windowsill, the tree from the garden, no story.
  async function gardenVisit(t) {
    if (!t) return;
    stopRun();
    const id = ++run;
    const G = BD.garden.get();
    gctx = { tree: t };
    st = {
      v: 1, species: t.species, seed: t.seed, day: (G.day % 15) + 1, choices: Object.assign({}, t.choices),
      potDesign: t.potDesign, ramif: t.ramif, pruned: t.pruned, waterTries: 0, journal: [], mist: t.mist || undefined, done: true,
    };
    G.stats.visits++;
    show('game');
    $('#menu-btn').textContent = 'Garden';
    era = 0; sceneKey = '';
    const se = BD.garden.season();
    setEra(G.era);
    setT(se === 'winter' ? 0.2 : 0.3);
    hideDialogue();
    $('#activity').hidden = true;
    caption('');
    soilWet = 0;
    drawTree();
    cancelAnimationFrame(zoomRaf); zoom = zoomTarget; applyZoom(zoom);
    updateHud();
    BD.scene.setOvercast(svg, era, se === 'winter');
    particles.set(seasonParticles(se, era), era);
    fade(false);
    $('#jdot').hidden = true;
    const visit = async () => {
      // now and then, one short line from Sensei or Aoi
      const line = BD.garden.pickLine(t, era);
      if (line) { await say(line, id); hideDialogue(); }
      // a garden seedling makes the story's decisions as it grows
      if (!t.choices.sun) { await choice({ key: 'sun', prompt: 'Where will it live on the bench?', options: S.SUN_OPTIONS }, id); t.choices.sun = st.choices.sun; BD.garden.save(); }
      if (!t.choices.style && t.growth >= 0.2) { await choice({ key: 'style', prompt: 'It is ready to wire. Choose a style for the trunk', options: S.STYLE_OPTIONS }, id); t.choices.style = st.choices.style; BD.garden.save(); await wire(id); $('#shootsG', svg).innerHTML = ''; }
      if (!t.choices.sweep && t.choices.style && t.growth >= 0.85) { await choice({ key: 'sweep', prompt: 'Set the angle of the branches', options: S.SWEEP_OPTIONS }, id); t.choices.sweep = st.choices.sweep; BD.garden.save(); }
      BD.garden.save();
      // water: touch the soil, then water if dry or leave it if still damp
      const damp = t.moisture >= BD.garden.DAMP;
      if (damp) soilWet = 0;
      const wres = await water({ type: 'water', zone: se === 'summer' ? [0.6, 0.9] : [0.62, 0.84], rate: se === 'summer' ? 0.36 : se === 'winter' ? 0.2 : 0.26, damp,
        hint: se === 'winter' ? 'Winter: the tree is resting. Touch the soil before you decide.' : se === 'summer' ? 'Summer heat dries a pot fast. Touch the soil first.' : null }, id);
      guard(id);
      $('#activity').hidden = true;
      let watered = false;
      if (!damp) { t.moisture = 1; t.lastWatered = G.day; watered = true; t.thirst = 0; t.health = Math.min(1, t.health + 0.25); }
      else if (wres.over) t.moisture = Math.min(1, t.moisture + 0.15);
      drawTree();
      // prune if long shoots have grown (not while it is dormant)
      let pres = null;
      if ((t.shoots || 0) >= 2 && se !== 'winter' && t.growth >= 0.25) {
        const keep = Math.random() < 0.6 ? [t.species === 'maple' && se === 'autumn' ? 'bud' : Math.random() < 0.5 ? 'bud' : 'branch'] : undefined;
        pres = await prune({ type: 'prune', n: t.shoots, keep, tip: keep ? (keep[0] === 'bud' ? 'Cut the long shoots. Leave the plump buds.' : 'Cut soft shoots that break the outline. Leave woody branches that fill a gap.') : null }, id);
        guard(id);
        t.shoots = 0; t.ramif = st.ramif; t.pruned = st.pruned;
      }
      t.mist = st.mist;
      BD.garden.save();
      // garden notes that fit the moment
      if (se === 'winter') unlock('garden-dormancy');
      if (t.species === 'maple' && se === 'autumn') unlock('garden-autumn');
      if (t.species === 'maple' && se === 'summer' && t.choices.sun === 'full') unlock('garden-scorch');
      if (pres && pres.cut && Math.random() < 0.25) { const L = S.GARDEN_LINES.pruned; await say(L[Math.floor(Math.random() * L.length)], id); hideDialogue(); }
      const bits = [];
      bits.push(watered ? 'Watered deeply.' : wres.left ? 'Soil still damp: left to breathe.' : 'Soil still damp.');
      if (pres) bits.push(`${pres.cut} shoot${pres.cut === 1 ? '' : 's'} pruned.`);
      else if (se === 'winter') bits.push('Resting for winter. No pruning.');
      else bits.push(t.growth < 0.25 ? 'Too young to prune yet.' : 'No long shoots yet.');
      if (BD.garden.neglected(t)) bits.push('It still looks tired. A few days of good care will bring it back.');
      const nxt = BD.garden.nextNeedy(t);
      const why = nxt && (BD.garden.neglected(nxt) ? 'it looks tired' : BD.garden.isDry(nxt) ? 'dry soil' : !nxt.choices.sun ? 'new seedling' : 'long shoots');
      const P = panel(`<div class="prompt">${era === 2 ? 'DONE!' : 'All done for today'}</div><div class="hint done-sum">${bits.join(' ')}</div>
        <div class="wbtns">${nxt ? `<button class="confirm g-nexttree">Next: your ${S.TREE_WORD[nxt.species]} (${why}) →</button>` : ''}<button class="${nxt ? 'leave' : 'confirm'} g-back">Back to the garden</button><button class="leave g-give">Give to Sensei</button></div>`);
      const go = await new Promise((res, rej) => {
        $('.g-back', P).onclick = () => res('back');
        if (nxt) $('.g-nexttree', P).onclick = () => res('next');
        $('.g-give', P).onclick = () => confirmBox(`Give your ${S.TREE_WORD[t.species]} to Haruki-sensei? He will look after it on his bench, and you can bring it home again whenever a shelf spot is free.`, 'Give it to Sensei', () => {
          BD.garden.giveToSensei(t); res('back');
        });
        const chk = setInterval(() => { if (id !== run) { clearInterval(chk); rej(new Abort()); } }, 200);
      });
      if (go === 'next') { BD.garden.save(); gardenVisit(nxt); return; }
      leaveVisit();
    };
    visit().catch((e) => { if (!(e instanceof Abort)) console.error(e); });
  }
  function leaveVisit() {
    stopRun();
    if (gctx && gctx.tree && gctx.tree.id) { gctx.tree.mist = st.mist || gctx.tree.mist; BD.garden.save(); } // keep what was done, even mid-visit
    gctx = null;
    st = loadSave();
    $('#menu-btn').textContent = 'Menu';
    showGarden();
  }

  // ---------- global wiring ----------
  $('#journal-btn').onclick = openJournal;
  $('#menu-btn').onclick = () => gctx ? leaveVisit() : confirmBox(`Return to the tree selection? Your progress is saved. You will continue from the start of Day ${st.day}.`, 'Return to menu', () => { stopRun(); showSelect(); });
  $('#reset-save').onclick = () => confirmBox('Delete your saved tree? This cannot be undone.', 'Delete save', () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } showSelect(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeJournal(); $('#confirm').hidden = true; return; }
    if ($('#game').hidden || !$('#journal').hidden || !$('#confirm').hidden) return;
    if ((e.key === 'j' || e.key === 'J') && st) { openJournal(); return; }
    if (!holdMode && (e.code === 'Space' || e.key === 'Enter') && !dlg.classList.contains('hide')) { e.preventDefault(); onAdvance(); }
  });

  function boot() {
    BD.defs.build();
    show('title');
    setBodyEra(1);
    initTitle();
  }
  BD.game = { boot, get state() { return st; } };
  // jump points for the admin page (js/admin.js); only exposed in admin mode
  if (ADMIN) BD.game.admin = {
    SAVE_KEY,
    // start the story at the beginning of a given day, from a prepared save
    story(s) { stopRun(); gctx = null; st = s; save(); startGame(false); },
    epilogue(s) { stopRun(); gctx = null; st = s; save(); epilogue(); },
    garden() { stopRun(); gctx = null; st = loadSave(); showGarden(); },
    select() { stopRun(); gctx = null; showSelect(); },
    title() { stopRun(); gctx = null; show('title'); setBodyEra(1); $('#title-garden').hidden = !BD.garden.isUnlocked(); },
    // fast-forward the dialogue to the day's hands-on moment
    skipDialogue() {
      let n = 0;
      const tick = setInterval(() => {
        if (!$('#activity').hidden || $('#game').hidden || ++n > 200) { clearInterval(tick); return; }
        if (!$('#chapter').hidden) { $('#chapter').click(); return; }
        if (!dlg.classList.contains('hide')) onAdvance();
      }, 60);
    },
  };
})();
