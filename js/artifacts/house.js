/* мигающие окна дома: редкое случайное включение/выключение групп Window_NN */
(function(){
  const ON=[1.0,0.78,0.42], OFF=[0,0,0];
  function start(mv){
    if (mv.__flk) return;
    const mats = mv.model.materials.filter(m => /^Window_\d+/.test(m.name));
    if (!mats.length) return;
    mv.__flk = true;
    const lit = new Map();
    const set = (m,v) => { lit.set(m,v); m.setEmissiveFactor(v ? ON : OFF); };
    mats.forEach(m => set(m, Math.random() < 0.12));
    const tick = m => setTimeout(() => {
      if (!document.body.contains(mv)) return;
      const v = !lit.get(m);
      set(m, v);
      if (Math.random() < 0.1) { setTimeout(() => set(m, !v), 110); setTimeout(() => set(m, v), 260); }
      tick(m);
    }, 15000 + Math.random()*55000);
    mats.forEach(m => setTimeout(() => tick(m), Math.random()*12000));
  }
  new MutationObserver(() => {
    document.querySelectorAll('model-viewer[data-house]').forEach(mv => {
      if (mv.__fl) return; mv.__fl = true;
      mv.addEventListener('load', () => start(mv));
      if (mv.loaded) start(mv);
    });
  }).observe(document.body, {childList:true, subtree:true});
})();
