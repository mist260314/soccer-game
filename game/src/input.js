// Midnight Derby — keyboard and mouse input.
// Move: WASD / arrows. Pass: J or left click. Shoot: hold K or right mouse
// to charge, release to strike. Through ball: L. Sprint: Shift.
// Switch player / tackle: Space. Pause: P. Mute: M. The mouse aims passes
// and picks the corner for shots.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    x: 0, y: 0, sprint: false,
    aimX: 1, aimY: 0, mouseStage: { x: 900, y: 360 },
    pressed: new Set(),       // one-shot actions drained each frame
    shootHeld: false, shootReleased: false,
    anyKey: false,
  };

  const MOVE = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };

  function refreshMove() {
    let x = 0, y = 0;
    for (const code of keys) {
      const v = MOVE[code];
      if (v) { x += v[0]; y += v[1]; }
    }
    const m = Math.hypot(x, y) || 1;
    input.x = x / m; input.y = y / m;
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    input.anyKey = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyJ') input.pressed.add('pass');
    if (e.code === 'KeyL') input.pressed.add('through');
    if (e.code === 'Space') input.pressed.add('switchTackle');
    if (e.code === 'KeyK') input.shootHeld = true;
    if (e.code === 'KeyP' || e.code === 'Escape') input.pressed.add('pause');
    if (e.code === 'KeyM') input.pressed.add('mute');
    if (e.code === 'Enter') input.pressed.add('start');
    if (e.code === 'KeyR') input.pressed.add('restart');
    if (e.code === 'Digit1') input.pressed.add('diff0');
    if (e.code === 'Digit2') input.pressed.add('diff1');
    if (e.code === 'Digit3') input.pressed.add('diff2');
    refreshMove();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyK' && input.shootHeld) {
      input.shootHeld = false;
      input.shootReleased = true;
    }
    refreshMove();
  });
  window.addEventListener('blur', () => {
    keys.clear(); input.shootHeld = false; refreshMove();
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    // Stage is letterboxed 1280x720 inside the canvas; main.js stores the fit.
    const fit = canvas._fit || { scale: rect.width / 1280, ox: 0, oy: 0 };
    input.mouseStage.x = (e.clientX - rect.left - fit.ox) / fit.scale;
    input.mouseStage.y = (e.clientY - rect.top - fit.oy) / fit.scale;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.anyKey = true;
    if (e.button === 0) input.pressed.add('pass');
    if (e.button === 2) input.shootHeld = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2 && input.shootHeld) {
      input.shootHeld = false;
      input.shootReleased = true;
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Aim is relative to the controlled player; main.js updates the origin.
  input.updateAim = (fromX, fromY) => {
    const dx = input.mouseStage.x - fromX;
    const dy = input.mouseStage.y - fromY;
    const m = Math.hypot(dx, dy);
    if (m > 24) { input.aimX = dx / m; input.aimY = dy / m; }
  };
  input.drain = () => {
    const out = new Set(input.pressed);
    input.pressed.clear();
    return out;
  };
  return input;
}
