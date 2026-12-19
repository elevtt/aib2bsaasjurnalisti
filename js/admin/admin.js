(function(){
const SESSION_KEY = 'smi-admin-session';
const FAIL_KEY = 'smi-admin-fails';
const DRAFT_KEY = 'smi-admin-draft';
const SESSION_MS = 8 * 60 * 60 * 1000;
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60 * 1000;
const FILE_LIMIT = 450000;

const SECTIONS = [
  { id:'articles', title:'Каталог', source:() => window.ARTICLES || [] },
  { id:'persons', title:'Персоны', source:() => window.PERSONS || [] },
  { id:'events', title:'События и факты', source:() => window.EVENTS || [] },
  { id:'artifacts', title:'Артефакты', source:() => window.ARTIFACTS || [] }
];

const login = document.getElementById('login');
const shell = document.getElementById('shell');
const loginForm = document.getElementById('login-form');
const loginMsg = document.getElementById('login-msg');
const pending = new Map();
let section = 'articles';
let current = null;
let draft = loadDraft();

function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
}
function readJSON(key){
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
}
function session(){
  const s = readJSON(SESSION_KEY);
  if (!s || !s.exp || s.exp < Date.now()) { localStorage.removeItem(SESSION_KEY); return null; }
  return s;
}
function fails(){ return readJSON(FAIL_KEY) || { n:0, until:0 }; }
function lockLeft(){
  const f = fails();
  return f.until > Date.now() ? f.until - Date.now() : 0;
}
function verifyModerator(name, password){
  const okName = name.trim().toLowerCase() === 'moderator';
  const okPass = password === 'smi-moderator';
  return okName && okPass;
}
function showLogin(text){
  login.classList.remove('off');
  login.hidden = false;
  login.style.display = 'grid';
  shell.classList.remove('open');
  shell.hidden = true;
  shell.style.display = 'none';
  loginMsg.hidden = !text;
  loginMsg.className = 'msg';
  loginMsg.textContent = text || '';
}
function showShell(){
  login.classList.add('off');
  login.hidden = true;
  login.style.display = 'none';
  shell.classList.add('open');
  shell.hidden = false;
  shell.style.display = 'grid';
  const s = session();
  document.getElementById('who').textContent = s.name || s.email || '';
  ensureDraft();
  render();
}
function flush(){
  const item = list(section).find(x => x.slug === current);
  if (item && document.getElementById('editor').elements.name) readForm(item);
}
function updatePreview(item){
  const box = document.querySelector('.preview');
  if (!box) return;
  const img = previewSrc(section, item, section === 'artifacts' ? 'poster' : 'image');
  const model = previewSrc(section, item, 'model');
  let html = '';
  if (img && !String(img).endsWith('.glb')) html += '<img alt="" src="' + esc(img) + '">';
  if (model) html += '<model-viewer src="' + esc(model) + '" camera-controls auto-rotate alt="Просмотр модели"></model-viewer>';
  box.innerHTML = html;
}
function requireSession(){
  if (session()) return true;
  showLogin('Сессия закончилась. Войдите снова.');
  return false;
}

loginForm.addEventListener('submit', e => {
  e.preventDefault();
  const left = lockLeft();
  if (left) {
    showLogin('Слишком много попыток. Форма снова откроется через ' + Math.ceil(left / 60000) + ' мин.');
    return;
  }
  const name = document.getElementById('username').value;
  const password = document.getElementById('password').value;
  if (!verifyModerator(name, password)) {
    const f = fails();
    f.n += 1;
    if (f.n >= MAX_FAILS) { f.n = 0; f.until = Date.now() + LOCK_MS; }
    localStorage.setItem(FAIL_KEY, JSON.stringify(f));
    showLogin(f.until > Date.now()
      ? 'Слишком много попыток. Форма снова откроется через 5 мин.'
      : 'Неверное имя или пароль.');
    return;
  }
  localStorage.removeItem(FAIL_KEY);
  localStorage.setItem(SESSION_KEY, JSON.stringify({ name: name.trim(), exp: Date.now() + SESSION_MS }));
  document.getElementById('password').value = '';
  showShell();
});
document.getElementById('logout').addEventListener('click', () => {
  localStorage.removeItem(SESSION_KEY);
  showLogin('');
});
document.getElementById('reset').addEventListener('click', () => {
  if (!requireSession()) return;
  if (!confirm('Черновик этого браузера будет удалён. Сайт для посетителей не изменится.')) return;
  localStorage.removeItem(DRAFT_KEY);
  pending.clear();
  draft = null;
  current = null;
  ensureDraft();
  render();
});

function loadDraft(){
  const d = readJSON(DRAFT_KEY);
  return d && d.articles && d.persons && d.events && d.artifacts ? d : null;
}
function baseList(id){
  const src = SECTIONS.find(s => s.id === id).source();
  return JSON.parse(JSON.stringify(src));
}
function list(id){
  if (draft && draft[id]) return draft[id];
  return baseList(id);
}
function slugify(name){
  const map = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'j',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
  const s = String(name).toLowerCase().split('').map(ch => map[ch] != null ? map[ch] : ch).join('');
  const slug = s.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  return slug || 'zapis';
}
function uniqueSlug(items, name){
  let slug = slugify(name), n = 2;
  const taken = new Set(items.map(x => x.slug));
  while (taken.has(slug)) slug = slugify(name) + '-' + (n++);
  return slug;
}
function bioCount(r){
  return [r.name, r.role, r.birth, r.path, r.works, r.awards, r.death, r.credit].filter(Boolean).join('\n').length;
}
function field(label, html){ return '<label>' + esc(label) + html + '</label>'; }
function input(name, value, type){
  return '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : value) + '">';
}
function area(name, value){
  return '<textarea name="' + name + '">' + esc(value || '') + '</textarea>';
}
function fileField(name, label){
  return '<label>' + esc(label) + '<input name="' + name + '" type="file"></label>';
}
function previewSrc(id, record, fieldName){
  if (!record) return '';
  return pending.get(id + ':' + record.slug + ':' + fieldName) || record[fieldName] || '';
}

function renderNav(){
  document.getElementById('sections').innerHTML = SECTIONS.map(s =>
    '<button type="button" data-s="' + s.id + '"' + (s.id === section ? ' class="on"' : '') + '>' + esc(s.title) + '</button>'
  ).join('');
  document.getElementById('title').textContent = SECTIONS.find(s => s.id === section).title;
}
function renderList(){
  const items = list(section);
  const box = document.getElementById('list');
  box.innerHTML = items.length ? items.map(x =>
    '<li><button type="button" data-slug="' + esc(x.slug) + '"' + (current === x.slug ? ' class="on"' : '') + '>' +
    esc(x.name || 'Без названия') + '<small>' + esc(x.role || x.kind || x.type || x.city || '') + '</small></button></li>'
  ).join('') : '<li class="empty">Записей пока нет.</li>';
}
function renderEditor(){
  const form = document.getElementById('editor');
  const item = list(section).find(x => x.slug === current);
  if (!item) { form.innerHTML = '<p class="empty">Выберите запись или создайте новую.</p>'; return; }
  const img = previewSrc(section, item, section === 'artifacts' ? 'poster' : 'image');
  const model = previewSrc(section, item, 'model');
  let html = '';
  if (section === 'articles') {
    html += field('Название', input('name', item.name));
    html += field('Тип', input('kind', item.kind));
    html += field('Группа', input('group', item.group));
    html += field('Город', input('city', item.city));
    html += field('Год', input('year', item.year, 'number'));
    html += '<label><span>Статус</span><select name="active"><option value="1"' + (item.active ? ' selected' : '') + '>Выходит</option><option value="0"' + (item.active ? '' : ' selected') + '>Не выходит</option></select></label>';
    html += field('Автор строки «Подготовил»', input('author', item.author || ''));
    html += field('Создание', area('created', item.created));
    html += field('Заслуги и трудности', area('merits', item.merits));
    html += field('Сейчас', area('now', item.now));
    html += fileField('imageFile', 'Фотография');
    html += fileField('modelFile', '3D-файл, если нужен');
  } else if (section === 'persons') {
    html += field('Заголовок', input('name', item.name));
    html += field('Род занятий', input('role', item.role));
    html += field('Рождение и образование', area('birth', item.birth));
    html += field('Профессиональный путь', area('path', item.path));
    html += field('Книги, проекты, общественная работа', area('works', item.works));
    html += field('Награды и звания', area('awards', item.awards));
    html += field('Смерть', area('death', item.death));
    html += field('Подпись составителя', input('credit', item.credit));
    const n = bioCount(item);
    html += '<p class="count' + (n > 700 ? ' warn' : '') + '">' + n + ' знаков с пробелами. Предел — 700.</p>';
  } else if (section === 'events') {
    html += field('Заголовок', input('name', item.name));
    html += field('Строка под заголовком', input('role', item.role));
    html += field('Текст', area('text', (item.paragraphs || []).join('\n\n')));
    html += field('Подпись составителя', input('credit', item.credit));
    html += '<p class="note">Абзацы разделяйте пустой строкой.</p>';
  } else {
    html += field('Название', input('name', item.name));
    html += field('Тип', input('type', item.type));
    html += field('Вид', input('kind', item.kind));
    html += field('Описание', area('desc', item.desc));
    html += field('Подпись под моделью', area('cap', item.cap));
    const pubs = list('articles').map(a => '<option value="' + esc(a.slug) + '"' + (item.publication === a.slug ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('');
    html += '<label>Связанное издание<select name="publication"><option value="">Нет</option>' + pubs + '</select></label>';
    html += '<p class="note">Факты</p>';
    html += (item.facts || []).map((f, i) =>
      '<div class="row"><input name="factk" data-i="' + i + '" value="' + esc(f[0]) + '"><input name="factv" data-i="' + i + '" value="' + esc(f[1]) + '"></div>'
    ).join('');
    html += '<button type="button" id="add-fact" class="ghost">Ещё факт</button>';
    html += fileField('posterFile', 'Фотография');
    html += fileField('modelFile', '3D-файл');
    if (item.controls) html += '<p class="note">Особые действия этой модели настраивает разработчик. Новый файл можно только вращать и рассматривать.</p>';
  }
  html += '<div class="preview">';
  if (img && !String(img).endsWith('.glb')) html += '<img alt="" src="' + esc(img) + '">';
  if (model) html += '<model-viewer src="' + esc(model) + '" camera-controls auto-rotate alt="Просмотр модели"></model-viewer>';
  html += '</div>';
  html += '<div class="actions"><button type="submit">Сохранить в этом браузере</button><button type="button" id="del" class="danger">Удалить</button></div>';
  html += '<p id="save-msg" class="note">Посетители сайта эту правку не увидят, пока не подключена публикация.</p>';
  form.innerHTML = html;
  const addFact = document.getElementById('add-fact');
  if (addFact) addFact.addEventListener('click', () => {
    readForm(item);
    item.facts = item.facts || [];
    item.facts.push(['', '']);
    renderEditor();
  });
  document.getElementById('del').addEventListener('click', () => {
    if (!requireSession()) return;
    if (!confirm('Удалить запись из черновика?')) return;
    const items = list(section).filter(x => x.slug !== item.slug);
    ensureDraft();
    draft[section] = items;
    current = items.length ? items[0].slug : null;
    persist('Запись убрана из черновика.');
    render();
  });
}
function render(){
  renderNav();
  renderList();
  renderEditor();
}
function ensureDraft(){
  if (!draft) draft = {
    articles: baseList('articles'),
    persons: baseList('persons'),
    events: baseList('events'),
    artifacts: baseList('artifacts')
  };
}
function readForm(item){
  const form = document.getElementById('editor');
  const data = new FormData(form);
  const take = name => String(data.get(name) == null ? '' : data.get(name));
  if (section === 'articles') {
    item.name = take('name'); item.kind = take('kind'); item.group = take('group');
    item.city = take('city'); item.year = Number(take('year')) || item.year;
    item.active = take('active') === '1'; item.author = take('author') || null;
    item.created = take('created'); item.merits = take('merits'); item.now = take('now');
  } else if (section === 'persons') {
    ['name','role','birth','path','works','awards','death','credit'].forEach(k => item[k] = take(k));
  } else if (section === 'events') {
    item.name = take('name'); item.role = take('role'); item.credit = take('credit');
    item.paragraphs = take('text').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  } else {
    item.name = take('name'); item.type = take('type'); item.kind = take('kind');
    item.desc = take('desc'); item.cap = take('cap'); item.publication = take('publication') || null;
    const keys = [...form.querySelectorAll('[name=factk]')];
    const vals = [...form.querySelectorAll('[name=factv]')];
    item.facts = keys.map((k, i) => [k.value, vals[i] ? vals[i].value : '']).filter(f => f[0] || f[1]);
  }
  return data;
}
function storeFile(item, fieldName, file){
  return new Promise(resolve => {
    if (!file || !file.size) return resolve('none');
    const key = section + ':' + item.slug + ':' + fieldName;
    if (file.size > FILE_LIMIT) {
      pending.set(key, URL.createObjectURL(file));
      return resolve('big');
    }
    const reader = new FileReader();
    reader.onload = () => { item[fieldName] = reader.result; pending.delete(key); resolve('ok'); };
    reader.readAsDataURL(file);
  });
}
function persist(text){
  const copy = JSON.parse(JSON.stringify(draft));
  ['articles','artifacts'].forEach(id => copy[id].forEach(item => {
    ['image','poster','model'].forEach(f => { if (item[f] && String(item[f]).startsWith('blob:')) delete item[f]; });
  }));
  localStorage.setItem(DRAFT_KEY, JSON.stringify(copy));
  const msg = document.getElementById('save-msg');
  if (msg) { msg.className = 'note msg ok'; msg.textContent = text; }
}

document.getElementById('sections').addEventListener('click', e => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  flush();
  section = b.dataset.s;
  current = null;
  render();
});
document.getElementById('list').addEventListener('click', e => {
  const b = e.target.closest('[data-slug]'); if (!b) return;
  flush();
  current = b.dataset.slug;
  render();
});
document.getElementById('add').addEventListener('click', () => {
  if (!requireSession()) return;
  flush();
  ensureDraft();
  const blank = section === 'articles'
    ? { slug:'', name:'Новое издание', kind:'Газета', group:'Газеты', city:'', year:new Date().getFullYear(), active:true, image:'', author:null, created:'', merits:'', now:'', model:null }
    : section === 'artifacts'
    ? { slug:'', name:'Новый артефакт', type:'Техника редакции', kind:'Предмет', model:'', poster:'', orbit:'28deg 70deg auto', cap:'вращайте и приближайте модель.', publication:null, desc:'', facts:[], spots:[] }
    : section === 'events'
    ? { slug:'', name:'Новая статья', role:'', paragraphs:[], credit:'' }
    : { slug:'', name:'Новая статья', role:'', birth:'', path:'', works:'', awards:'', death:'', credit:'' };
  blank.slug = uniqueSlug(draft[section], blank.name);
  draft[section].unshift(blank);
  current = blank.slug;
  render();
});
document.getElementById('editor').addEventListener('submit', async e => {
  e.preventDefault();
  if (!requireSession()) return;
  const item = list(section).find(x => x.slug === current);
  if (!item) return;
  const data = readForm(item);
  if (section === 'persons' && bioCount(item) > 700) {
    const msg = document.getElementById('save-msg');
    msg.className = 'note msg';
    msg.textContent = 'Статья длиннее 700 знаков. Сократите текст и сохраните снова.';
    renderList();
    return;
  }
  ensureDraft();
  const idx = draft[section].findIndex(x => x.slug === item.slug);
  draft[section][idx] = item;
  let big = false;
  if (section === 'articles') {
    const image = await storeFile(item, 'image', data.get('imageFile'));
    const model = await storeFile(item, 'model', data.get('modelFile'));
    big = image === 'big' || model === 'big';
  }
  if (section === 'artifacts') {
    const poster = await storeFile(item, 'poster', data.get('posterFile'));
    const model = await storeFile(item, 'model', data.get('modelFile'));
    big = poster === 'big' || model === 'big';
  }
  updatePreview(item);
  persist(big
    ? 'Текст сохранён в этом браузере. Файл больше 450 КБ: его видно до обновления страницы, на сайт он не отправляется.'
    : 'Сохранено в этом браузере. На опубликованный сайт правка не попала.');
  renderList();
});
document.getElementById('editor').addEventListener('change', async e => {
  if (!e.target.files) return;
  const item = list(section).find(x => x.slug === current);
  if (!item || !requireSession()) return;
  const fieldName = e.target.name === 'modelFile' ? 'model' : (section === 'artifacts' ? 'poster' : 'image');
  await storeFile(item, fieldName, e.target.files[0]);
  updatePreview(item);
});
document.getElementById('editor').addEventListener('input', () => {
  const item = list(section).find(x => x.slug === current);
  if (!item) return;
  readForm(item);
  const count = document.querySelector('.count');
  if (count) {
    const n = bioCount(item);
    count.textContent = n + ' знаков с пробелами. Предел — 700.';
    count.className = 'count' + (n > 700 ? ' warn' : '');
  }
});

if (session()) showShell();
else showLogin(lockLeft() ? 'Слишком много попыток. Форма снова откроется через ' + Math.ceil(lockLeft() / 60000) + ' мин.' : '');
})();
