(function(){
const A = window.ARTICLES.slice();
const app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const bySlug = Object.fromEntries(A.map(a => [a.slug, a]));
const MODEL = 'models/black-tulip.glb';
const groups = ['Все', ...Array.from(new Set(A.map(a => a.group)))];
let state = { group: 'Все', q: '', sort: 'year' };

function viewer(opts){
  const o = Object.assign({ orbit: '28deg 76deg auto', hotspots: true, src: MODEL, alt: '3D-модель', kind: 'monument' }, opts||{});
  return `<model-viewer src="${o.src}" ${o.kind==='house'?'data-house ':''}${o.kind==='tv'?'data-tv ':''}alt="${o.alt}" ${o.autoplay?'autoplay ':''}
      camera-controls touch-action="pan-y" auto-rotate auto-rotate-delay="1500" rotation-per-second="14deg"
      camera-orbit="${o.orbit}" min-camera-orbit="auto 5deg auto" max-camera-orbit="auto 88deg auto"
      field-of-view="32deg" exposure="${o.exposure||1.15}" shadow-intensity="1.1" shadow-softness=".8"
      environment-image="neutral" interaction-prompt="auto" ar ar-modes="webxr scene-viewer quick-look">
      ${(o.spots||[]).map((s,i)=>`<button class="hs${s.action?' act':''}" ${s.action?`data-action="${s.action}" data-side="${s.side||''}" `:''}slot="hotspot-s${i}" data-position="${s.pos}" data-normal="${s.normal}" data-visibility-attribute="visible">${s.label}</button>`).join('')}
      ${o.kind==='monument' ? `
      <button class="hs" slot="hotspot-letters" data-position="0.9m 0.85m 1.15m" data-normal="0m 0m 1m" data-visibility-attribute="visible">Надпись «АФГАН»</button>
      <button class="hs" slot="hotspot-warrior" data-position="0m 4.0m -0.4m" data-normal="0m 0m 1m" data-visibility-attribute="visible">Воин</button>` : ''}
    </model-viewer>`;
}


const MODEL_INFO = {
  'veteran-afganistana': { kind:'monument', alt:'3D-модель памятника «Чёрный тюльпан» в Екатеринбурге', orbit:'28deg 78deg auto',
    cap:'памятник «Чёрный тюльпан», Екатеринбург. Вращайте, приближайте.', slideCap:'Памятник «Чёрный тюльпан» · Екатеринбург' },
  'znamya-pobedy': { kind:'house', alt:'3D-модель дома редакции «Знамя Победы», Сухой Лог', orbit:'-25deg 78deg auto',
    cap:'дом редакции, ул. Пушкинская, 4, Сухой Лог. Окна иногда мигают. Тыл и торцы — условные.', slideCap:'Дом редакции · ул. Пушкинская, 4, Сухой Лог' },
  'tv-dinur': { kind:'tv', alt:'3D-модель: от кинескопного телевизора к плазме, «ТВ ДИНУР»', orbit:'18deg 80deg auto',
    cap:'от кинескопного телевизора к плазме с тем же логотипом. Через несколько секунд пойдут помехи.', slideCap:'От кинескопа к плазме · «ТВ ДИНУР»' }
};
function modelBlock(a){
  const m = MODEL_INFO[a.slug] || MODEL_INFO['veteran-afganistana'];
  return `<div class="viewer">${viewer({src:a.model,kind:m.kind,alt:m.alt,orbit:m.orbit})}<div class="cap"><b>3D:</b> ${m.cap}</div></div>`;
}

function card(a){
  return `<a class="card" href="#/a/${a.slug}">
    <div class="pic">
      ${a.model ? '<span class="badge3d">3D</span>' : ''}
      ${a.active ? '' : '<span class="badge-off">не выходит</span>'}
      <img src="${a.image}" alt="${esc(a.name)}" loading="lazy">
    </div>
    <div class="body">
      <div class="meta">${esc(a.kind)} · с ${a.year}</div>
      <h3>${esc(a.name)}</h3>
      <div class="sub">${esc(a.city)}</div>
      <div class="snip">${esc(a.created)}</div>
    </div></a>`;
}

function filtered(){
  const q = state.q.trim().toLowerCase();
  let r = A.filter(a => (state.group === 'Все' || a.group === state.group) &&
    (!q || (a.name + ' ' + a.city + ' ' + a.created + ' ' + a.merits + ' ' + a.now).toLowerCase().includes(q)));
  r.sort(state.sort === 'year' ? (x,y) => x.year - y.year : (x,y) => x.name.replace(/[«»]/g,'').localeCompare(y.name.replace(/[«»]/g,''), 'ru'));
  return r;
}

function renderGrid(){
  const r = filtered();
  document.getElementById('grid').innerHTML = r.length ? r.map(card).join('') : '<div class="empty">Ничего не найдено. Попробуйте изменить запрос.</div>';
  document.getElementById('count').textContent = r.length + ' из ' + A.length;
  document.querySelectorAll('.chip[data-g]').forEach(c => c.classList.toggle('on', c.dataset.g === state.group));
  document.querySelectorAll('.chip[data-s]').forEach(c => c.classList.toggle('on', c.dataset.s === state.sort));
}

function home(){
  const tl = A.slice().sort((x,y) => x.year - y.year);
  app.innerHTML = `
  <section class="hero"><div class="hero-inner">
    <div class="hero-copy">
      <div class="eyebrow">Свердловский творческий союз журналистов</div>
      <div class="slide-info" id="slideInfo"></div>
      <div class="hero-btns"><a class="btn" id="slideLink" href="#/catalog">Читать статью</a><a class="btn ghost" href="#/catalog">Каталог</a></div>
    </div>
    <div class="stage"><div class="stage-models" id="stageModels"></div>
      <div class="stage-cap" id="stageCap"></div>
      <button class="car-arrow l" id="carPrev" aria-label="Назад">‹</button><button class="car-arrow r" id="carNext" aria-label="Вперёд">›</button>
    </div>
    <div class="car-bar"><div class="car-dots" id="carDots"></div><div class="car-track"><i id="carFill"></i></div></div>
  </div></section>

  <section class="section" id="catalog"><div class="wrap">
    <h2>Каталог изданий</h2>
    <p class="lede">Газеты, журналы и телекомпании, оставившие след в истории Свердловской области.</p>
    <hr class="rule">
    <div class="filters">
      ${groups.map(g => `<button class="chip" data-g="${esc(g)}">${esc(g)}</button>`).join('')}
      <input class="search" id="q" type="search" placeholder="Поиск по названию, городу, тексту…" value="${esc(state.q)}">
      <button class="chip" data-s="year">По году</button><button class="chip" data-s="name">По алфавиту</button>
      <span class="count" id="count"></span>
    </div>
    <div class="grid" id="grid"></div>
  </div></section>

  <section class="section" id="timeline" style="background:var(--paper2)"><div class="wrap">
    <h2>Хроника основания</h2>
    <p class="lede">Когда и где появлялись издания, рассказывавшие о жизни региона.</p>
    <div class="timeline">
      ${tl.map(a => `<div class="tl-item"><div class="tl-year">${a.year}</div><a href="#/a/${a.slug}">${esc(a.name)}</a><small>${esc(a.kind)} · ${esc(a.city)}</small></div>`).join('')}
    </div>
  </div></section>`;
  carousel();
  renderGrid();
  document.getElementById('q').addEventListener('input', e => { state.q = e.target.value; renderGrid(); });
  app.querySelectorAll('.chip[data-g]').forEach(c => c.onclick = () => { state.group = c.dataset.g; renderGrid(); });
  app.querySelectorAll('.chip[data-s]').forEach(c => c.onclick = () => { state.sort = c.dataset.s; renderGrid(); });
}


const SLIDE_MS = 25000;
const SLIDE_ORDER = ['veteran-afganistana','znamya-pobedy','tv-dinur'];

let carTimer = null, showToken = 0;
function carousel(){
  if (carTimer) cancelAnimationFrame(carTimer);
  const arts = (window.ARTIFACTS||[]).filter(x => x.model && x.carousel !== false);
  // случайный экспонат при каждой загрузке страницы
  const pick = arts.length ? arts[Math.floor(Math.random() * arts.length)] : null;
  const artSlide = pick ? [{ isArt:true, slug:'artifacts', model:pick.carouselModel || pick.model, name:'Артефакты',
      kind:'Раздел', orbit: pick.carouselOrbit || pick.orbit,
      text:'То, что стояло на редакционных столах и полках.',
      cap: pick.name, artSlug: pick.slug, exposure: pick.exposure || .85, autoplay: pick.carouselAutoplay ?? !!pick.autoplay }] : [];
  // слайд «Карта редакций»: живая карта области с облётом городов
  const cities = new Set(A.map(a => a.city).filter(c => c && !/област/i.test(c)));
  const plural = (n, f) => n % 10 === 1 && n % 100 !== 11 ? f[0] : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? f[1] : f[2]);
  const mapSlide = [{ isMap:true, slug:'map', name:'Карта редакций', kind:'Раздел',
      text:'Где в области живут редакции.' }];
  const slides = artSlide.concat(mapSlide, A.filter(a => a.model && a.carousel !== false).sort((x,y) => {
    const i = SLIDE_ORDER.indexOf(x.slug), j = SLIDE_ORDER.indexOf(y.slug);
    return (i<0?99:i) - (j<0?99:j);
  }));
  if (!slides.length) return;
  const info = document.getElementById('slideInfo'), box = document.getElementById('stageModels'),
        cap = document.getElementById('stageCap'), fill = document.getElementById('carFill'),
        dots = document.getElementById('carDots'), link = document.getElementById('slideLink'),
        hero = document.querySelector('.hero');
  dots.innerHTML = slides.map((s,i) => `<button data-i="${i}" aria-label="${esc(s.name)}"></button>`).join('');
  let cur = -1, elapsed = 0, last = performance.now(), paused = false;
  const brief = t => { t = String(t); if (t.length < 230) return t; const c = t.slice(0,230); const k = c.lastIndexOf('. '); return (k>80 ? c.slice(0,k+1) : c.replace(/\s+\S*$/,'') + '…'); };
  function show(i){
    i = (i + slides.length) % slides.length; cur = i; elapsed = 0;
    const a = slides[i];
    const token = ++showToken;
    info.classList.add('out');
    setTimeout(() => {
      if (token !== showToken) return;   // пролистали дальше — этот текст уже не нужен
      info.innerHTML = (a.isArt || a.isMap)
        ? `<div class="si-kind">Раздел энциклопедии</div><h1>${esc(a.name)}</h1><p>${esc(a.text)}</p>`
        : `<div class="si-kind">${esc(a.kind)} · ${esc(a.city)} · с ${a.year}</div><h1>${esc(a.name)}</h1><p>${esc(brief(a.created))}</p>`;
      info.classList.remove('out');
    }, 280);
    link.href = a.isMap ? '#/map' : a.isArt ? '#/artifact/' + a.artSlug : '#/a/' + a.slug;
    link.textContent = a.isMap ? 'Открыть карту' : a.isArt ? 'Смотреть артефакт' : 'Читать статью';
    const mi = a.isMap ? { slideCap:'Карта редакций · Свердловская область' } : a.isArt ? { kind:'artifact', alt:'3D-модель: ' + a.cap, orbit:a.orbit, exposure:a.exposure, autoplay:a.autoplay, slideCap:'Артефакт · ' + a.cap }
                       : (MODEL_INFO[a.slug] || MODEL_INFO['veteran-afganistana']);
    cap.innerHTML = `<b>${esc(mi.slideCap)}</b> · ` + (a.isMap ? 'нажмите на город' : 'потяните, чтобы повернуть');
    // уходящие слайды: всё, что уже затухало, убираем сразу, текущий — плавно гасим
    box.querySelectorAll('.slide.leaving').forEach(el => el.remove());
    box.querySelectorAll('.slide:not(.leaving)').forEach(el => {
      el.classList.add('leaving'); el.classList.remove('in');
      setTimeout(() => el.remove(), 700);
    });
    const d = document.createElement('div'); d.className = 'slide';
    if (a.isMap){
      d.innerHTML = '<div class="map-host map-slide" role="img" aria-label="Карта Свердловской области с городами, где работают редакции"></div>';
      box.appendChild(d);
      const host = d.firstChild;
      import('../map/map.js?v=24').then(m => m.mountMap(host, { tour: true })).catch(err => console.error(err));
    } else {
      d.innerHTML = viewer({ src: a.model, kind: mi.kind, alt: mi.alt, orbit: mi.orbit, exposure: mi.exposure, autoplay: mi.autoplay });
      box.appendChild(d);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('in')));
    dots.querySelectorAll('button').forEach((b,k) => b.classList.toggle('on', k === i));
  }
  dots.onclick = e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); };
  document.getElementById('carPrev').onclick = () => show(cur - 1);
  document.getElementById('carNext').onclick = () => show(cur + 1);
  hero.onmouseenter = () => paused = true; hero.onmouseleave = () => paused = false;
  function loop(now){
    if (!document.body.contains(fill)) return;
    const dt = now - last; last = now;
    if (!paused && !document.hidden && slides.length > 1) elapsed += dt;
    fill.style.transform = `scaleX(${Math.min(elapsed / SLIDE_MS, 1)})`;
    if (elapsed >= SLIDE_MS) show(cur + 1);
    carTimer = requestAnimationFrame(loop);
  }
  show(0); carTimer = requestAnimationFrame(loop);
}

