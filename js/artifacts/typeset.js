/* Типографский набор: верстатка, шило, литеры.
   Посетитель набирает строку — литеры с зеркальными буквами встают в верстатку
   справа налево, клиновой замыкатель закрывает строку, а «Оттиснуть» кладёт
   рядом лист с отпечатком, который уже читается как обычный текст. */
function typesetControls(mv){
  if (!mv) return;
  const viewer = mv.closest('.viewer');
  const SLOTS = 16, BODY = 0.012, BASE_W = 0.008, HEAD_X = -0.128, KNEE_REST = 0.118;
  const FONT = 'bold 104px "PT Serif", Georgia, "Times New Roman", serif';
  const CELL = 128;

  let scene3 = null, slots = [], knee = null, proof = null, brayer = null, roll = null, lineEnd = 0, chars0 = [], widths0 = [], ready = false, FLIP = true, FLIP_P = true;
  let faceTex = null, faceCtx = null, proofTex = null, proofCtx = null, paperImg = null;

  function threeTex(tex){ return Object.getOwnPropertySymbols(tex.source).map(k => tex.source[k]).find(v => v && v.isTexture); }
  function setup(){
    if (ready || !mv.model) return;
    scene3 = Object.getOwnPropertySymbols(mv).map(k => mv[k]).find(v => v && v.isScene);
    if (!scene3) return;
    scene3.traverse(o => {
      const m = /^TP_Slot_(\d\d)$/.exec(o.name);
      if (m) slots[+m[1]] = { o, y: o.position.y, x: o.position.x };
      if (o.name === 'TP_Knee') knee = { o, x: o.position.x };
      if (o.name === 'TP_Proof') proof = { o, p: o.position.clone(), q: o.quaternion.clone() };
      if (o.name === 'TP_Brayer') brayer = { o, p: o.position.clone(), q: o.quaternion.clone() };
      if (o.name === 'TP_BrayerRoll') roll = { o, p: o.position.clone(), q: o.quaternion.clone() };
    });
    const fm = mv.model.materials.find(m => m.name === 'TP_SlotFace');
    const pm = mv.model.materials.find(m => m.name === 'TP_ProofPaper');
    if (!fm || !pm || slots.length < SLOTS || !knee || !proof || !brayer || !roll) return;
    faceTex = mv.createCanvasTexture(); const fc = faceTex.source.element; fc.width = CELL * SLOTS; fc.height = CELL; faceCtx = fc.getContext('2d');
    fm.pbrMetallicRoughness.baseColorTexture.setTexture(faceTex);
    const ft = threeTex(faceTex); FLIP = ft ? ft.flipY !== false : true;
    proofTex = mv.createCanvasTexture(); const pc = proofTex.source.element; pc.width = 1536; pc.height = 512; proofCtx = pc.getContext('2d');
    pm.pbrMetallicRoughness.baseColorTexture.setTexture(proofTex);
    const pt = threeTex(proofTex); FLIP_P = pt ? pt.flipY !== false : true;
    hideAll(); ready = true;
  }
  function hideAll(){
    slots.forEach(s => { s.o.scale.set(0.001, 0.001, 0.001); s.o.position.set(s.x, s.y, s.o.position.z); });
    knee.o.position.x = KNEE_REST; proof.o.scale.set(0.001, 0.001, 0.001);
    proof.o.position.copy(proof.p); proof.o.quaternion.copy(proof.q);
    brayer.o.position.copy(brayer.p); brayer.o.quaternion.copy(brayer.q); roll.o.position.copy(roll.p); roll.o.quaternion.copy(roll.q);
    render();
  }
  function render(){ scene3 && scene3.queueRender && scene3.queueRender(); }

  /* ---------- текстуры ---------- */
  function glyphWidth(ch){ faceCtx.font = FONT; return ch === ' ' ? 0 : faceCtx.measureText(ch).width; }
  function drawFaces(chars, widths, inked){
    const c = faceCtx; c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#7d8087'; c.fillRect(0, 0, CELL * SLOTS, CELL);
    chars.forEach((ch, i) => {
      if (ch === ' ') return;
      const x0 = i * CELL, sx = BODY / widths[i];           // ячейка растянута на ширину литеры — сжимаем рисунок обратно
      c.save(); c.beginPath(); c.rect(x0, 0, CELL, CELL); c.clip();
      c.translate(x0 + CELL / 2, CELL / 2);
      if (FLIP) c.scale(1, -1);
      c.scale(-sx, 1);                                      // буква на литере зеркальная
      c.font = FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = inked ? 'rgba(30,24,50,.9)' : 'rgba(70,58,130,.85)'; c.shadowBlur = inked ? 4 : 10;   // следы краски вокруг очка
      c.fillStyle = inked ? '#2a2340' : '#b4b6bc'; c.fillText(ch, 0, 4);
      c.restore();
    });
    faceTex.source.update();
  }
  function drawProof(text, blank){
    const c = proofCtx, W = 1536, H = 512; c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#efe8d6'); g.addColorStop(1, '#e6dcc4');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 1800; i++){ c.fillStyle = `rgba(120,100,70,${Math.random() * .05})`; c.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 4, 1); }
    if (blank) { proofTex.source.update(); return; }
    c.save(); c.translate(W / 2, H / 2); c.scale(1, FLIP_P ? -1 : 1);
    let size = 260; c.font = `bold ${size}px "PT Serif", Georgia, serif`;
    while (c.measureText(text).width > W * 0.88 && size > 40){ size -= 8; c.font = `bold ${size}px "PT Serif", Georgia, serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(28,24,40,.92)'; c.fillText(text, 0, 8);
    // неровная краска: светлые проплешины и лёгкий «дубль»
    c.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 2200; i++){ c.fillStyle = `rgba(239,232,214,${Math.random() * .55})`; const r = Math.random() * 4; c.fillRect(-W / 2 + Math.random() * W, -H / 2 + Math.random() * H, r, r); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = .12; c.fillStyle = '#1c1828'; c.fillText(text, 3, 11); c.globalAlpha = 1;
    c.restore(); proofTex.source.update();
  }

  /* ---------- звук ---------- */
  let ac = null, sound = true;
  function clack(f = 2200, v = .5, len = .03){
    if (!sound) return;
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const n = ac.sampleRate * len, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n / 5));
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 3; g.gain.value = v * .25;
    s.buffer = b; s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start();
  }

  /* ---------- анимация ---------- */
  const tweens = []; let raf = 0;
  function tween(dur, fn, done){ tweens.push({ t: 0, dur, fn, done }); if (!raf) { let last = performance.now(); const step = now => { const dt = (now - last) / 1000; last = now;
    for (let i = tweens.length - 1; i >= 0; i--){ const tw = tweens[i]; tw.t = Math.min(tw.t + dt, tw.dur); const k = tw.t / tw.dur; tw.fn(k); if (k >= 1){ tweens.splice(i, 1); tw.done && tw.done(); } }
    render(); raf = tweens.length ? requestAnimationFrame(step) : 0; }; raf = requestAnimationFrame(step); } }
  const ease = k => 1 - Math.pow(1 - k, 3);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  let state = 'empty', busy = false, line = '';
  async function compose(){
    if (busy || !ready) return;
    const text = (input.value || '').replace(/\s+/g, ' ').trim().slice(0, SLOTS);
    if (!text) { status('Введите слово или короткую фразу — до 16 знаков.'); return; }
    busy = true; sync(); await distribute(true);
    line = text; const chars = text.split('');
    const widths = chars.map(ch => ch === ' ' ? 0.004 : Math.max(0.0035, glyphWidth(ch) / 104 * BODY * 1.08));
    drawFaces(chars, widths, false); chars0 = chars; widths0 = widths;
    // строка в верстатке зеркальная: первая буква — у правого края, последняя — у неподвижной головки
    const order = chars.map((_, i) => i).reverse();
    let x = HEAD_X; const pos = [];
    order.forEach(i => { pos[i] = x + widths[i] / 2; x += widths[i]; });
    const end = x; lineEnd = end;
    status('Наборщик берёт литеры из кассы и ставит их в верстатку очком вверх. Буквы на литерах зеркальные, поэтому строка идёт справа налево.');
    for (let i = 0; i < chars.length; i++){
      const s = slots[i], w = widths[i], sp = chars[i] === ' ';
      s.o.position.x = pos[i]; s.o.scale.set(w / BASE_W, sp ? 0.82 : 1, 1);
      const y0 = s.y + 0.05;
      tween(.28, k => { s.o.position.y = y0 + (s.y - y0) * ease(k); }, () => clack(sp ? 1500 : 2400, .6));
      await wait(170);
    }
    await wait(250);
    status('Клиновой замыкатель придвигается вплотную и зажимает строку, чтобы литеры не рассыпались.');
    const kx0 = knee.o.position.x, kx1 = end + 0.003;
    tween(.5, k => { knee.o.position.x = kx0 + (kx1 - kx0) * ease(k); }, () => clack(900, .9, .06));
    await wait(650);
    state = 'set'; busy = false; sync();
    status(`Строка «${esc(text)}» набрана. Нажмите «Оттиснуть», чтобы сделать пробный оттиск.`);
  }
  async function print(){
    if (busy || state !== 'set') return;
    busy = true; sync();
    mv.cameraTarget = '0.0m 0.02m -0.03m'; mv.cameraOrbit = '0deg 40deg 0.62m';
    const TOPY = 0.0265, LINE_Z = -0.0855, R = 0.011;
    // 1. валик берут со стола и прокатывают по набору
    status('Валик раскатывают по краске и прокатывают по набору — на очки литер ложится тонкий слой краски.');
    const b0 = brayer.o.position.clone(), r0 = roll.o.position.clone();
    const xa = HEAD_X - 0.012, xb = lineEnd + 0.012, y = TOPY + R;
    const lift = (k, from, to) => from.clone().lerp(to, ease(k)).setY(from.y + (to.y - from.y) * ease(k) + Math.sin(Math.PI * k) * 0.04);
    const startP = new b0.constructor(xa, y, LINE_Z);
    const TILT = 26 * Math.PI / 180;                       // в руке ручка поднимается, на столе лежит
    const tilt = a => { brayer.o.quaternion.copy(brayer.q); brayer.o.rotateZ(a); };
    await new Promise(res => tween(.7, k => { const p = lift(k, b0, startP); brayer.o.position.copy(p); roll.o.position.copy(p); tilt(TILT * ease(Math.min(1, k * 1.6))); }, res));
    let lastX = xa;
    for (const [x0, x1] of [[xa, xb], [xb, xa], [xa, xb]]){
      await new Promise(res => tween(.55, k => {
        const x = x0 + (x1 - x0) * k; brayer.o.position.x = x; roll.o.position.x = x;
        roll.o.rotateY(0); roll.o.rotateZ(-(x - lastX) / R); lastX = x;
      }, () => { clack(300, .25, .05); res(); }));
    }
    drawFaces(chars0, widths0, true);
    await new Promise(res => tween(.6, k => { const p = lift(k, new b0.constructor(xb, y, LINE_Z), b0); brayer.o.position.copy(p); roll.o.position.copy(p); tilt(TILT * (1 - ease(Math.max(0, k * 1.6 - .6)))); }, res));
    // 2. лист опускают на набор
    status('Сверху на набор кладут чистый лист и плотно прижимают — краска переходит на бумагу.');
    drawProof(line, true);
    const cx = (HEAD_X + lineEnd) / 2;
    const over = new b0.constructor(cx, TOPY + 0.0006, LINE_Z + 0.014);
    const high = over.clone().setY(0.11);
    proof.o.quaternion.copy(proof.q); proof.o.rotateX(Math.PI);
    proof.o.position.copy(high); proof.o.scale.set(1, 1, 1);
    await new Promise(res => tween(.8, k => { proof.o.position.lerpVectors(high, over, ease(k)); }, res));
    clack(450, 1, .12);
    drawProof(line);                                     // оттиск проступает на обороте
    await wait(500);
    // 3. лист снимают, переворачивают и кладут рядом
    status('Лист осторожно снимают с набора и переворачивают…');
    await new Promise(res => tween(1.1, k => {
      const e = ease(k);
      proof.o.position.lerpVectors(over, proof.p, e); proof.o.position.y = over.y + (proof.p.y - over.y) * e + Math.sin(Math.PI * k) * 0.09;
      proof.o.quaternion.copy(proof.q); proof.o.rotateX(Math.PI * (1 - e));
    }, res));
    clack(700, .4, .05);
    mv.cameraTarget = '0.03m 0.01m -0.005m'; mv.cameraOrbit = '0deg 36deg 1.0m';
    state = 'printed'; busy = false; sync();
    status('Готово: на оттиске буквы прямые и строка читается слева направо — зеркальный набор переворачивается при печати.');
  }
  async function distribute(silent){
    if (!ready) return;
    const shown = slots.filter(s => s.o.scale.x > 0.01);
    if (shown.length){
      tween(.35, k => { knee.o.position.x = knee.o.position.x + (KNEE_REST - knee.o.position.x) * ease(k); });
      shown.forEach((s, i) => { const y1 = s.y + 0.05; setTimeout(() => tween(.25, k => { s.o.position.y = s.y + (y1 - s.y) * ease(k); if (k >= 1) s.o.scale.set(0.001, 0.001, 0.001); }, () => { s.o.position.y = s.y; }), i * 40); });
      tween(.3, k => { const s = Math.max(0.001, 1 - ease(k)); if (proof.o.scale.x > 0.01) proof.o.scale.set(s, s, s); });
      await wait(450 + shown.length * 40);
    }
    hideAll(); state = 'empty'; line = '';
    if (!silent) { sync(); status('Набор разобран — литеры вернулись в кассу.'); }
  }
  function esc(s){ return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  /* ---------- панель ---------- */
  const panel = document.createElement('div');
  panel.className = 'tw-panel fax-panel tg-panel'; panel.hidden = true;
  panel.innerHTML = `<div class="tg-status" aria-live="polite"></div>
    <input type="text" maxlength="16" aria-label="Текст для набора" spellcheck="false">
    <div class="fax-btns">
      <button type="button" data-f="set">▶ Набрать</button>
      <button type="button" data-f="print">Оттиснуть</button>
      <button type="button" data-f="dist" class="ghost">Разобрать</button>
      <button type="button" data-f="snd" class="ghost" aria-pressed="true">🔊</button>
    </div>`;
  viewer.appendChild(panel);
  const input = panel.querySelector('input'), stEl = panel.querySelector('.tg-status');
  input.value = ['ГАЗЕТА', 'ПРАВДА', 'УРАЛ', 'ВЕСТИ'][Math.random() * 4 | 0];
  function status(h){ stEl.innerHTML = h; }
  panel.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); compose(); } e.stopPropagation(); });
  panel.querySelector('[data-f=set]').addEventListener('click', compose);
  panel.querySelector('[data-f=print]').addEventListener('click', print);
  panel.querySelector('[data-f=dist]').addEventListener('click', () => { if (!busy) distribute(false); });
  const sb = panel.querySelector('[data-f=snd]');
  sb.addEventListener('click', () => { sound = !sound; sb.textContent = sound ? '🔊' : '🔇'; sb.setAttribute('aria-pressed', sound); });

  let open = false;
  function sync(){
    mv.querySelectorAll('.hs.act[data-action=typeset]').forEach(b => { b.classList.toggle('on', open); b.textContent = open ? '✕ Закрыть' : '✎ Набрать строку'; });
    viewer.classList.toggle('typing', open);
    panel.querySelector('[data-f=set]').disabled = busy;
    panel.querySelector('[data-f=print]').disabled = busy || state !== 'set';
    panel.querySelector('[data-f=dist]').disabled = busy || state === 'empty';
    input.disabled = busy;
  }
  function start(){
    open = true; setup(); if (!ready) return;
    mv.autoRotate = false; mv.resetTurntableRotation && mv.resetTurntableRotation(0);
    mv.minCameraOrbit = 'auto auto 0.12m';
    mv.cameraTarget = '-0.02m 0.01m -0.06m'; mv.cameraOrbit = '0deg 40deg 0.7m';
    panel.hidden = false; sync();
    status('Введите слово (до 16 знаков) и нажмите «Набрать».');
    setTimeout(() => input.focus(), 50);
  }
  function stop(){ if (busy) return; open = false; panel.hidden = true; mv.cameraTarget = 'auto auto auto'; sync(); }
  mv.addEventListener('load', setup);
  if (mv.loaded) setup();
  mv.addEventListener('click', e => {
    const b = e.target.closest('.hs.act[data-action=typeset]'); if (!b) return;
    e.stopPropagation(); b.blur(); open ? stop() : start();
  });
}
