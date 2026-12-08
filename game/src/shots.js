// Midnight Derby — deterministic screenshot poses (?shot=start|play|goal|end).
// Each pose arranges a real match state and lets the simulation run a few
// simulated seconds, so screenshots are genuine renders of the game's own
// code: kickoff under the title, a Harbour attack, a goal celebration with
// confetti, and the full-time stats board. Every scene differs in score,
// clock, field position and mood at a glance.

import { PITCH, CENTER_X, CENTER_Y, MATCH_SECONDS } from './config.js';
import { createMatch, stepMatch } from './world.js';
import { makeRng } from './rng.js';

function runSeconds(m, seconds) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) stepMatch(m, dt, null);
  m.events.length = 0;
}

function place(p, fx, fy) {
  p.x = PITCH.x + fx * PITCH.w;
  p.y = PITCH.y + fy * PITCH.h;
  p.vx = 0; p.vy = 0;
}

export function shotMatch(name, seed = 1) {
  const rng = makeRng(seed * 7919 + 13);
  if (name === 'start') {
    // Attract mode a few seconds in: both teams already moving, title over.
    const m = createMatch(rng, { attract: true, difficulty: 1 });
    runSeconds(m, 4.5);
    m.commentary = 'The teams are out — Harbour in gold, Comets in red.';
    return m;
  }
  if (name === 'play') {
    // Harbour breaking forward late in the first half, 1-1, No.9 on the ball
    // at the edge of the box with support either side and Comets scrambling.
    const m = createMatch(rng, { difficulty: 1 });
    m.mode = 'play'; m.freeze = 0;
    m.score = [1, 1];
    m.clock = MATCH_SECONDS * (37 / 90);
    const spots = [
      // Harbour (gold) pushing right
      [[0.06, 0.50], [0.34, 0.24], [0.32, 0.76], [0.58, 0.20], [0.62, 0.82], [0.76, 0.44], [0.70, 0.66]],
      // Comets (red) defending their box
      [[0.945, 0.50], [0.84, 0.34], [0.85, 0.68], [0.72, 0.30], [0.66, 0.52], [0.52, 0.40], [0.48, 0.62]],
    ];
    spots.forEach((team, t) => team.forEach(([fx, fy], i) => place(m.players[t][i], fx, fy)));
    const carrier = m.players[0][5];
    carrier.dir = 0.12;
    m.ball.owner = carrier;
    m.ball.x = carrier.x + 26; m.ball.y = carrier.y + 4;
    m.ball.lastTouch = 0;
    m.controlled = 5;
    m.stats[0].shots = 6; m.stats[1].shots = 5;
    m.commentary = 'Harbour break at pace — No.9 drives at the Comets box!';
    runSeconds(m, 0.55);
    m.commentary = 'Harbour break at pace — No.9 drives at the Comets box!';
    m.banner = null;
    return m;
  }
  if (name === 'goal') {
    // The moment after Harbour score: ball in the net, gold shirts jumping,
    // confetti falling, GOAL banner up, 2-1 on the scorebug.
    const m = createMatch(rng, { difficulty: 1 });
    m.mode = 'play'; m.freeze = 0;
    m.score = [1, 1];
    m.clock = MATCH_SECONDS * (41 / 90);
    m.half = 1;
    const spots = [
      [[0.10, 0.50], [0.40, 0.26], [0.38, 0.74], [0.66, 0.22], [0.68, 0.80], [0.86, 0.42], [0.80, 0.62]],
      [[0.93, 0.56], [0.86, 0.30], [0.84, 0.70], [0.70, 0.38], [0.62, 0.58], [0.50, 0.44], [0.46, 0.66]],
    ];
    spots.forEach((team, t) => team.forEach(([fx, fy], i) => place(m.players[t][i], fx, fy)));
    const scorer = m.players[0][5];
    scorer.dir = -0.5;
    m.ball.owner = null;
    m.ball.x = PITCH.x + PITCH.w + 3;
    m.ball.y = CENTER_Y - 46;
    m.ball.vx = 420; m.ball.vy = -60;
    m.ball.lastTouch = 0;
    m.controlled = 5;
    runSeconds(m, 0.85); // goal fires on the first step, confetti bursts
    m.commentary = 'GOAL! Harbour lead 2-1 — the harbour end erupts!';
    return m;
  }
  // end: full time, Harbour win 3-2, stats board over celebrating players.
  const m = createMatch(rng, { difficulty: 1 });
  m.mode = 'play'; m.freeze = 0;
  m.score = [3, 2];
  m.clock = MATCH_SECONDS - 0.01;
  m.half = 2;
  m.stats[0] = { shots: 11, onTarget: 7, passes: 84, tackles: 9, possession: 68 };
  m.stats[1] = { shots: 9, onTarget: 5, passes: 71, tackles: 11, possession: 52 };
  runSeconds(m, 0.2);
  m.commentary = 'Full time — Harbour lift the harbour trophy!';
  return m;
}

export const SHOT_NAMES = ['start', 'play', 'goal', 'end'];
export { CENTER_X, CENTER_Y };
