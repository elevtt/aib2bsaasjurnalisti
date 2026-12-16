/* Пишущий телеграфный аппарат Морзе (Сименс и Гальске).
   Посетитель вводит текст → часовой механизм разгоняется, ведущий валик тянет ленту,
   якорь электромагнита по сигналам Морзе прижимает ленту к писчему колесу — на ленте
   остаются точки и тире. Все колёса вращаются с передаточными числами модели. */
function telegraphControls(mv){
  if (!mv) return;
  const viewer = mv.closest('.viewer');

  /* ---------- кинематика (как в модели Blender) ---------- */
  const TEETH = { G0:72, W1:36, W2:54, W3:58, W4:60, W5:62, WD:52, WE:26, p:10, pE:8, pF:6 };
  const R_DRIVE = 0.008, R_ROLL = 0.036, R_WRITE = 0.007, R_INK = 0.010, R_PINCH = 0.006, R_SPOOL = 0.0042;
  const W_D = 2 * Math.PI * 0.5;                       // ведущий валик: 0,5 об/с при полном ходе
  const wA5 = W_D * TEETH.p / TEETH.W5, wA4 = wA5 * TEETH.p / TEETH.W4, wA3 = wA4 * TEETH.p / TEETH.W3;
  const wA2 = wA3 * TEETH.p / TEETH.W2, wA1 = wA2 * TEETH.p / TEETH.W1, wG0 = wA1 * TEETH.p / TEETH.G0;
  const wE = W_D * TEETH.WD / TEETH.pE, wF = wE * TEETH.WE / TEETH.pF;
  const SPIN = {                                         // знак: + против часовой стрелки сверху; лента идёт слева направо
    TG_BarrelRot: wG0, TG_Arb_A1: -wA1, TG_Arb_A2: wA2, TG_Arb_A3: -wA3, TG_Arb_A4: wA4, TG_Arb_A5: -wA5,
    TG_Arb_D_Drive: W_D, TG_Arb_E_Writer: -wE, TG_Arb_F_Fan: wF,
    TG_ReelRot: W_D * R_DRIVE / R_ROLL, TG_InkRoller: wE * R_WRITE / R_INK, TG_PinchRoller: -W_D * R_DRIVE / R_PINCH,
    TG_Spool: -W_D * R_DRIVE / R_SPOOL
  };
  const TAPE_V = W_D * R_DRIVE;                          // м/с
  const PRESS = -0.021;                                  // поворот якорного рычага до касания колеса
  const L_TAPE = 0.9136, L_WRITE = 0.2116, L_WALL = 0.3070; // вся лента, точка письма, выход через прорезь в стенке (м)
  const V_INK = (0.13500 - 0.1292) / 0.013;              // высота кромки писчего колеса на ленте (0..1)

  /* ---------- азбука Морзе ---------- */
  const MORSE = {
    'А':'.-','Б':'-...','В':'.--','Г':'--.','Д':'-..','Е':'.','Ё':'.','Ж':'...-','З':'--..','И':'..','Й':'.---','К':'-.-',
    'Л':'.-..','М':'--','Н':'-.','О':'---','П':'.--.','Р':'.-.','С':'...','Т':'-','У':'..-','Ф':'..-.','Х':'....','Ц':'-.-.',
    'Ч':'---.','Ш':'----','Щ':'--.-','Ъ':'--.--','Ы':'-.--','Ь':'-..-','Э':'..-..','Ю':'..--','Я':'.-.-',
    'A':'.-','B':'-...','C':'-.-.','D':'-..','E':'.','F':'..-.','G':'--.','H':'....','I':'..','J':'.---','K':'-.-','L':'.-..',
    'M':'--','N':'-.','O':'---','P':'.--.','Q':'--.-','R':'.-.','S':'...','T':'-','U':'..-','V':'...-','W':'.--','X':'-..-',
    'Y':'-.--','Z':'--..','0':'-----','1':'.----','2':'..---','3':'...--','4':'....-','5':'.....','6':'-....','7':'--...',
    '8':'---..','9':'----.','.':'......',',':'.-.-.-','?':'..--..','!':'--..--','-':'-....-','/':'-..-.',':':'---...',
    ';':'-.-.-.','(':'-.--.-',')':'-.--.-','"':'.-..-.','@':'.--.-.','=':'-...-'
  };
  const UNIT = 0.09;                                     // длительность точки, с
  function schedule(text){
    const ev = []; let t = 0; const shown = [];
    text.toUpperCase().split('').forEach(ch => {
      if (/\s/.test(ch)) { if (ev.length) t += 4 * UNIT; return; }       // 7 единиц между словами (3 уже добавлены)
      const code = MORSE[ch]; if (!code) return;
      const start = t;
      code.split('').forEach((s, i) => {
        const d = (s === '.' ? 1 : 3) * UNIT;
        ev.push({ on: t, off: t + d }); t += d + UNIT;
      });
      shown.push({ ch, code, t0: start, t1: t });
      t += 2 * UNIT;                                     // до 3 единиц между знаками
    });
    return { ev, shown, total: t };
  }

  /* ---------- узлы сцены ---------- */
  let scene3 = null; const nodes = {}; let lever = null, spring = null, ready = false;
  function findNodes(){
    scene3 = Object.getOwnPropertySymbols(mv).map(k => mv[k]).find(v => v && v.isScene);
    if (!scene3) return;
    scene3.traverse(o => {
      if (SPIN[o.name] !== undefined) nodes[o.name] = { o, q: o.quaternion.clone(), a: 0 };
      if (o.name === 'TG_Lever') lever = { o, q: o.quaternion.clone() };
      if (o.name === 'TG_LeverSpring') spring = { o, s: o.scale.clone() };
    });
  }
  function pose(press){
    for (const k in nodes){ const n = nodes[k]; n.o.quaternion.copy(n.q); n.o.rotateY(n.a); }
    if (lever){ lever.o.quaternion.copy(lever.q); lever.o.rotateY(PRESS * press); }
    if (spring){ spring.o.scale.copy(spring.s); spring.o.scale.z = spring.s.z * (1 + 0.045 * press); }
    scene3 && scene3.queueRender && scene3.queueRender();
  }

  /* ---------- лента: canvas-текстура ---------- */
  const CW = 8192, CH = 48; let tape = null, FLIP = true;
  function mkTape(){
    const mat = mv.model.materials.find(m => m.name === 'TG_TapePaper'); if (!mat) return null;
    const tex = mv.createCanvasTexture(); const cv = tex.source.element; cv.width = CW; cv.height = CH;
    const th = Object.getOwnPropertySymbols(tex.source).map(k => tex.source[k]).find(v => v && v.isTexture);
    FLIP = th ? th.flipY !== false : true;
    mat.pbrMetallicRoughness.baseColorTexture.setTexture(tex);
    try { tex.sampler.setWrapS(33071); tex.sampler.setWrapT(33071); } catch (e) {}
    const grain = document.createElement('canvas'); grain.width = CW; grain.height = CH;
    const g = grain.getContext('2d'); g.fillStyle = '#e9dfca'; g.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 2600; i++){ g.fillStyle = `rgba(120,95,60,${Math.random() * .06})`; g.fillRect(Math.random() * CW, Math.random() * CH, 2 + Math.random() * 6, 1); }
    return { tex, ctx: cv.getContext('2d'), grain };
  }
  let s = 0;                // сколько ленты прошло, м
  let fed = 0;              // сколько ленты вылезло наружу с последнего обрыва, м
  const marks = [];         // отрезки чернил в координатах ленты [p0, p1]
  function drawTape(){
    if (!tape) return;
    const c = tape.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, CW, CH);
    const shown = Math.min(L_TAPE, L_WALL + fed);           // сколько ленты уже вышло из прорези
    const xs = Math.ceil(shown / L_TAPE * CW);
    c.drawImage(tape.grain, 0, 0, xs, CH, 0, 0, xs, CH);
    if (xs < CW - 2) { c.fillStyle = '#e9dfca'; c.fillRect(xs - 3, 0, 3, CH); }
    const vy = (FLIP ? V_INK : 1 - V_INK) * CH, h = 0.13 * CH;
    c.fillStyle = '#1c2236';
    marks.forEach(m => {
      const pa = L_WRITE + (s - m[1]), pb = L_WRITE + (s - m[0]);
      if (pb < 0 || pa > shown) return;
      const ua = Math.max(pa, 0) / L_TAPE * CW, ub = Math.min(pb, shown) / L_TAPE * CW;
      c.globalAlpha = .9; c.beginPath();
      const r = h / 2; const w = Math.max(ub - ua, 2);
      c.ellipse(ua + r * .4, vy, r * .55, r, 0, Math.PI / 2, Math.PI * 1.5); c.rect(ua + r * .4, vy - r, Math.max(w - r * .8, .5), h); c.ellipse(ua + w - r * .4, vy, r * .55, r, 0, -Math.PI / 2, Math.PI / 2);
      c.fill(); c.globalAlpha = 1;
    });
    // старые отрезки, ушедшие за край ящика, больше не нужны
    while (marks.length && L_WRITE + (s - marks[0][1]) > L_TAPE + 0.01) marks.shift();
    tape.tex.source.update();
  }

  /* ---------- звук ---------- */
  let ac = null, master = null, sound = true, buzz = null, whir = null;
  function audio(){
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .14; master.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function click(vol = .6){
    if (!sound) return;
    const a = audio(), n = a.sampleRate * .02, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n / 6));
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 2; g.gain.value = vol;
    src.buffer = b; src.connect(f); f.connect(g); g.connect(master); src.start();
  }
  function startBuzz(){
    if (!sound) return;
    const a = audio(); const o = a.createOscillator(), g = a.createGain();
    o.type = 'square'; o.frequency.value = 620; g.gain.value = 0; o.connect(g); g.connect(master); o.start();
    g.gain.setTargetAtTime(.05, a.currentTime, .004); buzz = { o, g };
  }
  function stopBuzz(){
    if (!buzz || !ac) return; const b = buzz; buzz = null;
    b.g.gain.setTargetAtTime(0, ac.currentTime, .004); b.o.stop(ac.currentTime + .05);
  }
  function startWhir(){
    if (!sound || whir) return;
    const a = audio(), n = a.sampleRate * 2, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (.6 + .4 * Math.sin(i / 37));
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = b; src.loop = true; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start(); whir = { src, g, f };
  }
  function setWhir(k){ if (whir && ac) { whir.g.gain.setTargetAtTime(.10 * k, ac.currentTime, .05); whir.f.frequency.setTargetAtTime(300 + 900 * k, ac.currentTime, .05); } }
  function stopWhir(){ if (whir && ac) { const w = whir; whir = null; w.g.gain.setTargetAtTime(0, ac.currentTime, .08); w.src.stop(ac.currentTime + .5); } }

  /* ---------- главный цикл ---------- */
  let running = false, speed = 0, target = 0, press = 0, pressed = false, last = 0, raf = 0;
  let job = null;           // { ev, shown, total, t, i }
  function loop(now){
    const dt = Math.min((now - last) / 1000 || 0, .05); last = now;
    speed += (target - speed) * Math.min(dt / (target > speed ? .35 : .6), 1);
    if (Math.abs(target - speed) < .002) speed = target;
    setWhir(speed);
    const ds = TAPE_V * speed * dt; s += ds; fed += ds;
    for (const k in nodes) nodes[k].a += SPIN[k] * speed * dt;
    if (job){
      job.t += dt * speed;           // сигналы идут, только когда лента едет
      let want = false;
      for (const e of job.ev) if (job.t >= e.on && job.t < e.off) { want = true; break; }
      if (want !== pressed){
        pressed = want; click(want ? .7 : .35);
        if (want) { marks.push([s, s]); startBuzz(); } else stopBuzz();
      }
      if (pressed && marks.length) marks[marks.length - 1][1] = s;
      const cur = job.shown.find(x => job.t >= x.t0 && job.t < x.t1 + 2 * UNIT);
      if (cur) status(`<b>${cur.ch}</b> <span class="tg-code">${cur.code.replace(/\./g, '·').replace(/-/g, '–')}</span>`);
      if (job.t >= job.total + 3 * UNIT){ job = null; pressed = false; stopBuzz(); finish(); }
    }
    press += ((pressed ? 1 : 0) - press) * Math.min(dt / .012, 1);
    pose(press); drawTape();
    if (speed > 0 || target > 0 || job || press > .001) raf = requestAnimationFrame(loop); else { raf = 0; running = false; stopWhir(); }
  }
  function kick(){ if (!raf) { last = performance.now(); running = true; raf = requestAnimationFrame(loop); } }

  async function transmit(){
    if (job || !ready) return;
    const text = (input.value || '').trim() || PRESET[0];
    const sc = schedule(text); if (!sc.ev.length) { status('Нет знаков, которые можно передать азбукой Морзе.'); return; }
    mv.autoRotate = false;
    startWhir(); target = 1; kick(); sync(true);
    status('Пускаю часовой механизм…');
    await new Promise(r => setTimeout(r, 700));
    job = Object.assign(sc, { t: -0.15 });
  }
  let stopTimer = 0;
  function finish(){
    status('Телеграмма принята. Лента вышла через прорезь справа и легла перед аппаратом — читайте её от прорези к концу.');
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => { if (!job) { target = 0; sync(false); } }, 1600);
  }
  function clearTape(){ if (job) return; marks.length = 0; fed = 0; drawTape(); scene3 && scene3.queueRender(); status('Ленту оторвали у прорези — можно передавать снова.'); }

  /* ---------- панель ---------- */
  const PRESET = ['СМИ УРАЛА', 'СРОЧНО В НОМЕР', 'SOS', 'ПРИВЕТ ИЗ РЕДАКЦИИ'];
  const panel = document.createElement('div');
  panel.className = 'tw-panel fax-panel tg-panel'; panel.hidden = true;
  panel.innerHTML = `<div class="tg-status" aria-live="polite"></div>
    <input type="text" maxlength="40" aria-label="Текст телеграммы" spellcheck="false">
    <div class="fax-btns">
      <button type="button" data-f="send">▶ Передать</button>
      <button type="button" data-f="clear" class="ghost">Оторвать ленту</button>
      <button type="button" data-f="snd" class="ghost" aria-pressed="true">🔊</button>
    </div>`;
  viewer.appendChild(panel);
  const input = panel.querySelector('input'), stEl = panel.querySelector('.tg-status');
  input.value = PRESET[Math.random() * PRESET.length | 0];
  function status(h){ stEl.innerHTML = h; }
  panel.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); transmit(); } e.stopPropagation(); });
  panel.querySelector('[data-f=send]').addEventListener('click', transmit);
  panel.querySelector('[data-f=clear]').addEventListener('click', clearTape);
  const sb = panel.querySelector('[data-f=snd]');
  sb.addEventListener('click', () => { sound = !sound; sb.textContent = sound ? '🔊' : '🔇'; sb.setAttribute('aria-pressed', sound); if (!sound) { stopBuzz(); stopWhir(); } else if (target > 0) startWhir(); });

  let open = false;
  function setup(){
    if (ready || !mv.model) return;
    findNodes(); tape = mkTape(); ready = !!(scene3 && tape && lever);
    drawTape(); pose(0);
  }
  function start(){
    open = true; setup();
    mv.autoRotate = false; mv.resetTurntableRotation && mv.resetTurntableRotation(0);
    mv.minCameraOrbit = 'auto auto 0.12m'; mv.cameraOrbit = '22deg 58deg 0.74m'; mv.cameraTarget = '0.05m 0.07m 0.07m';
    panel.hidden = false; status('Наберите текст латиницей или кириллицей и нажмите «Передать».'); sync(false);
    setTimeout(() => input.focus(), 50);
  }
  function stop(){ if (job) return; open = false; panel.hidden = true; mv.cameraTarget = 'auto auto auto'; sync(false); }
  function sync(busy){
    mv.querySelectorAll('.hs.act[data-action=telegraph]').forEach(b => { b.classList.toggle('on', open); b.textContent = open ? '✕ Закрыть' : '⚡ Передать телеграмму'; });
    viewer.classList.toggle('typing', open);
    panel.querySelector('[data-f=send]').disabled = !!busy;
    panel.querySelector('[data-f=clear]').disabled = !!busy;
    input.disabled = !!busy;
  }
  mv.addEventListener('load', setup);
  if (mv.loaded) setup();
  mv.addEventListener('click', e => {
    const b = e.target.closest('.hs.act[data-action=telegraph]'); if (!b) return;
    e.stopPropagation(); b.blur(); open ? stop() : start();
  });
}
