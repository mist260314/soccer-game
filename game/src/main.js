// Midnight Derby — entry point. Boots in attract mode (AI vs AI behind the
// title), any key or click starts your match as Harbour. Fixed-timestep
// simulation, letterboxed 1280x720 stage, synthesized stadium audio.

import { STAGE_W, STAGE_H } from './config.js';
import {
  createMatch, stepMatch, humanPass, humanShoot, humanTackle, switchPlayer,
} from './world.js';
import { drawMatch } from './render.js';
import { createInput } from './input.js';
import { initAudio, playCue, toggleMute } from './audio.js';
import { shotMatch } from './shots.js';
import { makeRng } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

let difficulty = 1;
let match;
let paused = false;
let chargeStart = 0;

if (shotName) {
  // Screenshot pose: a frozen, deterministic scene, gently animated.
  match = shotMatch(shotName, seed);
} else {
  match = createMatch(makeRng((Date.now() % 2147483647) || 7), { attract: true, difficulty });
}

function startMatch() {
  initAudio();
  match = createMatch(makeRng((Date.now() % 2147483647) || 7), { difficulty });
  match.banner = { title: 'KICK OFF', sub: 'Harbour vs Comets — first to the derby bragging rights', t: 0, dur: 2.0, team: 0 };
  match.commentary = 'We are under way in the Midnight Derby!';
  paused = false;
  status.textContent = 'Match started. You are Harbour, in gold, attacking right.';
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / STAGE_W, canvas.height / STAGE_H);
  canvas._fit = {
    scale: scale / dpr,
    ox: (window.innerWidth - STAGE_W * (scale / dpr)) / 2,
    oy: (window.innerHeight - STAGE_H * (scale / dpr)) / 2,
  };
  canvas._view = { scale, ox: (canvas.width - STAGE_W * scale) / 2, oy: (canvas.height - STAGE_H * scale) / 2 };
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;

  const pressed = input.drain();

  if (shotName) {
    // Poses stay alive (crowd, confetti, celebrations) but never advance
    // the match itself, so the screenshot is stable.
    match.time += elapsed;
    for (const pt of match.particles) {
      pt.x += pt.vx * elapsed; pt.y += pt.vy * elapsed; pt.vy += 60 * elapsed;
      pt.rot += pt.vr * elapsed; pt.life -= elapsed;
    }
    match.particles = match.particles.filter((pt) => pt.life > 0);
    if (match.banner && match.banner.t < 0.6) match.banner.t += elapsed;
  } else if (match.attract) {
    for (const code of ['diff0', 'diff1', 'diff2']) {
      if (pressed.has(code)) {
        difficulty = Number(code.slice(-1));
        match.difficulty = difficulty;
        pressed.delete(code);
      }
    }
    if (input.anyKey) {
      input.anyKey = false;
      startMatch();
    } else {
      accumulator += elapsed;
      while (accumulator >= STEP) { stepMatch(match, STEP, null); accumulator -= STEP; }
      match.events.length = 0;
    }
  } else {
    if (pressed.has('pause')) paused = !paused;
    if (pressed.has('mute')) status.textContent = toggleMute() ? 'Sound off.' : 'Sound on.';
    if (pressed.has('restart')) startMatch();
    if (!paused) {
      const me = match.players[0][match.controlled];
      input.updateAim(me.x, me.y);
      const aim = { x: input.aimX, y: input.aimY };
      const haveBall = match.ball.owner === me;
      if (pressed.has('pass')) humanPass(match, aim, false);
      if (pressed.has('through')) humanPass(match, aim, true);
      if (pressed.has('switchTackle')) {
        if (haveBall) { /* already on the ball */ }
        else if (match.ball.owner && match.ball.owner.team === 1
          && Math.hypot(me.x - match.ball.owner.x, me.y - match.ball.owner.y) < 90) humanTackle(match);
        else switchPlayer(match);
      }
      if (input.shootHeld && haveBall) {
        if (!chargeStart) chargeStart = now;
        match.charge = Math.min(1, (now - chargeStart) / 750);
      } else if (input.shootReleased) {
        if (haveBall) humanShoot(match, aim, Math.max(0.25, match.charge));
        match.charge = 0;
        chargeStart = 0;
        input.shootReleased = false;
      } else {
        match.charge = 0;
        chargeStart = 0;
        input.shootReleased = false;
      }
      accumulator += elapsed;
      let guard = 0;
      while (accumulator >= STEP && guard++ < 6) {
        stepMatch(match, STEP, input);
        accumulator -= STEP;
      }
      if (guard >= 6) accumulator = 0;
      for (const cueName of match.events) playCue(cueName);
      match.events.length = 0;
      if (match.mode === 'fulltime' && pressed.has('start')) startMatch();
    }
  }
  input.anyKey = false;

  const view = canvas._view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#071018';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  drawMatch(ctx, match, { paused });
}

requestAnimationFrame(frame);
