const pengaturFoto = (() => {
  const dialog = document.getElementById('pengaturFotoUnit');
  const frame = document.getElementById('bingkaiPengaturFoto');
  const image = document.getElementById('gambarPengaturFoto');
  const horizontal = document.getElementById('posisiFotoHorizontal');
  const vertical = document.getElementById('posisiFotoVertikal');
  const apply = document.getElementById('terapkanPosisiFoto');
  const reset = document.getElementById('resetPosisiFoto');
  const feedback = document.getElementById('statusPengaturFoto');
  let position;
  let onApply;
  let drag;

  function setPosition(x, y) {
    position = {
      x: Math.round(Math.max(0, Math.min(100, x))),
      y: Math.round(Math.max(0, Math.min(100, y)))
    };
    horizontal.value = position.x;
    vertical.value = position.y;
    image.style.objectPosition = `${position.x}% ${position.y}%`;
  }

  function getOverflow() {
    const { width, height } = frame.getBoundingClientRect();
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    return { x: image.naturalWidth * scale - width, y: image.naturalHeight * scale - height };
  }

  image.addEventListener('load', () => {
    const overflow = getOverflow();
    horizontal.disabled = overflow.x < 1;
    vertical.disabled = overflow.y < 1;
    apply.disabled = false;
    reset.disabled = horizontal.disabled && vertical.disabled;
    feedback.textContent = reset.disabled ? 'Foto ini sudah pas dengan bingkai.' : '';
  });

  image.addEventListener('error', () => {
    feedback.textContent = 'Foto gagal dimuat.';
  });

  const updateFromSliders = () => setPosition(Number(horizontal.value), Number(vertical.value));
  horizontal.addEventListener('input', updateFromSliders);
  vertical.addEventListener('input', updateFromSliders);
  reset.addEventListener('click', () => setPosition(50, 50));

  frame.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || apply.disabled || reset.disabled) return;

    const overflow = getOverflow();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, position, overflow };
    frame.setPointerCapture(event.pointerId);
  });

  frame.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;

    const { overflow } = drag;
    const x = overflow.x >= 1 ? drag.position.x - (event.clientX - drag.x) * 100 / overflow.x : position.x;
    const y = overflow.y >= 1 ? drag.position.y - (event.clientY - drag.y) * 100 / overflow.y : position.y;
    setPosition(x, y);
  });

  frame.addEventListener('lostpointercapture', () => { drag = null; });
  dialog.addEventListener('close', () => {
    drag = null;
    if (!dialog.open) image.removeAttribute('src');
  });

  apply.addEventListener('click', () => {
    onApply(position);
    dialog.close();
  });

  return {
    buka(src, initialPosition, applyPosition) {
      if (!src) return;

      onApply = applyPosition;
      feedback.textContent = 'Memuat foto...';
      horizontal.disabled = vertical.disabled = apply.disabled = reset.disabled = true;
      setPosition(initialPosition.x, initialPosition.y);
      if (!dialog.open) dialog.showModal();
      image.src = src;
    }
  };
})();
