/* Ночная версия: переключатель + частицы из логотипа «СМИ» */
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

  function burst(toDark){
    const r = mark.getBoundingClientRect();
    const cv = document.createElement('canvas'); cv.id = 'themeFx';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const pal = toDark ? ['#15130f','#2a251d','#3a3328','#c9493d','#d9a05b','#0b0a07']
                       : ['#f3eee2','#e9e2d0','#fbf8f0','#b3261e','#d9a05b','#cfc6b0'];
    const far = Math.hypot(W, H);
    const P = [];
    const N = Math.round(Math.min(260, 120 + W / 8));
    for (let i = 0; i < N; i++){
      // разлёт веером вправо-вниз, в сторону страницы
      const a = (-0.35 + Math.random() * 2.25);
      const sp = far * (0.35 + Math.random() * 0.9);
      P.push({
        x: r.left + Math.random() * r.width, y: r.top + Math.random() * r.height,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        s: 2 + Math.random() * 6, rot: Math.random() * 6.28, vr: (Math.random() - .5) * 10,
        c: pal[(Math.random() * pal.length) | 0], life: 1.3 + Math.random() * 0.9,
        sq: Math.random() < .45
      });
    }
    let t0 = performance.now(), last = t0;
    function frame(now){
      const dt = Math.min((now - last) / 1000, .05), t = (now - t0) / 1000; last = now;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of P){
        if (t > p.life) continue; alive++;
        const k = Math.pow(0.12, dt);          // сопротивление воздуха
        p.vx *= k; p.vy = p.vy * k + 60 * dt;  // лёгкое оседание
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        const f = t / p.life;
        ctx.globalAlpha = (f < .12 ? f / .12 : 1) * (1 - f) * .95;
        ctx.fillStyle = p.c;
        const s = p.s * (1 + f * 1.6);
        if (p.sq){ ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-s/2, -s/2, s, s); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, s / 2, 0, 6.283); ctx.fill(); }
      }
      if (alive) requestAnimationFrame(frame); else cv.remove();
    }
    requestAnimationFrame(frame);
  }

  btn.addEventListener('click', () => {
    const toDark = !isDark();
    try { localStorage.setItem('smi-theme', toDark ? 'dark' : 'light'); } catch (e) {}
    if (reduce){ root.dataset.theme = toDark ? 'dark' : 'light'; sync(); return; }
    mark.classList.add('pop'); setTimeout(() => mark.classList.remove('pop'), 380);
    burst(toDark);
    root.classList.add('theme-anim');
    requestAnimationFrame(() => { root.dataset.theme = toDark ? 'dark' : 'light'; sync(); });
    clearTimeout(btn._t); btn._t = setTimeout(() => root.classList.remove("theme-anim"), 1500);
  });
})();