function article(slug){
  const a = bySlug[slug];
  if (!a) { app.innerHTML = '<div class="wrap section"><h2>Статья не найдена</h2><a href="#/">На главную</a></div>'; return; }
  const list = A.slice().sort((x,y) => x.year - y.year);
  const i = list.findIndex(x => x.slug === slug);
  const prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
  document.title = a.name.replace(/[«»]/g,'') + ' — Энциклопедия СМИ Свердловской области';
  app.innerHTML = `
  <article class="article"><div class="wrap">
    <div class="crumbs"><a href="#/">Энциклопедия</a> / <a href="#/catalog">Каталог</a> / ${esc(a.kind)}</div>
    <div class="art-head">
      <div class="meta">${esc(a.kind)}</div>
      <h1>${esc(a.name)}</h1>
      <div class="facts"><span><b>Город:</b> ${esc(a.city)}</span><span><b>Основано:</b> ${a.year}</span><span><b>Статус:</b> ${a.active ? 'выходит' : 'не выходит'}</span></div>
    </div>
    <div class="art-grid">
      <div class="text">
        <section class="part"><h2 data-n="1">Создание</h2><p>${esc(a.created)}</p></section>
        <section class="part"><h2 data-n="2">Заслуги и трудности</h2><p>${esc(a.merits)}</p></section>
        <section class="part"><h2 data-n="3">Сейчас</h2><p>${esc(a.now)}</p></section>
        ${a.author ? `<div class="byline">Подготовила ${esc(a.author)}</div>` : ''}
      </div>
      <aside class="side">
        <div class="figure"><img src="${a.image}" alt="${esc(a.name)}"></div>
        ${a.model ? modelBlock(a) : ''}
        ${(() => { const rel = (window.ARTIFACTS||[]).filter(x => x.publication === a.slug);
          return rel.length ? `<div class="rel-arts"><b>Артефакты:</b> ${rel.map(x => `<a href="#/artifact/${x.slug}">${esc(x.name)}</a>`).join(', ')}</div>` : ''; })()}
      </aside>
    </div>
    <nav class="pn">
      <a href="#/a/${prev.slug}"><small>← Раньше</small><span>${esc(prev.name)}</span></a>
      <a class="r" href="#/a/${next.slug}"><small>Позже →</small><span>${esc(next.name)}</span></a>
    </nav>
  </div></article>`;
  window.scrollTo(0,0);
}



