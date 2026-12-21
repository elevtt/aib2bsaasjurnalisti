/* Раздел «Карта»: стилизованная рельефная карта Свердловской области из слоёв-террас.
   Цвет — цвет текста темы (--ink). Каждый слой полупрозрачный: где слои лежат друг на друге,
   цвет плотнее — равнины тусклые, горы ярче. Появляется из правого верхнего угла. */
import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';

const BASE = 'img/map/';
const STEP = 0.1;                           // высота одной ступени
// плотность и яркость слоёв считаются от их числа: нижний плотный, каждый следующий добавляет плотности и света
const alphaOf = (i, n) => i === 0 ? 0.62 : 0.26 + 0.2 * (i / (n - 1));
const boostOf = (i, n) => 0.6 * Math.pow(i / Math.max(1, n - 1), 1.15);

// цвета берутся у самого блока карты: в тёмной карусели на главной они свои, не как у страницы
let colorSrc = document.documentElement;
function cssColor(name){
  const c = new THREE.Color(); c.setStyle(getComputedStyle(colorSrc).getPropertyValue(name).trim() || '#888'); return c;
}

const VERT = `
  uniform float uProg, uLayer, uDiag; uniform vec2 uCorner;
  varying vec3 vN; varying float vP;
  void main(){
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float d = distance(wp.xz, uCorner) / uDiag;          // 0 — северо-восточный угол, 1 — юго-запад
    float p = clamp(uProg * 2.0 - d * 0.9 - uLayer * 0.12, 0.0, 1.0);
    p = p * p * (3.0 - 2.0 * p);
    float wave = sin(p * 3.14159265);
    wp.y = wp.y * (p + 0.35 * wave) + 0.06 * wave;          // ступени поднимаются мягкой волной
    vP = p;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FRAG = `
  uniform vec3 uInk, uPaper, uL, uHi; uniform float uShadow, uAlpha, uBoost;
  varying vec3 vN; varying float vP;
  void main(){
    float lit = clamp(dot(normalize(vN), normalize(uL)), 0.0, 1.0);
    vec3 col = mix(mix(uInk, uHi, uBoost), uPaper, (1.0 - lit) * uShadow * (1.0 - uBoost * 0.5));
    gl_FragColor = vec4(col, uAlpha * smoothstep(0.0, 0.45, vP));
  }`;

function shapesFrom(polys){
  return polys.map(p => {
    const s = new THREE.Shape(p.o.map(([x, y]) => new THREE.Vector2(x, -y)));
    s.holes = p.h.map(h => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, -y))));
    return s;
  });
}

export async function mountMap(host, opts = {}){
  const TOUR = !!opts.tour;
  colorSrc = host;          // режим карусели: облёт городов, без карточек, без зума колесом
  const data = await fetch(BASE + 'layers.json?v=4').then(r => r.json());
  if (!host.isConnected) return;

  // габариты по нижнему слою
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  data.layers[0].forEach(p => p.o.forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }));
  const W = maxX - minX, D = maxY - minY;

  const ink = cssColor('--ink'), paper = cssColor('--paper');
  const isDark = () => !!host.closest('.hero') || document.documentElement.dataset.theme === 'dark';
  const shadowFor = () => isDark() ? 0.5 : 0.55;
  const hiFor = () => isDark() ? new THREE.Color(1, 0.97, 0.88) : new THREE.Color(0, 0, 0);
  const shared = {
    uProg: { value: 0 }, uDiag: { value: Math.hypot(W, D) }, uCorner: { value: new THREE.Vector2(maxX, minY) },
    uInk: { value: ink.clone() }, uPaper: { value: paper.clone() }, uShadow: { value: shadowFor() },
    uL: { value: new THREE.Vector3(-0.5, 0.8, -0.3) }, uHi: { value: hiFor() }
  };
  const group = new THREE.Group();
  const disposables = [];
  data.layers.forEach((polys, i) => {
    const geo = new THREE.ExtrudeGeometry(shapesFrom(polys), {
      depth: STEP - 0.016, curveSegments: 4, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, i * STEP + 0.008, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.FrontSide,
      uniforms: { ...shared, uLayer: { value: i }, uAlpha: { value: alphaOf(i, data.layers.length) }, uBoost: { value: boostOf(i, data.layers.length) } }
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = i;
    group.add(mesh); disposables.push(geo, mat);
  });

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement; canvas.className = 'map-canvas';
  host.appendChild(canvas);
  const scene = new THREE.Scene(); scene.add(group);
  const labels = document.createElement('div'); labels.className = 'map-labels'; host.appendChild(labels);

  // ---- редакции: отметки городов из каталога изданий ----
  const accent = cssColor('--accent');
  const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
  const places = data.places || {}, placeOf = {};
  Object.keys(places).forEach(n => { placeOf[norm(n)] = n; });
  const byCity = new Map(), regional = [];
  (window.ARTICLES || []).forEach(a => {
    const k = placeOf[norm(a.city)];
    if (k){ if (!byCity.has(k)) byCity.set(k, []); byCity.get(k).push(a); } else regional.push(a);
  });
  const HOME = 'Екатеринбург';
  // высота рельефа в точке: верх самого высокого слоя, в который она попадает
  const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++){
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const topAt = (x, y) => { for (let i = data.layers.length - 1; i >= 0; i--)
    for (const p of data.layers[i]) if (inRing(p.o, x, y) && !p.h.some(h => inRing(h, x, y))) return (i + 1) * STEP; return 0; };
  const pinMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const stemGeo = new THREE.CylinderGeometry(0.007, 0.007, 1, 8).translate(0, 0.5, 0);
  const headGeo = new THREE.SphereGeometry(1, 20, 14);
  const dotGeo = new THREE.CircleGeometry(0.055, 32).rotateX(-Math.PI / 2);
  const ringGeo = new THREE.RingGeometry(0.055, 0.07, 48).rotateX(-Math.PI / 2);
  disposables.push(pinMat, ringMat, stemGeo, headGeo, dotGeo, ringGeo);
  const order = [...byCity.keys()].sort((a, b) => (b === HOME) - (a === HOME) || byCity.get(b).length - byCity.get(a).length);
  const pins = order.map((city, n) => {
    const [x, y] = places[city], home = city === HOME, h = topAt(x, y);
    const len = home ? 0.9 : 0.5 + 0.06 * Math.min(3, byCity.get(city).length - 1);
    const g = new THREE.Group(); g.position.set(x, h, y); g.renderOrder = 50;
    const stem = new THREE.Mesh(stemGeo, pinMat); stem.scale.y = len;
    const head = new THREE.Mesh(headGeo, pinMat); head.scale.setScalar(home ? 0.05 : 0.034); head.position.y = len;
    const dot = new THREE.Mesh(dotGeo, pinMat); dot.position.y = 0.003; if (home) dot.scale.setScalar(1.4);
    const rings = [0, 1].map(() => { const r = new THREE.Mesh(ringGeo, ringMat.clone()); r.position.y = 0.004; disposables.push(r.material); g.add(r); return r; });
    [stem, head, dot].forEach(m => { m.renderOrder = 50; g.add(m); });
    rings.forEach(r => r.renderOrder = 49);
    g.visible = false; group.add(g);
    const el = document.createElement('button'); el.type = 'button';
    el.className = 'map-pin' + (home ? ' home' : '');
    const cnt = byCity.get(city).length + (home ? regional.length : 0);
    el.innerHTML = '<b></b><span></span>'; el.firstChild.textContent = city; el.lastChild.textContent = cnt;
    el.setAttribute('aria-label', city + ': изданий — ' + cnt);
    el.addEventListener('click', e => {
      e.stopPropagation();
      if (!TOUR) return openPop(city, el);
      const list = byCity.get(city);                  // в карусели — сразу к статье, у Екатеринбурга — на карту
      location.hash = list.length === 1 && !(city === HOME && regional.length) ? '#/a/' + list[0].slug : '#/map';
    });
    labels.appendChild(el);
    return { city, g, rings, stem, head, len, el, n, home };
  });
  // ---- хроника: какие издания существовали в выбранный год ----
  const YEAR_NOW = new Date().getFullYear();
  let Y = YEAR_NOW;                                     // выбранный год
  const aliveAt = (a, y) => (!a.year || a.year <= y) && (!a.yearEnd || a.yearEnd >= y);
  const listOf = city => (byCity.get(city) || []).concat(city === HOME ? regional : []);
  function applyYear(){
    for (const p of pins){
      const n = listOf(p.city).filter(a => aliveAt(a, Y)).length;
      p.alive = n > 0;
      if (n && p.el.lastChild.textContent !== String(n)){ p.el.lastChild.textContent = n; p.bw = 0; }
    }
    if (popCity) renderPop(popCity);
  }

  // карточка со списком изданий города
  const pop = document.createElement('div'); pop.className = 'map-pop'; pop.hidden = true; host.appendChild(pop);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const item = a => `<li><a href="#/a/${encodeURIComponent(a.slug)}"><b>${esc(a.name)}</b><small>${esc(a.kind)}${a.year ? ' · с ' + a.year : ''}${a.active === false ? ' · не выходит' : ''}</small></a></li>`;
  let popCity = null;
  function renderPop(city){
    const f = a => aliveAt(a, Y);
    const list = (byCity.get(city) || []).filter(f), reg = city === HOME ? regional.filter(f) : [];
    pop.innerHTML = `<button type="button" class="map-pop-x" aria-label="Закрыть">×</button><h3>${esc(city)}${Y < YEAR_NOW ? ` <small>в ${Y} году</small>` : ''}</h3><ul>${list.map(item).join('')}</ul>` +
      (reg.length ? `<h4>Областные издания</h4><ul>${reg.map(item).join('')}</ul>` : '');
    pop.querySelector('.map-pop-x').onclick = closePop;
  }
  function openPop(city, el){
    if (popCity === city){ closePop(); return; }
    popCity = city; renderPop(city);
    pop.hidden = false; pins.forEach(p => p.el.classList.toggle('on', p.city === city));
  }
  function closePop(){ popCity = null; pop.hidden = true; pins.forEach(p => p.el.classList.remove('on')); }
  const onDoc = e => { if (!pop.hidden && !pop.contains(e.target)) closePop(); };
  const onKey = e => { if (e.key === 'Escape') closePop(); };
  document.addEventListener('pointerdown', onDoc); document.addEventListener('keydown', onKey);

  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const controls = new OrbitControls(cam, canvas);
  controls.target.set(0, 0, TOUR ? 0 : D * 0.1); controls.enableDamping = true; controls.dampingFactor = 0.07;
  controls.minDistance = 2.2; controls.maxPolarAngle = Math.PI * 0.46;
  controls.enabled = false;
  if (TOUR){ controls.enableZoom = false; controls.enablePan = false; }

  // камера: вся страна по ширине экрана
  const END = new THREE.Vector3();
  function fit(aspect){
    const dir = (aspect < 1 ? new THREE.Vector3(0, 0.86, 0.51) : new THREE.Vector3(0, 0.6, 0.8)).normalize();
    const vf = THREE.MathUtils.degToRad(cam.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
    // по высоте кадра видна проекция глубины карты: D * dir.y
    const d = Math.max((W * (TOUR ? 0.74 : 0.56)) / Math.tan(hf / 2), (D * dir.y * 0.8) / Math.tan(vf / 2));
    END.copy(dir).multiplyScalar(TOUR ? d : d * 1.06).add(controls.target); controls.maxDistance = d * 1.8;   // на странице карты снизу шкала — карту чуть выше
  }
  function resize(){
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.fov = w / h < 1 ? 40 : 30; cam.updateProjectionMatrix(); fit(w / h);
    if (!controls.enabled){ cam.position.copy(END); controls.update(); }
  }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();


  // ---- шкала времени ----
  let playing = false, playFrom = 0, playY0 = 0, tl = null;
  const events = (window.ARTICLES || []).flatMap(a => [
    a.year && { y: a.year, t: /газет|журнал/i.test(a.kind || '') ? 'первый номер' : 'начало вещания', a },
    a.yearEnd && { y: a.yearEnd + 1, t: 'закрытие', a, end: true }]).filter(Boolean).sort((x, y) => x.y - y.y);
  if (!TOUR && events.length){
    const Y0 = Math.floor((events[0].y - 3) / 10) * 10;
    tl = document.createElement('div'); tl.className = 'map-tl';
    tl.innerHTML = `<button type="button" class="map-tl-play" aria-label="Проиграть историю"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
      <div class="map-tl-body"><div class="map-tl-head"><b class="map-tl-year"></b><span class="map-tl-ev"></span></div>
      <div class="map-tl-track"><div class="map-tl-ticks"></div><input type="range" min="${Y0}" max="${YEAR_NOW}" step="1" value="${YEAR_NOW}" aria-label="Год"></div>
      <div class="map-tl-scale"></div></div>`;
    host.appendChild(tl);
    const range = tl.querySelector('input'), yearEl = tl.querySelector('.map-tl-year'), evEl = tl.querySelector('.map-tl-ev'), playBtn = tl.querySelector('.map-tl-play');
    const pct = y => (y - Y0) / (YEAR_NOW - Y0) * 100;
    tl.querySelector('.map-tl-ticks').innerHTML = events.map(e => `<i class="${e.end ? 'end' : ''}" style="left:${pct(e.y)}%" title="${e.y} — ${esc(e.a.name)}"></i>`).join('');
    const sc = []; for (let d = Math.ceil(Y0 / 20) * 20; d <= YEAR_NOW; d += 20) sc.push(`<span style="left:${pct(d)}%">${d}</span>`);
    tl.querySelector('.map-tl-scale').innerHTML = sc.join('');
    const label = () => {
      yearEl.textContent = Y;
      const last = events.filter(e => e.y <= Y).pop();
      evEl.innerHTML = last ? `${last.y} · ${esc(last.a.name)} — ${last.t}${last.a.city && !/област/i.test(last.a.city) ? ', ' + esc(last.a.city) : ''}` : 'изданий из каталога ещё нет';
      range.style.setProperty('--p', pct(Y) + '%');
    };
    const setYear = y => { y = Math.round(y); if (y === Y) return; Y = y; range.value = y; applyYear(); label(); };
    range.addEventListener('input', () => { stopPlay(); setYear(+range.value); });
    const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>', ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
    function stopPlay(){ playing = false; tl.classList.remove('playing'); playBtn.innerHTML = ICON_PLAY; playBtn.setAttribute('aria-label', 'Проиграть историю'); }
    playBtn.addEventListener('click', () => {
      if (playing) return stopPlay();
      playing = true; tl.classList.add('playing'); playBtn.innerHTML = ICON_PAUSE; playBtn.setAttribute('aria-label', 'Пауза');
      if (Y >= YEAR_NOW) setYear(Y0);
      playFrom = performance.now(); playY0 = Y;
    });
    tl.tick = now => {
      if (!playing) return;
      const y = playY0 + (now - playFrom) / 1000 * 9;        // 9 лет в секунду: вся история — около 13 с
      setYear(Math.min(YEAR_NOW, y)); if (y >= YEAR_NOW) stopPlay();
    };
    label();
  }

  // ---- облёт городов (слайд карусели) ----
  let touring = TOUR, tourStart = 0, tourIdx = -1;
  const tourCap = TOUR ? Object.assign(document.createElement('div'), { className: 'map-tour' }) : null;
  if (tourCap) host.appendChild(tourCap);
  const tourOrder = (() => {               // от Екатеринбурга к ближайшему следующему
    const left = pins.slice(), out = [];
    let cur = left.find(p => p.home) || left[0];
    while (cur){ out.push(cur); left.splice(left.indexOf(cur), 1);
      cur = left.sort((a, b) => a.g.position.distanceTo(cur.g.position) - b.g.position.distanceTo(cur.g.position))[0]; }
    return out;
  })();
  const MOVE = 1000, HOLD = 1100, TOUR0 = 4400;
  const camFrom = new THREE.Vector3(), tgtFrom = new THREE.Vector3(), camTo = new THREE.Vector3(), tgtTo = new THREE.Vector3();
  const ease2 = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  function aim(p, i){
    camFrom.copy(cam.position); tgtFrom.copy(controls.target);
    if (p){ p.g.getWorldPosition(tgtTo); tgtTo.y += 0.15; camTo.copy(END).multiplyScalar(0.4).add(tgtTo); }
    else { tgtTo.set(0, 0, 0); camTo.copy(END); }
    tourIdx = i;
    pins.forEach(q => q.el.classList.toggle('on', q === p));
    if (tourCap){
      if (p){
        const list = byCity.get(p.city).concat(p.home ? regional : []);
        tourCap.innerHTML = '<b></b><span></span>';
        tourCap.firstChild.textContent = p.city;
        tourCap.lastChild.textContent = list.map(a => a.name).join(' · ');
        tourCap.classList.add('on');
      } else tourCap.classList.remove('on');
    }
  }
  function tourStep(now){
    if (!touring) return;
    const t = now - T0 - TOUR0; if (t < 0) return;
    const slot = MOVE + HOLD, i = Math.floor(t / slot);
    if (i !== tourIdx) aim(tourOrder[i] || null, i);
    const k = Math.min(1, (t - i * slot) / MOVE), e = ease2(k);
    cam.position.lerpVectors(camFrom, camTo, e); controls.target.lerpVectors(tgtFrom, tgtTo, e);
    if (i >= tourOrder.length && k >= 1) stopTour(true);
  }
  function stopTour(done){
    if (!touring) return;
    touring = false; pins.forEach(q => q.el.classList.remove('on')); tourCap && tourCap.classList.remove('on');
    controls.autoRotate = true; controls.autoRotateSpeed = 0.35;
  }
  if (TOUR) controls.addEventListener('start', () => { stopTour(); controls.autoRotate = false; });

  // смена темы — плавная перекраска
  const fromInk = new THREE.Color(), fromPaper = new THREE.Color(), fromHi = new THREE.Color();
  let toHi = hiFor(); let toAccent = null; const fromAccent = new THREE.Color();
  let toInk = ink.clone(), toPaper = paper.clone(), tc = 1, tcStart = 0, watchUntil = 0;
  function retarget(){
    const i = cssColor('--ink'), p = cssColor('--paper');
    if (i.equals(toInk) && p.equals(toPaper)) return;
    fromInk.copy(shared.uInk.value); fromPaper.copy(shared.uPaper.value); fromHi.copy(shared.uHi.value);
    toInk = i; toPaper = p; toHi = hiFor(); toAccent = cssColor('--accent'); fromAccent.copy(pinMat.color); tc = 0; tcStart = performance.now(); shared.uShadow.value = shadowFor();
  }
  const mo = new MutationObserver(() => { retarget(); watchUntil = performance.now() + 2500; });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // появление: карта въезжает из правого верхнего угла, ступени поднимаются волной оттуда же
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T0 = performance.now(), DUR = reduce ? 1 : 3000;
  const FROM = new THREE.Vector3(W * 0.35, 0, -D * 0.55);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  let raf = 0;
  function frame(now){
    if (!host.isConnected){ dispose(); return; }
    raf = requestAnimationFrame(frame);
    const t = Math.min(1, (now - T0) / DUR);
    shared.uProg.value = t;
    group.position.copy(FROM).multiplyScalar(1 - easeOut(Math.min(1, t * 1.25)));
    if (!controls.enabled && t >= 1){ controls.enabled = true; host.classList.add('ready'); }
    if (TOUR) tourStep(now);
    if (tl) tl.tick(now);
    controls.update();
    if (now < watchUntil) retarget();
    if (tc < 1){
      tc = Math.min(1, (now - tcStart) / 900);
      shared.uInk.value.lerpColors(fromInk, toInk, tc); shared.uPaper.value.lerpColors(fromPaper, toPaper, tc); shared.uHi.value.lerpColors(fromHi, toHi, tc);
      if (toAccent){ pinMat.color.lerpColors(fromAccent, toAccent, tc); pins.forEach(p => p.rings.forEach(r => r.material.color.copy(pinMat.color))); }
    }
    animatePins(now);
    renderer.render(scene, cam);
    placePins();
  }
  // иглы падают сверху одна за другой, когда рельеф поднялся; под ними расходятся круги
  const PIN0 = T0 + DUR * 0.8, v3 = new THREE.Vector3();
  const backOut = k => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
  // длина игл подбирается один раз под стартовый ракурс так, чтобы подписи не перекрывались
  let lengthsChosen = false;
  function chooseLengths(){
    lengthsChosen = true;
    const w = host.clientWidth, h = host.clientHeight, placed = [];
    const pad = 4, hit = (a, b) => a[0] < b[2] + pad && a[2] + pad > b[0] && a[1] < b[3] + pad && a[3] + pad > b[1];
    group.updateMatrixWorld(true);
    for (const p of pins){
      if (!p.bw){ p.bw = p.el.offsetWidth; p.bh = p.el.offsetHeight; }
      const base = p.len, opts = p.home ? [base, base * 1.2, base * 0.8] : [base, base * 0.6, base * 1.45, base * 0.3, base * 1.9, base * 2.4, base * 0.15, base * 1.15, base * 2.9];
      let pick = opts[0], pickBox = null, pickHits = Infinity;
      for (const L of opts){
        v3.set(0, L, 0).applyMatrix4(p.g.matrixWorld).project(cam);
        const sx = (v3.x * 0.5 + 0.5) * w, sy = (-v3.y * 0.5 + 0.5) * h;
        const box = [sx - p.bw / 2, sy - p.bh - 10, sx + p.bw / 2, sy - 10];
        const n = placed.filter(b => hit(box, b)).length;
        if (n < pickHits){ pick = L; pickBox = box; pickHits = n; }
        if (!n) break;
      }
      p.len = pick; placed.push(pickBox);
      p.stem.scale.y = pick; p.head.position.y = pick;
    }
  }
  let animLast = 0, animDt = 0;
  function animatePins(now){
    animDt = animLast ? Math.min(0.25, (now - animLast) / 1000) : 0; animLast = now;
    if (!lengthsChosen && now >= PIN0) chooseLengths();
    for (const p of pins){
      const t0 = PIN0 + p.n * 140, k = reduce ? 1 : Math.min(1, Math.max(0, (now - t0) / 650));
      if (p.v === undefined) p.v = 1;
      const tv = p.alive === false ? 0 : 1;
      if (p.v !== tv){                                   // появление/исчезновение по шкале — около 0,4 с
        const prev = p.v, st = animDt / 0.4; p.v = tv > p.v ? Math.min(1, p.v + st) : Math.max(0, p.v - st * 1.3);
        if (prev === 0 && p.v > 0) p.born = now;
      }
      const pop2 = p.born ? Math.max(0, 1 - (now - p.born) / 500) : 0;   // при появлении головка чуть «подпрыгивает»
      p.g.visible = k > 0 && p.v > 0.01; p.k = k;
      if (!p.g.visible) continue;
      const ev = backOut(Math.min(1, p.v * 1.0));
      p.g.scale.set(Math.max(0.001, p.v), Math.max(0.001, backOut(k) * ev), Math.max(0.001, p.v));
      p.head.scale.setScalar((p.home ? 0.05 : 0.034) * (1 + 0.6 * Math.sin(pop2 * Math.PI)));
      p.rings.forEach((r, i) => {
        const ph = k < 1 ? 0 : ((now - t0 - 650) / 2400 + i * 0.5 + p.n * 0.13) % 1;
        r.visible = k >= 1; r.scale.setScalar(1 + ph * (p.home ? 4.2 : 3.2)); r.material.opacity = 0.55 * (1 - ph);
      });
    }
  }
  // подписи стоят над своей иглой и никуда не переезжают; если перекрываются —
  // та, что дальше от камеры, плавно становится полупрозрачной и уходит под ближнюю
  let lastW = 0, lastT = 0;
  function placePins(){
    const now = performance.now(), dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0; lastT = now;
    const w = host.clientWidth, h = host.clientHeight;
    if (w !== lastW){ lastW = w; pins.forEach(p => { p.bw = 0; }); }
    for (const p of pins){
      p.g.updateWorldMatrix(true, false);
      v3.set(0, p.len * p.g.scale.y, 0).applyMatrix4(p.g.matrixWorld).project(cam);
      if (!p.bw){ p.bw = p.el.offsetWidth; p.bh = p.el.offsetHeight; }
      const sx = (v3.x * 0.5 + 0.5) * w, sy = (-v3.y * 0.5 + 0.5) * h;
      const bx = Math.min(Math.max(sx - p.bw / 2, 6), w - p.bw - 6);   // не уезжать за край экрана
      p.box = [bx, sy - p.bh - 10, bx + p.bw, sy - 10];
      p.depth = v3.z - (p.home ? 0.02 : 0);           // Екатеринбург чуть «ближе» — в приоритете
    }
    const pad = 3, hit = (a, b) => a[0] < b[2] + pad && a[2] + pad > b[0] && a[1] < b[3] + pad && a[3] + pad > b[1];
    const byDepth = pins.filter(p => p.v === undefined || p.v > 0.3).sort((a, b) => a.depth - b.depth);   // ближние первыми
    const shown = [];
    byDepth.forEach((p, i) => {
      const covered = shown.some(q => hit(p.box, q.box));
      if (!covered) shown.push(p);
      p.target = covered ? 0.18 : 1;
      p.el.style.zIndex = 100 - i;
    });
    for (const p of pins){
      if (p.fade === undefined) p.fade = p.target;
      p.fade += (p.target - p.fade) * Math.min(1, dt * 7);           // плавно, около 0,3 с
      const appear = p.k >= 0.6 ? Math.min(1, (p.k - 0.6) / 0.4) : 0;
      p.el.style.transform = `translate(${p.box[0]}px,${p.box[1]}px)`;
      const vv = p.v === undefined ? 1 : p.v;
      p.el.style.opacity = (appear * p.fade * vv).toFixed(3);
      p.el.style.pointerEvents = p.k >= 1 && p.fade > 0.6 && vv > 0.6 ? 'auto' : 'none';
    }
  }

  function dispose(){
    cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); controls.dispose();
    document.removeEventListener('pointerdown', onDoc); document.removeEventListener('keydown', onKey);
    disposables.forEach(d => d.dispose()); renderer.dispose();
  }
  raf = requestAnimationFrame(frame);
  return dispose;
}
