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
      }).catch(() => {});
    } else {
      /* запасной вариант для браузеров без View Transitions: плавная перекраска */
      root.classList.add('theme-anim');
      requestAnimationFrame(() => apply(toDark));
      clearTimeout(btn._t); btn._t = setTimeout(() => root.classList.remove("theme-anim"), 1900);
    }
  });
})();
