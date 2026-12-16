/* Пишущая машинка Erika: режим печати.
   Клавиши модели нажимаются (мышью или с клавиатуры), текст печатается на листе,
   лист выходит из-за валика строка за строкой. */
function typewriterControls(mv){
  if (!mv) return;
  const viewer = mv.closest('.viewer');
  /* --- раскладка (как на машинке) и координаты клавиш в модели --- */
  const ROWS = [[12,-0.005,-0.050,0.080],[13,-0.008,-0.069,0.070],[12,-0.006,-0.088,0.060],[12,-0.004,-0.107,0.050]];
  const P = 0.0188, Z0 = 0.006;
  const L0 = [['§','+'],['1','№'],['2','"'],['3','%'],['4',';'],['5',':'],['6',','],['7','.'],['8','_'],['9','?'],['ъ','Ъ'],['=','!']];
  const KEYS = [];
  ROWS.forEach(([n, off, y, zt], r) => { for (let c = 0; c < n; c++){
    const k = { r, c, name: `K_${r}_${c}`, x: off + (c - (n - 1) / 2) * P, y: zt + Z0, z: -y };
    if (r === 0) { k.lo = L0[c][0]; k.up = L0[c][1]; }
    if (r === 1) { const s = ' йцукенгшщзх '; if (c === 0) k.fn = 'margin'; else if (c === 12) k.fn = 'tab'; else { k.lo = s[c]; k.up = s[c].toUpperCase(); } }
    if (r === 2) { const s = ' фывапролджэ'; if (c === 0) k.fn = 'lock'; else { k.lo = s[c]; k.up = s[c].toUpperCase(); } }
    if (r === 3) { const s = ' ячсмитьбюё '; if (c === 0 || c === 11) k.fn = 'shift'; else { k.lo = s[c]; k.up = s[c].toUpperCase(); } }
    KEYS.push(k);
  }});
  const SPACE = { name: 'K_space', fn: 'space' };
  const byRC = (r, c) => KEYS.find(k => k.r === r && k.c === c);
  const CODE = {};
  'Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9'.split(' ').forEach((cd, i) => CODE[cd] = [0, i + 1]);
  CODE.Equal = [0, 11]; CODE.BracketRight = [0, 10];
  'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft'.split(' ').forEach((cd, i) => CODE[cd] = [1, i + 1]);
  'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote'.split(' ').forEach((cd, i) => CODE[cd] = [2, i + 1]);
  'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Backquote'.split(' ').forEach((cd, i) => CODE[cd] = [3, i + 1]);
  CODE.Tab = [1, 12]; CODE.CapsLock = [2, 0];
  const CHAR = {};
  KEYS.forEach(k => { if (k.lo) { CHAR[k.lo] = [k, false]; CHAR[k.up] = [k, true]; } });

  /* --- лист бумаги: canvas-текстура --- */
  const W = 1024, H = 928, PXM = H / 0.1905;          // длина листа в модели 190,5 мм
  const MM = W / 210, LH = 5.6 * MM, CW = 3.3 * MM;    // шрифт крупнее настоящего, чтобы читалось на экране
  const LEFT = 18 * MM, COLS = 52, PRINT_Y = H - 0.030 * PXM, TOP_MARGIN = 14 * MM;
  let tex = null, cv = null, ctx = null, paperMat = null, origTex = null, FLIP = true;
  let lines = [[]], col = 0, shown = 0, target = 0, raf = 0;
  const minPaper = PRINT_Y - (H - 0.045 * PXM);       // сначала из-за валика виден краешек листа
  function paperLen(){ return TOP_MARGIN + (lines.length - 1) * LH + (H - PRINT_Y) + 6 * MM; }
  function draw(){
    if (!ctx || !tex) return;
    // CanvasTexture переворачивается по вертикали (flipY) — рисуем зеркально, чтобы на модели было ровно
    ctx.setTransform(1, 0, 0, FLIP ? -1 : 1, 0, FLIP ? H : 0);
    ctx.clearRect(0, 0, W, H);
    const top = Math.max(0, H - shown);
    ctx.fillStyle = '#f0efe9'; ctx.fillRect(0, Math.max(top, 3), W, H - 3 - Math.max(top, 3));   // поля 3px: без «просачивания» краёв текстуры
    ctx.fillStyle = 'rgba(0,0,0,.05)'; ctx.fillRect(0, top, W, 3);
    ctx.font = `${Math.round(CW * 1.62)}px "Courier New", "Liberation Mono", "PT Mono", monospace`;
    ctx.textBaseline = 'alphabetic';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const y = PRINT_Y - (n - 1 - i) * LH;
      if (y < top + 4) return;
      ln.forEach(g => { if (!g) return;
        ctx.fillStyle = `rgba(${g.g},${g.g},${g.g + 6},${g.a})`;
        ctx.fillText(g.ch, LEFT + g.col * CW + g.dx, y + g.dy);
      });
    });
    tex.source.update();
  }
  function animatePaper(){
    target = Math.min(H, Math.max(minPaper + (H - PRINT_Y), paperLen()));
    if (raf) return;
    const step = () => {
      raf = 0;
      shown += (target - shown) * 0.18;
      if (Math.abs(target - shown) < 0.5) shown = target;
      try { draw(); } finally { if (shown !== target) raf = requestAnimationFrame(step); }
    };
    raf = requestAnimationFrame(step);
  }
  async function setupPaper(){
    if (tex) return;
    paperMat = mv.model && mv.model.materials.find(m => m.name === 'TW_Paper');
    if (!paperMat) return;
    tex = mv.createCanvasTexture();
    const th = Object.getOwnPropertySymbols(tex.source).map(k => tex.source[k]).find(v => v && v.isTexture);
    FLIP = th ? th.flipY !== false : true; cv = tex.source.element; cv.width = W; cv.height = H; ctx = cv.getContext('2d');
    origTex = paperMat.pbrMetallicRoughness.baseColorTexture.texture;
    shown = 0;
    paperMat.pbrMetallicRoughness.baseColorTexture.setTexture(tex);
    try { tex.sampler.setWrapS(33071); tex.sampler.setWrapT(33071); tex.sampler.setMinFilter(9729); } catch (e) {}  // CLAMP, без мип-уровней
    animatePaper();
  }

  /* --- каретка: едет влево с каждым знаком, точка печати остаётся в центре --- */
  let carNode = null, scene3 = null, carX = 0, carTarget = 0, carRaf = 0;
  const carOffset = c => -(-0.105 + (LEFT + c * CW) / MM / 1000);
  function findCarriage(){
    if (carNode) return carNode;
    scene3 = Object.getOwnPropertySymbols(mv).map(k => mv[k]).find(v => v && v.isScene);
    if (scene3) scene3.traverse(o => { if (o.name === 'TW_Carriage') carNode = o; });
    return carNode;
  }
  function moveCarriage(x){
    carTarget = x; if (!findCarriage() || carRaf) return;
    const step = () => {
      carX += (carTarget - carX) * 0.35;
      if (Math.abs(carTarget - carX) < 0.00005) carX = carTarget;
      carNode.position.x = carX;
      scene3.queueRender && scene3.queueRender();
      carRaf = carX !== carTarget ? requestAnimationFrame(step) : 0;
    };
    carRaf = requestAnimationFrame(step);
  }

  /* --- звук: всё синтезируется на лету через WebAudio --- */
  let ac = null, master = null, noiseBuf = null;
  function audio(){
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ac = new AC(); master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  // короткий щелчок шума через фильтр
  function noise(t, dur, freq, q, gain, type){
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = .8 + Math.random() * .4;
    const f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .0015);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * .8); src.stop(t + dur + .02);
    return f;
  }
  function tone(t, freq, dur, gain, type){
    const o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .002);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02);
    return o;
  }
  const SND = {
    key(){ if (!audio()) return; const t = ac.currentTime;          // пластик клавиши уходит вниз
      noise(t, .018, 1800 + Math.random() * 500, 1.2, .25); tone(t, 210 + Math.random() * 30, .03, .12); },
    strike(){ if (!audio()) return; const t = ac.currentTime;       // литера бьёт по валику через ленту
      const r = .9 + Math.random() * .2;
      noise(t, .045, 2600 * r, .9, .9);
      noise(t, .012, 6500 * r, .7, .45, 'highpass');
      tone(t, 120 * r, .05, .5);                                     // глухой удар по резиновому валику
      tone(t, 3150 * r, .07, .035); tone(t, 4720 * r, .05, .025);    // звон стального рычага
      noise(t + .06, .01, 5200, 1.5, .18);                           // спуск каретки — шаг
    },
    space(){ if (!audio()) return; const t = ac.currentTime;
      noise(t, .03, 900, 1, .3); tone(t, 140, .04, .18); noise(t + .03, .01, 5200, 1.5, .2); },
    shift(){ if (!audio()) return; const t = ac.currentTime;        // сегмент переезжает в верхний регистр
      noise(t, .06, 700, .8, .35); tone(t, 85, .09, .35); noise(t + .05, .02, 2200, 1, .2); },
    back(){ if (!audio()) return; const t = ac.currentTime;
      noise(t, .015, 2000, 1.2, .25); noise(t + .04, .015, 4200, 1.5, .25); },
    bell(){ if (!audio()) return; const t = ac.currentTime;         // звонок за несколько знаков до края
      tone(t, 2380, 1.4, .16); tone(t, 5960, .6, .05); tone(t, 2394, 1.2, .08); },
    ret(){ if (!audio()) return; const t = ac.currentTime;          // рычаг возврата: перевод строки + каретка едет
      for (let i = 0; i < 3; i++) noise(t + i * .035, .012, 3800, 2, .35);
      const f = noise(t + .09, .38, 1200, 1.5, .22); f.frequency.setValueAtTime(1500, t + .09); f.frequency.linearRampToValueAtTime(700, t + .45);
      for (let i = 0; i < 9; i++) noise(t + .1 + i * .035, .008, 6000, 2, .08);
      noise(t + .47, .07, 600, .8, .7); tone(t + .47, 95, .1, .45); },
    paper(){ if (!audio()) return; const t = ac.currentTime;        // лист заправляют, валик проворачивается
      for (let i = 0; i < 7; i++) noise(t + i * .07 + Math.random() * .03, .09, 3000 + Math.random() * 2500, .7, .12, 'bandpass');
      for (let i = 0; i < 12; i++) noise(t + .1 + i * .045, .01, 4200, 2, .16); },
  };

  /* --- нажатия --- */
  let shift = false, lock = false;
  function anim(name){
    mv.detachAnimation(name, { fade: false });
    mv.appendAnimation(name, { repetitions: 1, fade: false });
  }
  function newLine(){ SND.ret(); lines.push([]); col = 0; if (lines.length > 60) lines.shift(); animatePaper(); anim('Return'); moveCarriage(carOffset(0)); }
  /* --- рычаги с литерами: каждый знак отбивает свой рычаг по валику через ленту --- */
  const SWING = -136.3 * Math.PI / 180;                // от корзины до точки печати
  const BAR_OF = {}; let bi = 0;
  KEYS.forEach(k => { if (k.lo) BAR_OF[k.name] = bi++; });
  let bars = null, ribbon = null;
  function findBars(){
    if (bars) return bars;
    findCarriage(); if (!scene3) return null;
    bars = [];
    scene3.traverse(o => {
      const m = /^TW_Bar_(\d\d)$/.exec(o.name); if (m) bars[+m[1]] = { o, q: o.quaternion.clone(), a: 0, t: -1 };
      if (o.name === 'TW_Ribbon') ribbon = { o, y: o.position.y, lift: 0 };
    });
    return bars;
  }
  let barRaf = 0, last = 0;
  function strike(k, onHit){
    const B = findBars(); const bar = B && B[BAR_OF[k.name]];
    if (!bar) { onHit(); return; }
    bar.t = 0; bar.hit = onHit;
    if (!barRaf){ last = performance.now(); barRaf = requestAnimationFrame(stepBars); }
  }
  const UP = .05, HOLD = .012, DOWN = .11;
  function stepBars(now){
    const dt = Math.min((now - last) / 1000, .05); last = now; let busy = false, lift = 0;
    bars.forEach(b => {
      if (!b || b.t < 0) return;
      b.t += dt; let k;
      if (b.t < UP) k = Math.pow(b.t / UP, 1.6);                         // разгон к валику
      else if (b.t < UP + HOLD) { k = 1; if (b.hit) { const h = b.hit; b.hit = null; h(); } }
      else if (b.t < UP + HOLD + DOWN) { if (b.hit) { const h = b.hit; b.hit = null; h(); } const u = (b.t - UP - HOLD) / DOWN; k = 1 - (1 - Math.pow(1 - u, 2)); }
      else { k = 0; b.t = -1; }
      b.o.quaternion.copy(b.q); if (k > 0) b.o.rotateX(SWING * k);
      lift = Math.max(lift, Math.min(1, k * 1.4));
      if (b.t >= 0) busy = true;
    });
    if (ribbon) ribbon.o.position.y = ribbon.y + 0.0055 * lift;     // вибратор поднимает ленту под литеру
    scene3.queueRender && scene3.queueRender();
    barRaf = busy ? requestAnimationFrame(stepBars) : 0;
  }
  function typeChar(ch, k){
    if (col >= COLS) newLine();
    if (ch !== ' ' && k) {
      const c0 = col; col++;
      strike(k, () => { SND.strike(); if (c0 === COLS - 8) SND.bell(); put(ch, c0); moveCarriage(carOffset(Math.max(col, c0 + 1))); });
      return;
    }
    SND.space(); if (col === COLS - 8) SND.bell();
    col++; draw(); moveCarriage(carOffset(col));
  }
  function put(ch, c){
    const ln = lines[lines.length - 1];
    ln[c] = { ch, col: c, dx: (Math.random() - .5) * 1.2, dy: (Math.random() - .5) * 1.4,
              g: 20 + (Math.random() * 45 | 0), a: (0.78 + Math.random() * 0.22).toFixed(2) };
    draw();
  }
  function press(k, viaShift){
    if (!typing) return;
    anim(k.name);
    if (k.fn === 'space') return typeChar(' ');
    if (k.fn === 'shift') { SND.shift(); shift = !shift; return; }
    if (k.fn === 'lock') { SND.shift(); lock = !lock; return; }
    if (k.fn === 'tab' || k.fn === 'margin') SND.key(); else if (k.lo) SND.key();
    if (k.fn === 'tab') { col = Math.min(COLS - 1, (Math.floor(col / 8) + 1) * 8); moveCarriage(carOffset(col)); return; }
    if (k.fn === 'margin') return;
    const up = viaShift !== undefined ? viaShift : (shift || lock);
    typeChar(up ? k.up : k.lo, k);
    if (viaShift === undefined) shift = false;
  }
  function backspace(){
    const ln = lines[lines.length - 1];
    SND.back();
    if (col > 0) { col--; ln[col] = undefined; draw(); moveCarriage(carOffset(col)); }
    else if (lines.length > 1) { lines.pop(); col = lines[lines.length - 1].length; animatePaper(); moveCarriage(carOffset(col)); }
  }
  function onKey(e){
    if (!typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input,textarea')) return;
    if (e.key === 'Escape') { stop(); return; }
    if (e.key === 'Enter') { e.preventDefault(); newLine(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }
    if (e.code === 'Space') { e.preventDefault(); press(SPACE); return; }
    if (e.key === 'Shift') { if (!e.repeat) { SND.shift(); anim('K_3_0'); } return; }
    let hit = CHAR[e.key];
    if (!hit && CODE[e.code]) { const [r, c] = CODE[e.code]; hit = [byRC(r, c), e.shiftKey !== (lock)]; }
    if (!hit || !hit[0]) return;
    e.preventDefault();
    press(hit[0], hit[0].lo ? hit[1] : undefined);
  }
  function onKeyUp(e){ if (typing && (e.code === 'Space' || e.key === 'Enter')) e.preventDefault(); }
  /* клик мышью по клавише модели (без перетаскивания) */
  let down = null;
  mv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  mv.addEventListener('pointerup', e => {
    if (!typing || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    if (e.target.closest && e.target.closest('.hs')) return;
    const hit = mv.positionAndNormalFromPoint(e.clientX, e.clientY); if (!hit) return;
    const p = hit.position;
    if (Math.abs(p.x) < 0.1 && p.z > 0.12 && p.z < 0.142 && p.y < 0.05) return press(SPACE);
    let best = null, bd = 1;
    KEYS.forEach(k => { const d = Math.hypot(p.x - k.x, p.z - k.z); if (d < bd) { bd = d; best = k; } });
    if (best && bd < 0.012 && p.y > best.y - 0.03) press(best);
  });

  /* --- режим печати --- */
  let typing = false, saved = null;
  const panel = document.createElement('div');
  panel.className = 'tw-panel'; panel.hidden = true;
  panel.innerHTML = `<span>Печатайте на клавиатуре или нажимайте клавиши модели. Enter — новая строка, Esc — выйти.</span>
    <button type="button" data-tw="sheet">Новый лист</button>`;
  viewer.appendChild(panel);
  const sheetBtn = panel.querySelector('[data-tw=sheet]');
  // кнопки не должны забирать фокус: иначе пробел/Enter при печати «нажимают» их ещё раз
  sheetBtn.addEventListener('mousedown', e => e.preventDefault());
  sheetBtn.addEventListener('click', () => { sheetBtn.blur(); SND.paper(); setupPaper(); lines = [[]]; col = 0; shown = 0; animatePaper(); anim('Return'); moveCarriage(carOffset(0)); });
  function start(){
    typing = true;
    saved = { orbit: mv.cameraOrbit, target: mv.cameraTarget, rot: mv.autoRotate };
    mv.autoRotate = false; mv.resetTurntableRotation && mv.resetTurntableRotation(0);
    mv.cameraTarget = '0m 0.11m -0.03m'; mv.cameraOrbit = '0deg 54deg 0.72m';
    setupPaper(); moveCarriage(carOffset(col)); panel.hidden = false; sync();
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
  }
  function stop(){
    typing = false; panel.hidden = true; sync(); moveCarriage(0);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('keyup', onKeyUp);
  }
  function sync(){
    mv.querySelectorAll('.hs.act[data-action=type]').forEach(b => {
      b.classList.toggle('on', typing); b.textContent = typing ? '✕ Закончить' : '⌨ Печатать';
    });
    viewer.classList.toggle('typing', typing);
  }
  mv.addEventListener('click', e => {
    const b = e.target.closest('.hs.act[data-action=type]'); if (!b) return;
    e.stopPropagation(); b.blur(); typing ? stop() : start();
  });
  window.addEventListener('hashchange', stop, { once: true });
}
