/* Факс Sharp FO-135: «Отправить факс в редакцию».
   Посетитель пишет заметку → лист втягивается в податчик, на дисплее идёт набор номера,
   звучит факсовое соединение, а из передней щели выползает «факсимильная» копия. */
function faxControls(mv){
  if (!mv) return;
  const viewer = mv.closest('.viewer');
  const W = 1024, H = 1024;
  let ready = false, FLIP = true, busy = false, sound = true;
  const T = {};          // name -> {tex, cv, ctx}
  let startNode = null, scene3 = null;

  /* ---------- текстуры на canvas ---------- */
  function mk(matName, w, h){
    const mat = mv.model.materials.find(m => m.name === matName);
    if (!mat) return null;
    const tex = mv.createCanvasTexture(); const cv = tex.source.element;
    cv.width = w; cv.height = h;
    const th = Object.getOwnPropertySymbols(tex.source).map(k => tex.source[k]).find(v => v && v.isTexture);
    FLIP = th ? th.flipY !== false : true;
    mat.pbrMetallicRoughness.baseColorTexture.setTexture(tex);
    mat.pbrMetallicRoughness.setBaseColorFactor([1, 1, 1, 1]);   // выходной лист в модели скрыт, пока нет копии
    try { tex.sampler.setWrapS(33071); tex.sampler.setWrapT(33071); tex.sampler.setMinFilter(9729); } catch (e) {}
    return { tex, cv, ctx: cv.getContext('2d'), w, h, mat };
  }
  // базовая система координат: y=0 — дальний край развёртки, y=h — ближний (v=0 в Blender)
  function begin(t, mirror){
    const c = t.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, t.w, t.h);
    let flip = FLIP; if (mirror) flip = !flip;
    c.setTransform(1, 0, 0, flip ? -1 : 1, 0, flip ? t.h : 0);
    return c;
  }
  function end(t){ t.tex.source.update(); }

  /* ---------- содержимое листов ---------- */
  const MONO = '"Courier New", "Liberation Mono", "PT Mono", monospace';
  const SERIF = 'Georgia, "PT Serif", "Times New Roman", serif';
  function wrap(c, text, maxW){
    const out = [];
    text.split('\n').forEach(par => {
      let line = '';
      par.split(/\s+/).forEach(w => {
        const t = line ? line + ' ' + w : w;
        if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  let message = '';
  const page = document.createElement('canvas'); page.width = W; page.height = H;   // оригинал
  const copy = document.createElement('canvas'); copy.width = W; copy.height = H;   // факсимильная копия
  function stamp(){
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function renderPages(){
    let c = page.getContext('2d');
    c.fillStyle = '#f3f1ea'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#9a2a20'; c.font = `bold 46px ${SERIF}`; c.fillText('В РЕДАКЦИЮ', 70, 110);
    c.fillStyle = '#9a2a20'; c.fillRect(70, 130, W - 140, 4);
    c.fillStyle = '#1f1d1a'; c.font = `40px ${MONO}`;
    wrap(c, message || '…', W - 150).slice(0, 15).forEach((ln, i) => c.fillText(ln, 75, 210 + i * 52));
    c.font = `italic 30px ${SERIF}`; c.fillStyle = '#6d665a';
    c.fillText('Энциклопедия СМИ Свердловской области', 75, H - 70);

    c = copy.getContext('2d');
    c.fillStyle = '#f6f5ee'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#111'; c.font = `bold 24px ${MONO}`;
    c.fillText(`${stamp()}  ОТ: ЭНЦИКЛОПЕДИЯ СМИ  ТЕЛ: 343 371-29-01   С.01`, 30, 40);
    c.fillRect(30, 52, W - 60, 2);
    c.drawImage(page, 0, 70, W, H - 70);
    // «факсимильность»: чёрно-белый порог, зерно, полосы
    const img = c.getImageData(0, 60, W, H - 60), a = img.data;
    for (let y = 0; y < img.height; y++){
      const streak = Math.random() < 0.025 ? 60 : 0;
      for (let x = 0; x < W; x++){
        const i = (y * W + x) * 4, g = (a[i] + a[i + 1] + a[i + 2]) / 3 + (Math.random() - .5) * 70 - streak;
        const v = g < 150 ? 25 : 246;
        a[i] = a[i + 1] = v; a[i + 2] = v - 4;
      }
    }
    c.putImageData(img, 0, 60);
  }

  /* ---------- рисование состояний ---------- */
  let pulled = 0, emerged = 0;           // 0..H
  function drawIn(){
    const t = T.in; if (!t) return;
    const c = begin(t, false);
    const top = Math.round(pulled);     // лист уезжает к щели (вниз развёртки)
    if (top < H) c.drawImage(page, 0, 0, W, H - top, 0, top, W, H - top);
    end(t);
  }
  function drawOut(){
    const t = T.out; if (!t) return;
    const c = begin(t, true);           // зеркально: верх листа у щели, читается спереди
    const e = Math.round(emerged);
    if (e > 0) c.drawImage(copy, 0, H - e, W, e, 0, 0, W, e);
    end(t);
  }
  let lcdText = ['', ''];
  function drawLcd(){
    const t = T.lcd; if (!t) return;
    const c = begin(t, false);
    c.fillStyle = '#9aa883'; c.fillRect(0, 0, t.w, t.h);
    c.fillStyle = '#0e1509'; c.font = `bold 52px ${MONO}`;
    c.fillText(lcdText[0], 70, 58); c.fillText(lcdText[1], 70, 118);
    end(t);
  }
  function lcd(a, b){ lcdText = [a || '', b || '']; drawLcd(); }

  /* ---------- звук (Web Audio, без файлов) ---------- */
  let ac = null, master = null;
  function audio(){
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .12; master.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, t0, dur, vol = 1, type = 'sine'){
    if (!sound) return;
    const a = audio(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, a.currentTime + t0);
    g.gain.linearRampToValueAtTime(vol, a.currentTime + t0 + .01);
    g.gain.setValueAtTime(vol, a.currentTime + t0 + dur - .02); g.gain.linearRampToValueAtTime(0, a.currentTime + t0 + dur);
    o.connect(g); g.connect(master); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + .05);
  }
  const DTMF = { 1:[697,1209],2:[697,1336],3:[697,1477],4:[770,1209],5:[770,1336],6:[770,1477],7:[852,1209],8:[852,1336],9:[852,1477],0:[941,1336] };
  function dtmf(d, t0){ const p = DTMF[d]; if (p) { tone(p[0], t0, .09, .5); tone(p[1], t0, .09, .5); } }
  function handshake(t0){
    tone(1100, t0, .5, .6);                               // CNG
    tone(2100, t0 + .7, 1.6, .55);                        // CED — тот самый «вой»
    for (let i = 0; i < 26; i++) tone(Math.random() < .5 ? 1650 : 1850, t0 + 2.5 + i * .045, .045, .4, 'square'); // V.21
    for (let i = 0; i < 18; i++) tone(800 + Math.random() * 2400, t0 + 3.8 + i * .07, .07, .35, 'sawtooth');      // «шипение» модема
  }
  function hiss(t0, dur){
    if (!sound) return;
    const a = audio(), n = a.sampleRate * dur, buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (.5 + .5 * Math.sin(i / 90));
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = .8; g.gain.value = .35;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(master); s.start(a.currentTime + t0);
  }

  /* ---------- кнопка START на модели ---------- */
  function findNodes(){
    scene3 = Object.getOwnPropertySymbols(mv).map(k => mv[k]).find(v => v && v.isScene);
    if (scene3) scene3.traverse(o => {
      if (o.name === 'FO_StartCopy') startNode = o;
      if (o.name === 'FO_LCD') o.position.y = 0.0012;   // стекло дисплея над рамкой панели
    });
  }
  function pressStart(){
    if (!startNode) return;
    startNode.position.y = -0.0015; scene3.queueRender && scene3.queueRender();
    setTimeout(() => { startNode.position.y = 0; scene3.queueRender && scene3.queueRender(); }, 220);
  }

  /* ---------- сценарий отправки ---------- */
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function animate(dur, fn){
    return new Promise(res => {
      const t0 = performance.now();
      const step = now => { const k = Math.min((now - t0) / dur, 1); fn(k); k < 1 ? requestAnimationFrame(step) : res(); };
      requestAnimationFrame(step);
    });
  }
  async function send(){
    if (busy || !ready) return;
    busy = true; sync();
    message = textarea.value.trim() || PRESET[0];
    renderPages(); pulled = 0; emerged = 0; drawIn(); drawOut();
    mv.autoRotate = false;
    pressStart(); tone(1400, 0, .08, .5);
    const number = '3433712901';
    lcd('НАБОР', '');
    for (let i = 0; i < number.length; i++){ dtmf(number[i], 0); lcd('НАБОР', number.slice(0, i + 1)); await wait(140); }
    lcd('СОЕДИНЕНИЕ', '...'); handshake(.1);
    await wait(4800);
    lcd('ПЕРЕДАЧА', 'СТР. 01'); hiss(0, 6.5);
    await animate(6500, k => {
      pulled = k * H; drawIn();
      emerged = Math.max(0, (k - .08) / .92) * H; drawOut();
      if (Math.random() < .3) lcd('ПЕРЕДАЧА', 'СТР. 01  ' + '▮'.repeat(1 + (k * 8 | 0)));
    });
    tone(1000, 0, .45, .5);
    lcd('ОТПРАВЛЕНО', 'OK  ' + stamp().slice(-5));
    busy = false; sent = true; sync();
  }
  function reset(){
    if (busy) return;
    message = textarea.value.trim() || PRESET[0];
    renderPages(); pulled = 0; emerged = 0; drawIn(); drawOut(); lcd(stamp().slice(0, 10), stamp().slice(-5) + '  АВТО'); sent = false; sync();
  }

  /* ---------- панель ---------- */
  const PRESET = [
    'Срочно в номер! На Уралмаше запустили новый пресс. Фото будет к вечеру.',
    'Поздравляем коллектив редакции с юбилеем газеты! Желаем острых перьев и свежих новостей.',
    'Исправление в завтрашний номер: на второй полосе читать «Свердловск», а не «Свердловскъ».'
  ];
  let sent = false;
  const panel = document.createElement('div');
  panel.className = 'tw-panel fax-panel'; panel.hidden = true;
  panel.innerHTML = `<textarea maxlength="400" rows="3" aria-label="Текст факса"></textarea>
    <div class="fax-btns">
      <button type="button" data-f="send">▶ Отправить</button>
      <button type="button" data-f="tear" class="ghost">Оторвать лист</button>
      <button type="button" data-f="snd" class="ghost" aria-pressed="true">🔊</button>
    </div>`;
  viewer.appendChild(panel);
  const textarea = panel.querySelector('textarea');
  textarea.value = PRESET[Math.random() * PRESET.length | 0];
  textarea.addEventListener('input', () => { if (!busy && !sent) { message = textarea.value; renderPages(); drawIn(); } });
  panel.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  panel.querySelector('[data-f=send]').addEventListener('click', send);
  panel.querySelector('[data-f=tear]').addEventListener('click', reset);
  const sb = panel.querySelector('[data-f=snd]');
  sb.addEventListener('click', () => { sound = !sound; sb.textContent = sound ? '🔊' : '🔇'; sb.setAttribute('aria-pressed', sound); });

  let open = false, saved = null;
  function setup(){
    if (ready || !mv.model) return;
    T.in = mk('FO_DocIn', W, H); T.out = mk('FO_DocOut', W, H); T.lcd = mk('FO_LCD', 640, 136);
    findNodes(); ready = !!(T.in && T.out);
    reset();
  }
  function start(){
    open = true; setup();
    saved = { orbit: mv.cameraOrbit, target: mv.cameraTarget };
    mv.autoRotate = false; mv.resetTurntableRotation && mv.resetTurntableRotation(0);
    mv.cameraOrbit = '62deg 50deg 1.05m'; mv.cameraTarget = 'auto auto auto';
    panel.hidden = false; sync();
  }
  function stop(){ if (busy) return; open = false; panel.hidden = true; sync(); }
  function sync(){
    mv.querySelectorAll('.hs.act[data-action=fax]').forEach(b => { b.classList.toggle('on', open); b.textContent = open ? '✕ Закрыть' : '📠 Отправить факс'; });
    viewer.classList.toggle('typing', open);
    panel.querySelector('[data-f=send]').disabled = busy;
    panel.querySelector('[data-f=tear]').disabled = busy || !sent;
    textarea.disabled = busy;
  }
  // до первого открытия: в податчике лежит лист с заметкой, дисплей показывает дату
  mv.addEventListener('load', () => { setup(); });
  if (mv.loaded) setup();
  mv.addEventListener('click', e => {
    const b = e.target.closest('.hs.act[data-action=fax]'); if (!b) return;
    e.stopPropagation(); b.blur(); open ? stop() : start();
  });
}