const ART = (window.ARTIFACTS||[]).slice();
function artCard(x){
  return `<a class="card" href="#/artifact/${x.slug}">
    <div class="pic"><span class="badge3d">3D</span><img src="${x.poster}" alt="${esc(x.name)}" loading="lazy"></div>
    <div class="body"><div class="meta">${esc(x.kind)} · ${esc(x.type)}</div><h3>${esc(x.name)}</h3>
    ${x.desc ? `<div class="snip">${esc(x.desc)}</div>` : ''}</div></a>`;
}
function artifacts(){
  document.title = 'Артефакты — Энциклопедия СМИ Свердловской области';
  const types = ['Все', ...Array.from(new Set(ART.map(x => x.type)))];
  app.innerHTML = `<div class="wrap section"><h2>Артефакты</h2><hr class="rule">
    <p class="lead">Предметы разных эпох, через которые можно прикоснуться к истории журналистики.</p>
    <div class="chips" id="atypes">${types.map((t,i)=>`<button class="chip${i?'':' on'}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    <div class="grid" id="agrid"></div></div>`;
  const draw = t => { document.getElementById('agrid').innerHTML = ART.filter(x => t==='Все' || x.type===t).map(artCard).join(''); };
  draw('Все');
  document.getElementById('atypes').onclick = e => { const b = e.target.closest('.chip'); if(!b) return;
    document.querySelectorAll('#atypes .chip').forEach(c => c.classList.toggle('on', c===b)); draw(b.dataset.t); };
  window.scrollTo(0,0);
}
function artifactPage(slug){
  const x = ART.find(y => y.slug === slug);
  if (!x) { app.innerHTML = '<div class="wrap section"><h2>Артефакт не найден</h2><a href="#/artifacts">Все артефакты</a></div>'; return; }
  document.title = x.name + ' — Артефакты';
  const pub = x.publication && bySlug[x.publication];
  app.innerHTML = `<article class="article"><div class="wrap">
    <div class="crumbs"><a href="#/">Энциклопедия</a> / <a href="#/artifacts">Артефакты</a> / ${esc(x.type)}</div>
    <div class="art-head"><div class="meta">${esc(x.kind)} · ${esc(x.type)}</div><h1>${esc(x.name)}</h1></div>
    <div class="af-grid">
      <div class="viewer big">${viewer({src:x.model,kind:'artifact',alt:'3D-модель: '+x.name,orbit:x.orbit,spots:x.spots,exposure:x.exposure||.85,autoplay:x.autoplay})}
        <div class="cap"><b>3D:</b> ${esc(x.cap || 'вращайте, приближайте; точки на модели подписывают части аппарата.')}</div></div>
      <div class="text">
        ${x.desc ? `<p class="lead">${esc(x.desc)}</p>` : ''}
        <dl class="facts-dl">${(x.facts||[]).map(f=>`<dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd>`).join('')}</dl>
        ${pub ? `<p><b>Связанное издание:</b> <a href="#/a/${pub.slug}">${esc(pub.name)}</a></p>` : ''}
      </div>
    </div>
    <nav class="pn"><a href="#/artifacts"><small>← Назад</small><span>Все артефакты</span></a></nav>
  </div></article>`;
  if (x.controls === 'dictaphone') dictaphoneControls(app.querySelector('.viewer.big model-viewer'));
  if (x.controls === 'typewriter') typewriterControls(app.querySelector('.viewer.big model-viewer'));
  if (x.controls === 'fax') faxControls(app.querySelector('.viewer.big model-viewer'));
  if (x.controls === 'telegraph') telegraphControls(app.querySelector('.viewer.big model-viewer'));
  if (x.controls === 'typeset') typesetControls(app.querySelector('.viewer.big model-viewer'));
  window.scrollTo(0,0);
}

