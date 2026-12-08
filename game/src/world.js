// Midnight Derby — the match simulation. Pure logic, no DOM: the browser
// drives it from main.js and the headless tests drive it from Node, so a
// full match (kickoff, goals, restarts, full time) can be verified offline.
//
// Coordinates are stage pixels (1280x720). Harbour (team 0, you) defend the
// left goal and attack right in the first half; sides swap at half time.

import {
  PITCH, GOAL_MOUTH, GOAL_DEPTH, CENTER_X, CENTER_Y, MATCH_SECONDS,
  TEAMS, FORMATION, DIFFICULTIES, PLAYER_RADIUS, BALL_RADIUS,
  BASE_PACE, SPRINT_MULT, DRIBBLE_MULT,
} from './config.js';
import { rngRange, rngPick } from './rng.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const len = (x, y) => Math.hypot(x, y) || 1;

export function goalCenter(teamIdx, half) {
  // The goal a team defends this half.
  const defendsLeft = (teamIdx === 0) === (half === 1);
  return { x: defendsLeft ? PITCH.x : PITCH.x + PITCH.w, y: CENTER_Y, left: defendsLeft };
}
export function attackGoal(teamIdx, half) {
  return goalCenter(1 - teamIdx, half);
}

function homeSpot(teamIdx, half, spot) {
  const defendsLeft = (teamIdx === 0) === (half === 1);
  const fx = defendsLeft ? spot.fx : 1 - spot.fx;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + spot.fy * PITCH.h };
}

function makePlayer(teamIdx, i, half) {
  const spot = FORMATION[i];
  const home = homeSpot(teamIdx, half, spot);
  return {
    team: teamIdx, idx: i, role: spot.role, num: spot.num, pace: spot.pace,
    x: home.x, y: home.y, vx: 0, vy: 0, home,
    dir: teamIdx === 0 ? 0 : Math.PI, runPhase: i * 0.9 + teamIdx * 0.45,
    stamina: 1, think: i * 0.05 + teamIdx * 0.02, decide: 0, tackleCd: 0,
    stumble: 0, kickCd: 0, target: { ...home }, celebrate: 0,
  };
}

export function createMatch(rng, opts = {}) {
  const m = {
    rng,
    mode: opts.attract ? 'attract' : 'kickoff', // attract|kickoff|play|goal|halftime|fulltime
    attract: !!opts.attract,
    difficulty: opts.difficulty ?? 1,
    half: 1,
    clock: 0,                 // seconds played in the whole match
    score: [0, 0],
    stats: [
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
    ],
    players: [0, 1].map((t) => FORMATION.map((_, i) => makePlayer(t, i, 1))),
    ball: { x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0, owner: null, spin: 0, lastTouch: 0, flight: 0 },
    controlled: 5,            // index into players[0] the human steers
    freeze: 1.6,              // countdown before play (re)starts
    banner: null,             // {title, sub, t, dur, team}
    commentary: 'Welcome to the Midnight Derby under the harbour lights.',
    events: [],               // audio/UI cues drained by main.js each frame
    particles: [],
    scorer: null,
    kickoffTeam: 0,
    charge: 0,                // human shot charge 0..1 (set by main.js)
    restartKind: null,
    time: 0,
  };
  resetKickoff(m, 0, true);
  return m;
}

export function allPlayers(m) {
  return [...m.players[0], ...m.players[1]];
}

function say(m, text) { m.commentary = text; }
function cue(m, name) { m.events.push(name); }

function showBanner(m, title, sub, dur = 2.2, team = -1) {
  m.banner = { title, sub, t: 0, dur, team };
}

export function resetKickoff(m, teamIdx, opening = false) {
  for (const t of [0, 1]) {
    m.players[t].forEach((p, i) => {
      p.home = homeSpot(t, m.half, FORMATION[i]);
      p.x = p.home.x; p.y = p.home.y; p.vx = 0; p.vy = 0;
      p.stumble = 0; p.celebrate = 0; p.target = { ...p.home };
    });
  }
  // The kicking-off team's centre forward stands over the ball.
  const taker = m.players[teamIdx][5];
  taker.x = CENTER_X + (goalCenter(teamIdx, m.half).left ? -26 : 26);
  taker.y = CENTER_Y;
  m.ball.x = CENTER_X; m.ball.y = CENTER_Y;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.owner = taker; m.ball.lastTouch = teamIdx;
  m.kickoffTeam = teamIdx;
  m.controlled = teamIdx === 0 ? 5 : nearestHuman(m);
  m.freeze = opening ? 1.4 : 1.8;
  m.mode = m.attract ? 'attract' : 'kickoff';
  m.restartKind = 'kickoff';
}

