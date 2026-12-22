// Keyboard and mouse input: driving keys (arrows or WASD, Space to drift, Shift or E to use
// an item), plus Enter and clicks for confirming on the title and results screens. The race
// loop reads a controls object every step; presses that must fire once are consumed on read.

export function createInput(canvas) {
  const keys = new Set();
  let useQueued = false;
  let confirmQueued = false;
  let clickQueued = false;

  const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  window.addEventListener('keydown', (event) => {
    if (BLOCK_DEFAULT.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'NumpadEnter') confirmQueued = true;
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'KeyE') useQueued = true;
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (event) => {
    event.preventDefault();
    confirmQueued = true;
    clickQueued = true;
  });
  // Make the canvas focusable so keyboard events land even after a click.
  canvas.tabIndex = 0;

  function controls() {
    const up = keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0;
    const down = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0;
    const left = keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0;
    const right = keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0;
    const useItem = useQueued;
    useQueued = false;
    return {
      throttle: up - down,
      steer: right - left,
      drift: keys.has('Space'),
      useItem,
    };
  }

  function consumeConfirm() {
    if (confirmQueued) {
      confirmQueued = false;
      clickQueued = false;
      return true;
    }
    return false;
  }

  function consumeClick() {
    if (clickQueued) {
      clickQueued = false;
      confirmQueued = false;
      return true;
    }
    return false;
  }

  return { controls, consumeConfirm, consumeClick };
}