const PEOPLE = (window.PERSONS||[]).slice();
const FACTS = (window.EVENTS||[]).slice();
function bioCard(x, base){
  return `<a class="card bio-card" href="#/${base}/${x.slug}">
    <div class="body"><div class="meta">${esc(x.role || '')}</div><h3>${esc(x.name)}</h3>
    <div class="snip">${esc(x.birth || x.path || (x.paragraphs && x.paragraphs[0]) || '')}</div></div></a>`;
}
function bioIndex(title, list, base, lede){
  document.title = title + ' — Энциклопедия СМИ Свердловской области';
  app.innerHTML = `<div class="wrap section"><h2>${esc(title)}</h2><hr class="rule">
    <p class="lede">${esc(lede)}</p>
    ${list.length ? `<div class="grid">${list.map(x => bioCard(x, base)).join('')}</div>` : '<div class="empty">Статей пока нет.</div>'}
  </div>`;
  window.scrollTo(0,0);
}
function bioArticle(list, slug, base, sectionTitle, sectionHash){
  const x = list.find(y => y.slug === slug);
  if (!x) { app.innerHTML = `<div class="wrap section"><h2>Статья не найдена</h2><a href="#/${sectionHash}">К разделу</a></div>`; return; }
  const i = list.findIndex(y => y.slug === slug);
  const prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
  const paras = [x.birth, x.path, x.works, x.awards, x.death].filter(Boolean);
  document.title = x.name + ' — ' + sectionTitle;
  app.innerHTML = `<article class="article"><div class="wrap">
    <div class="crumbs"><a href="#/">Энциклопедия</a> / <a href="#/${sectionHash}">${esc(sectionTitle)}</a></div>
    <div class="art-head"><div class="meta">${esc(x.role || '')}</div><h1>${esc(x.name)}</h1></div>
    <div class="text bio-text">
      ${paras.map(p => `<p>${esc(p)}</p>`).join('')}
      ${x.credit ? `<div class="byline">${esc(x.credit)}</div>` : ''}
    </div>
    ${list.length > 1 ? `<nav class="pn">
      <a href="#/${base}/${prev.slug}"><small>← Предыдущая</small><span>${esc(prev.name)}</span></a>
      <a class="r" href="#/${base}/${next.slug}"><small>Следующая →</small><span>${esc(next.name)}</span></a>
    </nav>` : ''}
  </div></article>`;
  window.scrollTo(0,0);
}
function persons(){
  bioIndex('Персоны', PEOPLE, 'person', 'Журналисты, редакторы, писатели и другие люди, оставившие след в истории уральских СМИ.');
}
function personPage(slug){ bioArticle(PEOPLE, slug, 'person', 'Персоны', 'persons'); }
function eventArticle(slug){
  const x = FACTS.find(y => y.slug === slug);
  if (!x) { app.innerHTML = '<div class="wrap section"><h2>Статья не найдена</h2><a href="#/events">К разделу</a></div>'; return; }
  const i = FACTS.findIndex(y => y.slug === slug);
  const prev = FACTS[(i - 1 + FACTS.length) % FACTS.length], next = FACTS[(i + 1) % FACTS.length];
  const paras = (x.paragraphs || []).filter(Boolean);
  document.title = x.name + ' — События и факты';
  app.innerHTML = `<article class="article"><div class="wrap">
    <div class="crumbs"><a href="#/">Энциклопедия</a> / <a href="#/events">События и факты</a></div>
    <div class="art-head"><div class="meta">${esc(x.role || '')}</div><h1>${esc(x.name)}</h1></div>
    <div class="text bio-text">
      ${paras.map(p => `<p>${esc(p)}</p>`).join('')}
      ${x.credit ? `<div class="byline">${esc(x.credit)}</div>` : ''}
    </div>
    ${FACTS.length > 1 ? `<nav class="pn">
      <a href="#/event/${prev.slug}"><small>← Предыдущая</small><span>${esc(prev.name)}</span></a>
      <a class="r" href="#/event/${next.slug}"><small>Следующая →</small><span>${esc(next.name)}</span></a>
    </nav>` : ''}
  </div></article>`;
  window.scrollTo(0,0);
}
function events(){
  bioIndex('События и факты', FACTS, 'event', 'Памятные даты, важные события и малоизвестные страницы истории уральской журналистики.');
}
function eventPage(slug){ eventArticle(slug); }

