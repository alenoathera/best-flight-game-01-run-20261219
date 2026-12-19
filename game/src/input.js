/**
 * Keyboard and mouse input controller for Sunward Courier.
 */
export function createInputController(canvas, callbacks) {
  const keys = new Set();
  let wheelDelta = 0;

  function onKeyDown(e) {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
      ].includes(code)
    ) {
      e.preventDefault();
    }

    if (!keys.has(code)) {
      keys.add(code);
      if (code === 'KeyC') callbacks.onToggleCamera?.();
      if (code === 'KeyP') callbacks.onTogglePause?.();
      if (code === 'KeyM') callbacks.onToggleMute?.();
      if (code === 'KeyX') callbacks.onDropParcel?.();
      if (code === 'Enter') callbacks.onConfirmAction?.();
      if (code === 'KeyR') callbacks.onRestartIfEnded?.();
    }
    callbacks.onFirstInteraction?.();
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onWheel(e) {
    e.preventDefault();
    wheelDelta += e.deltaY < 0 ? 0.06 : -0.06;
    callbacks.onFirstInteraction?.();
  }

  function onPointerDown() {
    callbacks.onFirstInteraction?.();
    callbacks.onPointerAction?.();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onPointerDown);

  function sampleFlightInput() {
    let pitch = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) pitch += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) pitch -= 1;

    let yaw = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) yaw -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) yaw += 1;

    let rudder = 0;
    if (keys.has('KeyQ')) rudder -= 1;
    if (keys.has('KeyE')) rudder += 1;

    let throttleDelta = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyR')) throttleDelta += 0.55;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyF')) throttleDelta -= 0.55;

    const brake = keys.has('Space') || keys.has('KeyB');
    const throttleWheel = wheelDelta;
    wheelDelta = 0;

    return { pitch, yaw, rudder, throttleDelta, throttleWheel, brake };
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('pointerdown', onPointerDown);
  }

  return { sampleFlightInput, dispose };
}
