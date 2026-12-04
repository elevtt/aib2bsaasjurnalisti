/* Ночная версия: переключатель; новый цвет «поглощает» сайт волной из логотипа «СМИ» */
(function(){
  const root = document.documentElement;
  const btn = document.getElementById('themeToggle');
  const mark = document.querySelector('.brand-mark');
  if (!btn) return;
  const isDark = () => root.dataset.theme === 'dark';
  const sync = () => {
    btn.setAttribute('aria-pressed', isDark());
    btn.title = btn.ariaLabel = isDark() ? 'Дневная версия' : 'Ночная версия';
  };
  sync();
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DUR = 1900;
  const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;   // = cubic-bezier(.65,0,.35,1)

  /* частицы на кромке волны: «крошатся» по краю закрашенной области */
  function edgeParticles(cx, cy, R, toDark){
    const cv = document.createElement('canvas'); cv.id = 'themeFx';
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const pal = toDark ? ['#c9493d','#d9a05b','#3a3328','#5a4f3e','#e3dccb']
                       : ['#b3261e','#d9a05b','#cfc6b0','#fbf8f0','#8a7f6a'];
    const P = []; const t0 = performance.now(); let last = t0;
    function spawn(r, n){
      for (let i = 0; i < n; i++){
        const a = Math.random() * 6.2832, d = r - Math.random() * 26;
        if (d < 0) continue;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
        const sp = 20 + Math.random() * 70;
        P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: 1.5 + Math.random() * 4.5,
                 c: pal[(Math.random() * pal.length) | 0], b: performance.now(), life: .5 + Math.random() * .7,
                 sq: Math.random() < .4, rot: Math.random() * 6.28 });
      }
    }
    function frame(now){
      const t = Math.min((now - t0) / DUR, 1), dt = Math.min((now - last) / 1000, .05); last = now;
      const r = ease(t) * R;
      if (t < 1) spawn(r, Math.round(10 + 40 * Math.sin(Math.PI * t)));
      ctx.clearRect(0, 0, W, H);
      for (let i = P.length - 1; i >= 0; i--){
        const p = P[i], f = (now - p.b) / 1000 / p.life;
        if (f >= 1){ P.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96;
        ctx.globalAlpha = (1 - f) * .9; ctx.fillStyle = p.c;
        const s = p.s * (1 - f * .5);
        if (p.sq){ ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-s/2, -s/2, s, s); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, s / 2, 0, 6.2832); ctx.fill(); }
      }
      if (t < 1 || P.length) requestAnimationFrame(frame); else cv.remove();
    }
    requestAnimationFrame(frame);
  }

  function apply(toDark){ root.dataset.theme = toDark ? 'dark' : 'light'; sync(); }

  btn.addEventListener('click', () => {
    const toDark = !isDark();
    try { localStorage.setItem('smi-theme', toDark ? 'dark' : 'light'); } catch (e) {}
    if (reduce){ apply(toDark); return; }
    mark.classList.add('pop'); setTimeout(() => mark.classList.remove('pop'), 380);
    const m = mark.getBoundingClientRect();
    const cx = m.left + m.width / 2, cy = m.top + m.height / 2;
    const R = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 30;

    if (document.startViewTransition){
      const vt = document.startViewTransition(() => apply(toDark));
      vt.ready.then(() => {
        root.animate({ clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${R}px at ${cx}px ${cy}px)`] },
                     { duration: DUR, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
        edgeParticles(cx, cy, R, toDark);
      }).catch(() => {});
    } else {
      /* запасной вариант для браузеров без View Transitions: плавная перекраска */
      root.classList.add('theme-anim');
      requestAnimationFrame(() => apply(toDark));
      edgeParticles(cx, cy, R, toDark);
      clearTimeout(btn._t); btn._t = setTimeout(() => root.classList.remove("theme-anim"), 1900);
    }
  });
})();