function about(){
  document.title = 'О проекте — Энциклопедия СМИ Свердловской области';
  app.innerHTML = `<div class="wrap section about"><h2>О проекте</h2><hr class="rule">
    <p>Истории изданий, людей и событий, составляющих журналистское наследие Свердловской области.</p>
    <p>Рядом со статьями стоят трёхмерные модели памятников, зданий и редакционных предметов. Модель можно повернуть и приблизить, а на телефоне поставить на стол.</p>
    <p>Свердловский творческий союз журналистов.</p></div>`;
  window.scrollTo(0,0);
}

function mapPage(){
  document.title = 'Карта — Энциклопедия СМИ Свердловской области';
  app.innerHTML = `<section class="map-page" aria-label="Рельефная карта Свердловской области">
    <div class="map-host" id="mapHost"><p class="map-hint">География региональных СМИ: города, редакции и связанные с ними истории. Нажмите на город, чтобы увидеть редакции.</p></div></section>`;
  window.scrollTo(0,0);
  const top = document.querySelector('.top');
  if (top) document.documentElement.style.setProperty('--top-h', top.offsetHeight + 'px');
  const host = document.getElementById('mapHost');
  import('../map/map.js?v=24').then(m => m.mountMap(host)).catch(err => {
    console.error(err);
    host.insertAdjacentHTML('beforeend', '<p class="map-fail">Не удалось показать карту. Попробуйте обновить страницу или открыть её в другом браузере.</p>');
  });
}