function nearestHuman(m) {
  let best = 5, bd = Infinity;
  m.players[0].forEach((p, i) => {
    if (p.role === 'GK') return;
    const d = dist(p, m.ball);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

export function switchPlayer(m) {
  // Hand control to the Harbour player nearest the ball (never the keeper).
  const cur = m.controlled;
  let best = cur, bd = Infinity;
  m.players[0].forEach((p, i) => {
    if (p.role === 'GK' || i === cur) return;
    const d = dist(p, m.ball);
    if (d < bd) { bd = d; best = i; }
  });
  m.controlled = best;
  cue(m, 'switch');
}

// ---- kicking ---------------------------------------------------------------

function kickBall(m, player, tx, ty, power, lift = 0) {
  const dx = tx - m.ball.x, dy = ty - m.ball.y, d = len(dx, dy);
  m.ball.vx = (dx / d) * power;
  m.ball.vy = (dy / d) * power;
  m.ball.owner = null;
  m.ball.lastTouch = player.team;
  m.ball.flight = lift;
  player.kickCd = 0.35;
  cue(m, power > 520 ? 'shot' : 'kick');
}

export function humanPass(m, aim, through = false) {
  const me = m.players[0][m.controlled];
  if (m.ball.owner !== me || m.mode !== 'play') return false;
  const dir = goalCenter(0, m.half).left ? 1 : -1;
  let ax = aim.x, ay = aim.y;
  if (Math.hypot(ax, ay) < 0.2) { ax = dir; ay = 0; }
  let best = null, bestScore = -Infinity;
  for (const mate of m.players[0]) {
    if (mate === me || mate.role === 'GK') continue;
    const dx = mate.x - me.x, dy = mate.y - me.y, d = len(dx, dy);
    const align = (dx / d) * ax + (dy / d) * ay;
    const score = align * 2 - d / 900 + (through ? (dx * dir) / 500 : 0);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  if (!best) return false;
  const lead = through ? 0.55 : 0.18;
  const tx = best.x + best.vx * lead + (through ? dir * 90 : 0);
  const ty = best.y + best.vy * lead;
  const d = Math.hypot(tx - me.x, ty - me.y);
  kickBall(m, me, tx, ty, clamp(300 + d * 1.15, 340, 760));
  m.stats[0].passes++;
  say(m, through ? `Threaded through for the No.${best.num}!` : `Harbour keep it moving — No.${best.num} on it.`);
  return true;
}

export function humanShoot(m, aim, power01) {
  const me = m.players[0][m.controlled];
  if (m.ball.owner !== me || m.mode !== 'play') return false;
  const goal = attackGoal(0, m.half);
  // Aim nudges the corner; mouse aim (aim.y) picks top or bottom of the goal.
  const corner = clamp(aim.y, -1, 1) * (GOAL_MOUTH / 2 - 14);
  const tx = goal.x + (goal.left ? -GOAL_DEPTH : GOAL_DEPTH);
  // Power trades against placement: a full-blooded strike can fly wide.
  const spread = rngRange(m.rng, -1, 1) * (12 + power01 * 52);
  const ty = CENTER_Y + (Math.abs(aim.y) > 0.15 ? corner : (me.y < CENTER_Y ? 52 : -52)) + spread;
  kickBall(m, me, tx, ty, 560 + power01 * 520, power01);
  m.stats[0].shots++;
  say(m, power01 > 0.75 ? 'He absolutely leathers it!' : 'Shot from the Harbour forward!');
  return true;
}

export function humanTackle(m) {
  const me = m.players[0][m.controlled];
  if (m.mode !== 'play' || me.tackleCd > 0 || m.ball.owner === me) return false;
  me.tackleCd = 0.9;
  const owner = m.ball.owner;
  me.vx += Math.cos(me.dir) * 260;
  me.vy += Math.sin(me.dir) * 260;
  cue(m, 'tackle');
  if (owner && owner.team === 1 && dist(me, owner) < 52) {
    m.ball.owner = me; m.ball.lastTouch = 0;
    owner.stumble = 0.7;
    m.stats[0].tackles++;
    say(m, 'Crunching tackle! Harbour win it back.');
    cue(m, 'cheer');
    return true;
  }
  if (!owner && dist(me, m.ball) < 44) { m.ball.owner = me; m.ball.lastTouch = 0; return true; }
  me.stumble = 0.45;
  return false;
}

// ---- AI --------------------------------------------------------------------

function aiKickDecision(m, p) {
  const diff = DIFFICULTIES[m.difficulty];
  const goal = attackGoal(p.team, m.half);
  const dGoal = Math.hypot(goal.x - p.x, CENTER_Y - p.y);
  const pressure = Math.min(...m.players[1 - p.team].map((o) => dist(o, p)));
  const quality = p.team === 1 ? diff.aiShot : 0.8;
  if (p.role === 'GK') {
    // Punt it long toward a forward, or roll it to a defender when calm.
    const mates = m.players[p.team].filter((q) => q.role === 'FW' || q.role === 'MF');
    const target = rngPick(m.rng, mates);
    kickBall(m, p, target.x + rngRange(m.rng, -40, 40), target.y, 640);
    say(m, `${TEAMS[p.team].name} keeper launches it long.`);
    return;
  }
  if (dGoal < 290 && m.rng() < 0.7) {
    const err = (1 - quality) * rngRange(m.rng, -150, 150) + rngRange(m.rng, -16, 16);
    const corner = (p.y < CENTER_Y ? 1 : -1) * rngRange(m.rng, 24, GOAL_MOUTH / 2 - 10);
    kickBall(m, p, goal.x, CENTER_Y + corner + err, rngRange(m.rng, 560, 800), 0.5);
    m.stats[p.team].shots++;
    say(m, `${TEAMS[p.team].name} No.${p.num} lets fly!`);
    return;
  }
  if (pressure < 74 || m.rng() < 0.4) {
    // Pass to the most open team-mate who is not behind the ball too far.
    let best = null, bestScore = -Infinity;
    for (const mate of m.players[p.team]) {
      if (mate === p || mate.role === 'GK') continue;
      const openness = Math.min(...m.players[1 - p.team].map((o) => dist(o, mate)));
      const forward = (mate.x - p.x) * (goal.left ? -1 : 1);
      const score = openness + forward * 0.55 - dist(p, mate) * 0.25 + m.rng() * 60;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (best) {
      const d = dist(p, best);
      kickBall(m, p, best.x + best.vx * 0.22, best.y + best.vy * 0.22, clamp(300 + d * 1.1, 340, 720));
      m.stats[p.team].passes++;
      return;
    }
  }
  p.decide = rngRange(m.rng, 0.4, 0.85); // keep dribbling a little longer
}

function aiTarget(m, p) {
  const ball = m.ball;
  const owner = ball.owner;
  const myBall = owner && owner.team === p.team;
  const theirBall = owner && owner.team !== p.team;
  const goal = attackGoal(p.team, m.half);
  const ownGoal = goalCenter(p.team, m.half);
  const shiftX = (ball.x - CENTER_X) * 0.34;
  const shiftY = (ball.y - CENTER_Y) * 0.22;

  if (p.role === 'GK') {
    if (owner === p) return { x: p.x, y: p.y };
    const loose = !owner && dist(p, ball) < 150 && Math.abs(ball.x - ownGoal.x) < 190;
    if (loose) return { x: ball.x, y: ball.y };
    if (!owner && Math.abs(ball.vx) > 260 && Math.sign(ball.vx) === (ownGoal.left ? -1 : 1)
        && Math.abs(ball.x - ownGoal.x) < 460) {
      // A shot is coming: dive toward where it will cross the line.
      const tHit = Math.abs(ownGoal.x - ball.x) / Math.abs(ball.vx);
      return {
        x: ownGoal.x + (ownGoal.left ? 30 : -30),
        y: clamp(ball.y + ball.vy * tHit, CENTER_Y - GOAL_MOUTH / 2, CENTER_Y + GOAL_MOUTH / 2),
      };
    }
    const out = clamp(Math.abs(ball.x - ownGoal.x) / PITCH.w, 0, 1) * 46;
    return {
      x: ownGoal.x + (ownGoal.left ? 34 + out : -34 - out),
      y: CENTER_Y + clamp((ball.y - CENTER_Y) * 0.55, -GOAL_MOUTH / 2 + 8, GOAL_MOUTH / 2 - 8),
    };
  }
  if (owner === p) {
    // Dribble at goal, veering away from the nearest defender.
    let tx = goal.x, ty = CENTER_Y + clamp((p.y - CENTER_Y) * 0.4, -70, 70);
    const near = m.players[1 - p.team].reduce((a, o) => (dist(o, p) < dist(a, p) ? o : a));
    if (dist(near, p) < 110) {
      ty += (p.y < near.y ? -1 : 1) * 90;
      tx += (goal.left ? 30 : -30);
    }
    return { x: tx, y: ty };
  }
  if (!owner) {
    // Loose ball: the two closest outfielders from each side chase it.
    const mates = m.players[p.team].filter((q) => q.role !== 'GK')
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    if (mates.indexOf(p) < 2) return { x: ball.x + ball.vx * 0.12, y: ball.y + ball.vy * 0.12 };
  }
  if (theirBall) {
    const diff = DIFFICULTIES[m.difficulty];
    const pressers = m.players[p.team].filter((q) => q.role !== 'GK')
      .sort((a, b) => dist(a, owner) - dist(b, owner));
    const pressCount = p.team === 1 ? diff.aiPress : 2;
    if (pressers.indexOf(p) < pressCount) return { x: owner.x, y: owner.y };
    // Everyone else drops goal-side of their home spot.
    return {
      x: p.home.x + shiftX * 0.7 + (ownGoal.x - p.home.x) * 0.12,
      y: p.home.y + shiftY,
    };
  }
  if (myBall) {
    // Support: push up and spread wide so the carrier has options.
    const push = (goal.left ? -1 : 1) * (p.role === 'FW' ? 120 : p.role === 'MF' ? 70 : 26);
    return {
      x: clamp(p.home.x + shiftX + push, PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: clamp(p.home.y + shiftY + (p.home.y < CENTER_Y ? -36 : 36), PITCH.y + 26, PITCH.y + PITCH.h - 26),
    };
  }
  return { x: p.home.x + shiftX, y: p.home.y + shiftY };
}

function movePlayer(m, p, tx, ty, speedScale, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  const diff = DIFFICULTIES[m.difficulty];
  let pace = BASE_PACE * p.pace * speedScale;
  if (p.team === 1 && !m.attract) pace *= diff.aiPace;
  if (m.ball.owner === p) pace *= DRIBBLE_MULT;
  if (p.stumble > 0) pace *= 0.35;
  const want = d > 6 ? pace * clamp(d / 60, 0.25, 1) : 0;
  const accel = 7.5;
  p.vx += ((d > 1 ? (dx / d) * want : 0) - p.vx) * Math.min(1, accel * dt);
  p.vy += ((d > 1 ? (dy / d) * want : 0) - p.vy) * Math.min(1, accel * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x - GOAL_DEPTH - 6, PITCH.x + PITCH.w + GOAL_DEPTH + 6);
  p.y = clamp(p.y, PITCH.y - 14, PITCH.y + PITCH.h + 14);
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 24) p.dir = Math.atan2(p.vy, p.vx);
  p.runPhase += dt * (4 + speed / 26);
  return speed;
}

function separatePlayers(m) {
  const ps = allPlayers(m);
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 1.55;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }
}

// ---- ball ------------------------------------------------------------------

function giveBall(m, p) {
  m.ball.owner = p;
  m.ball.lastTouch = p.team;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.flight = 0;
  if (p.team === 0 && !m.attract && p.role !== 'GK') m.controlled = p.idx;
  if (p.role === 'GK') p.decide = 0.9;
  else p.decide = Math.max(p.decide, 0.55);
}

function restart(m, kind, teamIdx, x, y) {
  // Throw-in / corner / goal kick: hand the ball to the entitled team's
  // nearest outfielder (or keeper) and freeze briefly so it reads clearly.
  const pool = kind === 'goalkick'
    ? [m.players[teamIdx][0]]
    : m.players[teamIdx].filter((p) => p.role !== 'GK');
  const taker = pool.reduce((a, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(a.x - x, a.y - y) ? p : a));
  taker.x = clamp(x, PITCH.x + 16, PITCH.x + PITCH.w - 16);
  taker.y = clamp(y, PITCH.y + 16, PITCH.y + PITCH.h - 16);
  taker.vx = 0; taker.vy = 0;
  m.ball.x = taker.x; m.ball.y = taker.y;
  giveBall(m, taker);
  m.freeze = 0.85;
  m.restartKind = kind;
  const label = kind === 'throw' ? 'Throw-in' : kind === 'corner' ? 'Corner kick' : 'Goal kick';
  say(m, `${label} to ${TEAMS[teamIdx].name}.`);
  cue(m, 'whistle-short');
}

function onGoal(m, scoringTeam) {
  m.score[scoringTeam]++;
  m.lastScorerTeam = scoringTeam;
  m.mode = 'goal';
  m.freeze = 3.4;
  m.scorer = m.ball.lastTouch === scoringTeam
    ? allPlayers(m).find((p) => p.team === scoringTeam && dist(p, m.ball) < 420) || m.players[scoringTeam][5]
    : m.players[scoringTeam][5];
  m.stats[scoringTeam].onTarget++;
  for (const p of m.players[scoringTeam]) p.celebrate = 3.2;
  const minute = Math.max(1, Math.round((m.clock / MATCH_SECONDS) * 90));
  showBanner(m, 'GOAL!', `${TEAMS[scoringTeam].name}  ${m.score[0]} — ${m.score[1]}  ·  ${minute}'`, 3.2, scoringTeam);
  say(m, `GOAL! ${TEAMS[scoringTeam].name} score — it's ${m.score[0]}-${m.score[1]}!`);
  cue(m, 'goal');
  // Confetti burst over the scoring end.
  const gx = m.ball.x, gy = m.ball.y;
  const colors = ['#ffcf3f', '#e63b4e', '#4fc3f7', '#ffffff', '#8be04e'];
  for (let i = 0; i < 130; i++) {
    m.particles.push({
      x: gx + rngRange(m.rng, -160, 160), y: gy - rngRange(m.rng, 40, 190),
      vx: rngRange(m.rng, -70, 70), vy: rngRange(m.rng, 30, 150),
      rot: rngRange(m.rng, 0, 6.28), vr: rngRange(m.rng, -6, 6),
      color: colors[i % colors.length], life: rngRange(m.rng, 1.8, 3.4), size: rngRange(m.rng, 4, 8),
    });
  }
}

function stepBall(m, dt) {
  const ball = m.ball;
  if (m.mode === 'goal') { // nestling in the net; never re-trigger the goal
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    ball.vx *= Math.pow(0.02, dt); ball.vy *= Math.pow(0.02, dt);
    return;
  }
  if (ball.owner) {
    const o = ball.owner;
    const ahead = PLAYER_RADIUS + BALL_RADIUS + 3;
    ball.x = o.x + Math.cos(o.dir) * ahead;
    ball.y = o.y + Math.sin(o.dir) * ahead;
    ball.spin += Math.hypot(o.vx, o.vy) * dt / BALL_RADIUS;
    m.stats[o.team].possession += dt;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const friction = Math.pow(0.32, dt); // rolling resistance
  ball.vx *= friction; ball.vy *= friction;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt / BALL_RADIUS;
  ball.flight = Math.max(0, ball.flight - dt * 1.4);

  const inMouth = Math.abs(ball.y - CENTER_Y) < GOAL_MOUTH / 2 - 2;
  // Goals: crossing a goal line inside the mouth.
  if (inMouth && ball.x < PITCH.x - 6) return onGoal(m, goalCenter(0, m.half).left ? 1 : 0);
  if (inMouth && ball.x > PITCH.x + PITCH.w + 6) return onGoal(m, goalCenter(0, m.half).left ? 0 : 1);
  // Posts bounce.
  for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
    for (const gy of [CENTER_Y - GOAL_MOUTH / 2, CENTER_Y + GOAL_MOUTH / 2]) {
      const d = Math.hypot(ball.x - gx, ball.y - gy);
      if (d < BALL_RADIUS + 5 && d > 0.01) {
        const nx = (ball.x - gx) / d, ny = (ball.y - gy) / d;
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny;
        ball.x = gx + nx * (BALL_RADIUS + 6); ball.y = gy + ny * (BALL_RADIUS + 6);
        cue(m, 'post');
        say(m, 'Off the post! So close!');
      }
    }
  }
  // Out of bounds.
  if (ball.y < PITCH.y - 4 || ball.y > PITCH.y + PITCH.h + 4) {
    const team = 1 - ball.lastTouch;
    restart(m, 'throw', team, clamp(ball.x, PITCH.x + 40, PITCH.x + PITCH.w - 40),
      ball.y < CENTER_Y ? PITCH.y + 18 : PITCH.y + PITCH.h - 18);
    return;
  }
  if (ball.x < PITCH.x - 4 || ball.x > PITCH.x + PITCH.w + 4) {
    const leftSide = ball.x < CENTER_X;
    const defendingTeam = goalCenter(0, m.half).left === leftSide ? 0 : 1;
    if (ball.lastTouch === defendingTeam) {
      restart(m, 'corner', 1 - defendingTeam,
        leftSide ? PITCH.x + 22 : PITCH.x + PITCH.w - 22,
        ball.y < CENTER_Y ? PITCH.y + 22 : PITCH.y + PITCH.h - 22);
    } else {
      restart(m, 'goalkick', defendingTeam,
        leftSide ? PITCH.x + 90 : PITCH.x + PITCH.w - 90, CENTER_Y);
    }
    return;
  }
  // Pickups, interceptions and keeper saves.
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of allPlayers(m)) {
    if (p.kickCd > 0 || p.stumble > 0.25) continue;
    const reach = p.role === 'GK' ? 44 : 24;
    if (dist(p, ball) < reach) {
      if (p.role === 'GK' && speed > 405 && ball.lastTouch !== p.team) {
        // Parried away — a save, not a catch.
        const away = goalCenter(p.team, m.half).left ? 1 : -1;
        ball.vx = away * rngRange(m.rng, 240, 380);
        ball.vy = rngRange(m.rng, -260, 260);
        ball.lastTouch = p.team;
        m.stats[1 - p.team].onTarget++;
        say(m, `What a save by the ${TEAMS[p.team].name} keeper!`);
        cue(m, 'cheer');
        return;
      }
      if (speed > 780 && p.role !== 'GK') continue; // too hot to control
      if (ball.lastTouch !== p.team && speed > 300) say(m, `Cut out by ${TEAMS[p.team].name} No.${p.num}!`);
      giveBall(m, p);
      return;
    }
  }
}

// ---- main step -------------------------------------------------------------

export function stepMatch(m, dt, input) {
  m.time += dt;
  if (m.banner) {
    m.banner.t += dt;
    if (m.banner.t > m.banner.dur) m.banner = null;
  }
  for (const pt of m.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 60 * dt;
    pt.rot += pt.vr * dt; pt.life -= dt;
  }
  m.particles = m.particles.filter((pt) => pt.life > 0);

  if (m.mode === 'fulltime') {
    for (const p of allPlayers(m)) movePlayer(m, p, p.x, p.y, 0, dt);
    return;
  }

  if (m.freeze > 0) {
    m.freeze -= dt;
    // Players jog back to shape while the restart is set — nobody may press
    // the taker before the whistle, and scorers celebrate where they stand.
    for (const p of allPlayers(m)) {
      const t = (m.ball.owner === p || p.celebrate > 0) ? { x: p.x, y: p.y } : p.home;
      movePlayer(m, p, t.x, t.y, 0.55, dt);
    }
    separatePlayers(m);
    stepBall(m, dt);
    if (m.freeze <= 0) {
      if (m.mode === 'goal') {
        resetKickoff(m, 1 - (m.lastScorerTeam ?? 0)); // conceding team kicks off
      } else if (m.mode === 'halftime') {
        m.mode = 'kickoff'; m.freeze = 1.2;
      } else {
        m.mode = m.attract ? 'attract' : 'play';
        cue(m, 'whistle-short');
      }
    }
    return;
  }

  // Live play.
  m.mode = m.attract ? 'attract' : 'play';
  if (!m.attract) {
    m.clock += dt;
    if (m.half === 1 && m.clock >= MATCH_SECONDS / 2) {
      m.half = 2;
      m.mode = 'halftime';
      m.freeze = 3.0;
      showBanner(m, 'HALF TIME', `${TEAMS[0].name}  ${m.score[0]} — ${m.score[1]}  ${TEAMS[1].name}`, 2.8);
      say(m, 'Half time — sides swap, Harbour attack the other way now.');
      cue(m, 'whistle-half');
      resetKickoff(m, 1);
      m.mode = 'halftime'; m.freeze = 3.0;
      return;
    }
    if (m.clock >= MATCH_SECONDS) {
      m.clock = MATCH_SECONDS;
      m.mode = 'fulltime';
      const winner = m.score[0] === m.score[1] ? -1 : (m.score[0] > m.score[1] ? 0 : 1);
      showBanner(m, 'FULL TIME',
        winner < 0 ? `Honours even, ${m.score[0]} — ${m.score[1]}`
          : `${TEAMS[winner].name} take the derby ${m.score[0]} — ${m.score[1]}`, 6, winner);
      say(m, winner === 0 ? 'Harbour win the Midnight Derby!' : winner === 1 ? 'The Comets steal the derby.' : 'A draw under the lights.');
      cue(m, 'whistle-full');
      if (winner >= 0) for (const p of m.players[winner]) p.celebrate = 6;
      return;
    }
  } else {
    m.clock = (m.clock + dt) % MATCH_SECONDS;
    if (m.clock < dt) { m.score = [0, 0]; }
  }

  const owner = m.ball.owner;
  for (const p of allPlayers(m)) {
    p.think -= dt; p.decide -= dt; p.tackleCd -= dt; p.kickCd -= dt;
    p.stumble = Math.max(0, p.stumble - dt);
    p.celebrate = Math.max(0, p.celebrate - dt);
    p.stamina = clamp(p.stamina + dt * 0.05, 0, 1);

    const isHuman = !m.attract && p.team === 0 && p.idx === m.controlled;
    if (isHuman && input) {
      const mag = Math.hypot(input.x, input.y);
      if (mag > 0.12) {
        const sprint = input.sprint && p.stamina > 0.05;
        if (sprint) p.stamina = clamp(p.stamina - dt * 0.32, 0, 1);
        movePlayer(m, p, p.x + (input.x / mag) * 200, p.y + (input.y / mag) * 200,
          sprint ? SPRINT_MULT : 1, dt);
      } else {
        movePlayer(m, p, p.x, p.y, 0, dt);
      }
      continue;
    }

    if (p.role === 'GK') p.think = 0; // keepers react every frame to shots
    if (p.think <= 0) {
      p.target = aiTarget(m, p);
      const diff = DIFFICULTIES[m.difficulty];
      p.think = (p.team === 1 && !m.attract ? diff.aiThink : 0.3) * rngRange(m.rng, 0.7, 1.3);
    }
    const chasing = owner && owner.team !== p.team && dist(p, owner) < 240;
    movePlayer(m, p, p.target.x, p.target.y, chasing ? 1.19 : 0.96, dt);

    // AI on the ball decides: shoot, pass, or keep dribbling.
    if (owner === p && p.decide <= 0 && m.freeze <= 0) {
      const humanTeamAi = p.team === 0 && !m.attract;
      if (!humanTeamAi) aiKickDecision(m, p);
      else p.decide = 0.4; // your team-mate holds it until you switch to him
    }
    // AI tackles: a defender glued to the carrier may nick it.
    if (owner && owner.team !== p.team && p.role !== 'GK' && p.tackleCd <= 0
        && dist(p, owner) < 47 && m.rng() < dt * 2.3) {
      p.tackleCd = 1.4;
      m.stats[p.team].tackles++;
      if (m.rng() < 0.78) {
        owner.stumble = 0.55;
        giveBall(m, p);
        say(m, `${TEAMS[p.team].name} No.${p.num} wins it back!`);
        cue(m, 'tackle');
      } else {
        p.stumble = 0.6;
        say(m, `No.${owner.num} rides the challenge!`);
      }
    }
  }
  separatePlayers(m);
  stepBall(m, dt);
  // Keep control with the ball carrier on the human team.
  if (!m.attract && m.ball.owner && m.ball.owner.team === 0 && m.ball.owner.role !== 'GK') {
    m.controlled = m.ball.owner.idx;
  }
}

export function clockLabel(m) {
  const totalMinutes = (m.clock / MATCH_SECONDS) * 90;
  const mm = Math.floor(totalMinutes);
  const ss = Math.floor((totalMinutes - mm) * 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function possessionPct(m) {
  const total = m.stats[0].possession + m.stats[1].possession;
  if (total <= 0) return [50, 50];
  const a = Math.round((m.stats[0].possession / total) * 100);
  return [a, 100 - a];
}
