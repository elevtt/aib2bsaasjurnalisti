/* Диктофон: кнопки-подсказки управляют анимациями модели */
function dictaphoneControls(mv){
  if (!mv) return;
  let playing = false, open = false, led = null, closeTimer = null;
  const setLed = on => {
    if (!led) return;
    led.setEmissiveFactor(on ? [1, 0.08, 0.05] : [0, 0, 0]);
    led.pbrMetallicRoughness.setBaseColorFactor(on ? [1, 0.12, 0.08, 1] : [0.16, 0.02, 0.02, 1]);
  };
  const sync = () => mv.querySelectorAll('.hs.act').forEach(b => b.classList.toggle('on',
      (b.dataset.action === 'play' && playing) || (b.dataset.action === 'eject' && open)));
  mv.addEventListener('load', () => {
    led = mv.model && mv.model.materials.find(m => m.name === 'DG_LED');
    setLed(false);
  });
  function play(){
    if (playing) return;
    mv.autoRotate = false;
    if (open){
      mv.detachAnimation('DoorOpen', { fade: false });
      mv.appendAnimation('DoorClose', { repetitions: 1, fade: false });
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => mv.detachAnimation('DoorClose', { fade: false }), 700);
      open = false;
    }
    mv.appendAnimation('Spin', { repetitions: Infinity, fade: 0.25 });
    playing = true; setLed(true); sync();
  }
  function eject(){
    mv.autoRotate = false;
    if (playing){ mv.detachAnimation('Spin', { fade: 0.35 }); playing = false; setLed(false); }
    if (!open){
      clearTimeout(closeTimer);
      mv.detachAnimation('DoorClose', { fade: false });
      mv.appendAnimation('DoorOpen', { repetitions: 1, fade: false });
      open = true;
    }
    sync();
  }
  mv.addEventListener('click', e => {
    const b = e.target.closest('.hs.act'); if (!b) return;
    e.stopPropagation();
    (b.dataset.action === 'play' ? play : eject)();
  });
}