function route(){
  const h = location.hash.replace(/^#\/?/, '');
  const navKey = h.startsWith('person/') ? 'persons' : h.startsWith('event/') ? 'events' : h;
  document.querySelectorAll('.top nav a').forEach(n => n.classList.toggle('on', n.getAttribute('href') === '#/' + navKey));
  // на телефоне меню листается: активный пункт подвинуть в видимую часть
  const onLink = document.querySelector('.top nav a.on'), navEl = document.querySelector('.top nav');
  if (onLink && navEl && navEl.scrollWidth > navEl.clientWidth)
    navEl.scrollTo({ left: Math.max(0, onLink.offsetLeft - 16), behavior: 'smooth' });
  if (h.startsWith('a/')) return article(h.slice(2));
  if (h === 'about') return about();
  if (h === 'map') return mapPage();
  if (h === 'artifacts') return artifacts();
  if (h.startsWith('artifact/')) return artifactPage(h.slice(9));
  if (h === 'persons') return persons();
  if (h.startsWith('person/')) return personPage(h.slice(7));
  if (h === 'events') return events();
  if (h.startsWith('event/')) return eventPage(h.slice(6));
  document.title = 'Энциклопедия СМИ Свердловской области';
  home();
  if (h === 'catalog' || h === 'timeline') {
    const el = document.getElementById(h); if (el) setTimeout(() => el.scrollIntoView(), 30);
  } else window.scrollTo(0,0);
}

/* Плавное появление блоков при прокрутке (как смена текста в карусели) */
(function(){
  const SEL = ['.section h2','.lede','.rule','.filters','.card','.tl-item','.empty',
    '.crumbs','.art-head','.part','.byline','.figure','.side > .viewer','.pn a',
    '.af-grid > *','.lead','.chips','.facts-dl','.wrap > p','.wrap > ul','.wrap > h2','.wrap > h3'].join(',');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target; el.classList.add('in'); io.unobserve(el);
    el.addEventListener('transitionend', () => { el.style.transitionDelay = ''; }, { once: true });
  }), { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
  function scan(){
    document.querySelectorAll(SEL).forEach(el => {
      if (el.dataset.rv || el.closest('.hero')) return;
      el.dataset.rv = '1'; el.classList.add('rv');
      const sib = Array.from(el.parentNode.children).filter(c => c.matches(SEL));
      const i = sib.indexOf(el);
      if (i > 0) el.style.transitionDelay = (Math.min(i % 6, 5) * 70) + 'ms';
      io.observe(el);
    });
  }
  let t = 0;
  new MutationObserver(() => { cancelAnimationFrame(t); t = requestAnimationFrame(scan); })
    .observe(document.getElementById('app'), { childList: true, subtree: true });
  scan();
})();
window.addEventListener('hashchange', route);
route();
})();
