/* ТВ ДИНУР: кинескоп -> помехи -> плазма (анимация «Swap» в модели + текстуры помех) */
(function(){
  const LEVELS = 8;
  function noiseFrames(logoUrl, w, h){
    return new Promise(res => {
      const img = new Image(); img.onload = () => {
        const out = [];
        for (let L = 1; L <= LEVELS; L++) for (let v = 0; v < 2; v++){
          const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
          const k = L / LEVELS;
          // горизонтальные сдвиги полос (срыв кадровой развёртки)
          const band = 6;
          for (let y = 0; y < h; y += band){
            const sh = (Math.random() < k*0.55) ? (Math.random()-0.5) * w * 0.25 * k : 0;
            g.drawImage(img, 0, y*img.height/h, img.width, band*img.height/h, sh, y, w, band);
          }
          const d = g.getImageData(0,0,w,h), p = d.data;
          for (let i = 0; i < p.length; i += 4){
            const n = (Math.random()*255 - 128) * k * 1.4 + (Math.random()<k*0.04 ? 255 : 0);
            p[i] += n; p[i+1] += n; p[i+2] += n;
          }
          g.putImageData(d,0,0);
          g.fillStyle = 'rgba(0,0,0,' + (0.12 + 0.2*k) + ')';
          for (let y = (v*2)%4; y < h; y += 4) g.fillRect(0,y,w,1);
          if (k > 0.5){ g.fillStyle = 'rgba(255,255,255,' + (k*0.25) + ')'; g.fillRect(0, Math.random()*h, w, h*0.06); }
          out.push(c.toDataURL('image/jpeg', 0.8));
        }
        res(out);
      };
      img.src = logoUrl;
    });
  }
  async function start(mv){
    if (mv.__tvOn) return; mv.__tvOn = true;
    const crt = mv.model.materials.find(m => m.name === 'Screen_CRT');
    if (!crt) return;
    mv.animationName = 'Swap'; mv.play(); mv.pause();
    const A = 0.5, B = 1.5, setState = s => { mv.currentTime = s ? B : A; };
    setState(false);
    const urls = await noiseFrames('img/tvlogo_crt.png', 320, 240);
    const tex = await Promise.all(urls.map(u => mv.createTexture(u)));
    const clean = crt.emissiveTexture.texture;
    const show = i => crt.emissiveTexture.setTexture(i < 0 ? clean : tex[i]);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const alive = () => document.body.contains(mv);
    while (alive()){
      setState(false); show(-1);
      await wait(6500);
      // помехи нарастают
      const t0 = performance.now(), dur = 6500;
      while (alive()){
        const k = (performance.now() - t0) / dur; if (k >= 1) break;
        const lvl = Math.min(LEVELS-1, Math.floor(k * k * LEVELS * 1.1));
        show(lvl*2 + (Math.random() < 0.5 ? 1 : 0));
        await wait(55 + Math.random()*60);
      }
      // пик помех -> резкая смена на плазму
      for (let i = 0; i < 4 && alive(); i++){ show(LEVELS*2-1-(i%2)); await wait(50); }
      setState(true);
      await wait(10000);
      // обратно к кинескопу через короткий всплеск помех
      for (let i = 0; i < 3 && alive(); i++){ await wait(80); }
      setState(false); show(LEVELS*2-1); await wait(120); show(-1);
    }
  }
  new MutationObserver(() => {
    document.querySelectorAll('model-viewer[data-tv]').forEach(mv => {
      if (mv.__tvl) return; mv.__tvl = true;
      mv.addEventListener('load', () => start(mv));
      if (mv.loaded) start(mv);
    });
  }).observe(document.body, {childList:true, subtree:true});
})();
