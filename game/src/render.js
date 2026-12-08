// Midnight Derby — rendering. A floodlit harbour-side ground at night:
// striped pitch, animated crowd, ad boards, detailed little players with
// kits, numbers, shadows and running legs, a TV scorebug with the clock,
// a radar, commentary ticker, banners and the full-time stats board.
// Everything is drawn with Canvas 2D shapes; there are no image assets.

import {
  STAGE_W, STAGE_H, PITCH, GOAL_MOUTH, GOAL_DEPTH, CENTER_X, CENTER_Y,
  TEAMS, DIFFICULTIES, PLAYER_RADIUS, BALL_RADIUS,
} from './config.js';
import { clockLabel, possessionPct } from './world.js';
import { makeRng } from './rng.js';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

// Precomputed crowd: rows of dots in muted colours, each with a phase so the
// stands ripple. Built once from a fixed seed — same crowd every frame.
const CROWD = (() => {
  const rng = makeRng(20261208);
  const palette = ['#d9c8a9', '#a8bfd4', '#c47a6d', '#7d9b76', '#e4e0d4', '#8a7ba8', '#c9a24b', '#5f7d95'];
  const dots = [];
  for (let row = 0; row < 4; row++) {
    for (let x = 26; x < STAGE_W - 20; x += 13) {
      dots.push({ x: x + rng() * 6, y: 16 + row * 15 + rng() * 5, r: 3.4 + rng() * 1.6,
        color: palette[Math.floor(rng() * palette.length)], phase: rng() * 6.28 });
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let x = 26; x < STAGE_W - 20; x += 14) {
      dots.push({ x: x + rng() * 6, y: STAGE_H - 52 + row * 15 + rng() * 5, r: 3.4 + rng() * 1.6,
        color: palette[Math.floor(rng() * palette.length)], phase: rng() * 6.28 });
    }
  }
  return dots;
})();

const BOARDS = ['HARBOUR LIGHTS', 'MIDNIGHT DERBY', 'COMET COLA', 'PIER 9 SPORTS', 'NIGHT FERRY', 'GULL & CO'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStadium(ctx, m) {
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  sky.addColorStop(0, '#0a1626');
  sky.addColorStop(0.55, '#0d2036');
  sky.addColorStop(1, '#081420');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Floodlight glow from the four corners.
  for (const [fx, fy] of [[70, 40], [STAGE_W - 70, 40], [70, STAGE_H - 40], [STAGE_W - 70, STAGE_H - 40]]) {
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 340);
    glow.addColorStop(0, 'rgba(255,244,200,0.30)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 340, fy - 340, 680, 680);
    ctx.fillStyle = '#fff6d8';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(fx + (i - 1) * 13, fy, 4.5, 0, 6.29);
      ctx.fill();
    }
  }

  // Crowd, gently bouncing; they jump higher after a goal.
  const excitement = m.mode === 'goal' ? 5.5 : 1.6;
  for (const d of CROWD) {
    const bounce = Math.abs(Math.sin(m.time * 2.6 + d.phase)) * excitement;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, d.r, 0, 6.29);
    ctx.fill();
  }

  // Ad boards top and bottom of the pitch.
  const boardY = [PITCH.y - 30, PITCH.y + PITCH.h + 6];
  boardY.forEach((y, row) => {
    const bw = PITCH.w / BOARDS.length;
    BOARDS.forEach((text, i) => {
      const x = PITCH.x + i * bw;
      ctx.fillStyle = (i + row) % 2 ? '#123a5e' : '#f2ede0';
      roundRect(ctx, x + 2, y, bw - 4, 24, 4);
      ctx.fill();
      ctx.fillStyle = (i + row) % 2 ? '#ffd94d' : '#123a5e';
      ctx.font = `800 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + bw / 2, y + 13);
    });
  });
}

function drawPitch(ctx) {
  // Mowed stripes, alternating greens, with a soft vignette of light.
  const stripes = 14;
  const sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#2e8b47' : '#35a153';
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.h);
  }
  const sheen = ctx.createRadialGradient(CENTER_X, CENTER_Y, 120, CENTER_X, CENTER_Y, 760);
  sheen.addColorStop(0, 'rgba(255,255,220,0.13)');
  sheen.addColorStop(1, 'rgba(0,20,10,0.20)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line, centre circle and spot.
  ctx.beginPath();
  ctx.moveTo(CENTER_X, PITCH.y); ctx.lineTo(CENTER_X, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER_X, CENTER_Y, 78, 0, 6.29);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(CENTER_X, CENTER_Y, 4, 0, 6.29); ctx.fill();

  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    // Penalty box, six-yard box, penalty spot and arc.
    ctx.strokeRect(Math.min(gx, gx + dir * 150), CENTER_Y - 150, 150, 300);
    ctx.strokeRect(Math.min(gx, gx + dir * 58), CENTER_Y - 82, 58, 164);
    ctx.beginPath(); ctx.arc(gx + dir * 108, CENTER_Y, 4, 0, 6.29); ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 108, CENTER_Y, 62, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    drawGoal(ctx, gx, side === 0);
  }
  // Corner arcs and flags.
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI], [PITCH.x, PITCH.y + PITCH.h, Math.PI * 1.5],
  ]) {
    ctx.beginPath(); ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2); ctx.stroke();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 20); ctx.stroke();
    ctx.fillStyle = '#e63b4e';
    ctx.beginPath(); ctx.moveTo(cx, cy - 20); ctx.lineTo(cx + 13, cy - 15); ctx.lineTo(cx, cy - 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3;
  }
}

function drawGoal(ctx, gx, left) {
  const dir = left ? -1 : 1;
  const x0 = Math.min(gx, gx + dir * GOAL_DEPTH);
  const y0 = CENTER_Y - GOAL_MOUTH / 2;
  // Net box with a woven pattern.
  ctx.fillStyle = 'rgba(240,248,255,0.20)';
  ctx.fillRect(x0, y0, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x0 + (GOAL_DEPTH / 4) * i, y0);
    ctx.lineTo(x0 + (GOAL_DEPTH / 4) * i, y0 + GOAL_MOUTH);
    ctx.stroke();
  }
  for (let i = 1; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(x0, y0 + (GOAL_MOUTH / 10) * i);
    ctx.lineTo(x0 + GOAL_DEPTH, y0 + (GOAL_MOUTH / 10) * i);
    ctx.stroke();
  }
  // Posts and crossbar, bright against the grass.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(x0, y0, GOAL_DEPTH, GOAL_MOUTH);
  ctx.fillStyle = '#ffffff';
  for (const py of [y0, y0 + GOAL_MOUTH]) {
    ctx.beginPath(); ctx.arc(gx, py, 5.5, 0, 6.29); ctx.fill();
  }
}

function drawPlayer(ctx, m, p) {
  const team = TEAMS[p.team];
  const speed = Math.hypot(p.vx, p.vy);
  const running = speed > 30;
  const bob = running ? Math.abs(Math.sin(p.runPhase)) * 2.4 : Math.sin(m.time * 2 + p.idx) * 0.7;
  const celebrate = p.celebrate > 0;
  const jump = celebrate ? Math.abs(Math.sin(m.time * 7 + p.idx * 1.3)) * 12 : 0;
  const x = p.x, y = p.y - bob - jump;
  const facing = p.dir;
  const fx = Math.cos(facing), fy = Math.sin(facing);
  const px = -fy, py = fx; // perpendicular

  // Shadow stays on the grass while the body bobs.
  ctx.fillStyle = 'rgba(0,30,12,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x + 4, p.y + PLAYER_RADIUS + 3, PLAYER_RADIUS * 0.95, 6, 0, 0, 6.29);
  ctx.fill();

  // Controlled-player ring and direction tick.
  if (!m.attract && p.team === 0 && p.idx === m.controlled && m.mode !== 'fulltime') {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER_RADIUS + 2, PLAYER_RADIUS + 7, 8, 0, 0, 6.29);
    ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.moveTo(x + fx * 26, y + fy * 26);
    ctx.lineTo(x + fx * 17 + px * 6, y + fy * 17 + py * 6);
    ctx.lineTo(x + fx * 17 - px * 6, y + fy * 17 - py * 6);
    ctx.fill();
  }

  // Legs: two boots swinging with the run cycle (or tucked in a jump).
  const swing = running && !celebrate ? Math.sin(p.runPhase) * 10 : 0;
  ctx.strokeStyle = team.shorts;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  for (const s of [1, -1]) {
    const hipX = x + px * 6 * s, hipY = y + 8 + py * 6 * s;
    const footX = hipX + fx * swing * s - fx * 2;
    const footY = hipY + 11 + fy * swing * s - jump * 0.4;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.fillStyle = '#15151c';
    ctx.beginPath(); ctx.arc(footX, footY, 4, 0, 6.29); ctx.fill();
  }

  // Arms: pumping when running, thrown up when celebrating.
  ctx.strokeStyle = team.skin[p.idx];
  ctx.lineWidth = 5.5;
  for (const s of [1, -1]) {
    const shX = x + px * 13 * s, shY = y - 2 + py * 13 * s;
    let handX, handY;
    if (celebrate) { handX = shX + px * 8 * s; handY = shY - 20; }
    else if (running) { handX = shX - fx * swing * 0.8 * s; handY = shY + 10; }
    else { handX = shX + px * 3 * s; handY = shY + 11; }
    ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(handX, handY); ctx.stroke();
  }

  // Torso: shirt with a darker sash, shorts band, and the squad number.
  const torso = ctx.createLinearGradient(x - 14, y - 14, x + 14, y + 14);
  torso.addColorStop(0, team.shirt);
  torso.addColorStop(1, team.shirtDark);
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.ellipse(x, y, PLAYER_RADIUS, PLAYER_RADIUS * 0.92, facing, 0, 6.29);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, PLAYER_RADIUS, PLAYER_RADIUS * 0.92, facing, 0, 6.29);
  ctx.clip();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - px * 18 - fx * 4, y - py * 18 - fy * 4);
  ctx.lineTo(x + px * 18 - fx * 4, y + py * 18 - fy * 4);
  ctx.stroke();
  ctx.fillStyle = team.shorts;
  ctx.fillRect(x - 18, y + 8, 36, 10);
  ctx.restore();
  ctx.strokeStyle = 'rgba(10,20,30,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, y, PLAYER_RADIUS, PLAYER_RADIUS * 0.92, facing, 0, 6.29);
  ctx.stroke();

  ctx.fillStyle = team.trim;
  ctx.font = `900 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), x - fx * 2, y - fy * 2 - 1);

  // Head with hair, nudged toward the facing direction.
  const hx = x + fx * 7, hy = y + fy * 7 - 3;
  ctx.fillStyle = team.skin[p.idx];
  ctx.beginPath(); ctx.arc(hx, hy, 7.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = team.hair[p.idx];
  ctx.beginPath(); ctx.arc(hx - fx * 1.6, hy - 1.8 - fy * 1.6, 7.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
}

function drawBall(ctx, m) {
  const b = m.ball;
  const lift = b.flight * 16;
  ctx.fillStyle = 'rgba(0,30,12,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x + 3, b.y + BALL_RADIUS + 2, BALL_RADIUS, 3.6, 0, 0, 6.29);
  ctx.fill();
  const y = b.y - lift;
  const r = BALL_RADIUS + b.flight * 3;
  const grad = ctx.createRadialGradient(b.x - 3, y - 3, 1, b.x, y, r + 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#cfd6dd');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(b.x, y, r, 0, 6.29); ctx.fill();
  // Pentagon patches rotating with the roll.
  ctx.fillStyle = '#1b2430';
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.30, 0, 6.29);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(b.x, y, r * 0.32, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(b.x, y, r, 0, 6.29); ctx.stroke();
}

function drawScorebug(ctx, m) {
  const x = 34, y = 78, w = 372, h = 46;
  ctx.fillStyle = 'rgba(8,18,32,0.88)';
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,77,0.75)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 9); ctx.stroke();
  // Team colour chips, names, score, clock, half.
  const chips = [TEAMS[0].shirt, TEAMS[1].shirt];
  ctx.textBaseline = 'middle';
  TEAMS.forEach((team, i) => {
    const cx = x + 16 + i * 118;
    ctx.fillStyle = chips[i];
    roundRect(ctx, cx, y + 13, 20, 20, 5); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 21px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(team.short, cx + 27, y + h / 2 + 1);
  });
  ctx.fillStyle = '#ffd94d';
  ctx.font = `900 27px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${m.score[0]} - ${m.score[1]}`, x + 128, y + h / 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(clockLabel(m), x + 300, y + h / 2 + 1);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(m.mode === 'fulltime' ? 'FT' : `${m.half === 1 ? '1ST' : '2ND'} HALF`, x + 352, y + h / 2 + 1);
}

function drawRadar(ctx, m) {
  const w = 196, h = 96, x = STAGE_W - w - 34, y = STAGE_H - h - 64;
  ctx.fillStyle = 'rgba(8,26,18,0.78)';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, x + 7, y + 7, w - 14, h - 14, 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w / 2, y + 7); ctx.lineTo(x + w / 2, y + h - 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 13, 0, 6.29); ctx.stroke();
  const mapX = (px) => x + 7 + ((px - PITCH.x) / PITCH.w) * (w - 14);
  const mapY = (py) => y + 7 + ((py - PITCH.y) / PITCH.h) * (h - 14);
  for (const team of m.players) {
    for (const p of team) {
      ctx.fillStyle = TEAMS[p.team].shirt;
      ctx.beginPath(); ctx.arc(mapX(p.x), mapY(p.y), 3.4, 0, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(mapX(m.ball.x), mapY(m.ball.y), 3, 0, 6.29); ctx.fill();
}

function drawTicker(ctx, m) {
  const y = STAGE_H - 40;
  ctx.fillStyle = 'rgba(8,18,32,0.88)';
  roundRect(ctx, 34, y, 760, 30, 8); ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.font = `900 14px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('DERBY LIVE', 50, y + 16);
  ctx.fillStyle = '#f2f6fa';
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText(m.commentary, 152, y + 16);
}

function drawStaminaAndCharge(ctx, m) {
  if (m.attract || m.mode === 'fulltime') return;
  const me = m.players[0][m.controlled];
  const x = 34, y = STAGE_H - 66;
  ctx.fillStyle = 'rgba(8,18,32,0.75)';
  roundRect(ctx, x, y, 190, 18, 6); ctx.fill();
  ctx.fillStyle = me.stamina > 0.3 ? '#8be04e' : '#e63b4e';
  roundRect(ctx, x + 3, y + 3, 184 * me.stamina, 12, 4); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPRINT', x + 8, y + 10);
  if (m.charge > 0.02) {
    const cx = me.x - 34, cy = me.y - 46;
    ctx.fillStyle = 'rgba(8,18,32,0.8)';
    roundRect(ctx, cx, cy, 68, 11, 5); ctx.fill();
    ctx.fillStyle = m.charge > 0.8 ? '#e63b4e' : '#ffd94d';
    roundRect(ctx, cx + 2, cy + 2, 64 * m.charge, 7, 3); ctx.fill();
  }
}

function drawBanner(ctx, m) {
  if (!m.banner) return;
  const b = m.banner;
  const pop = Math.min(1, b.t / 0.22);
  const scale = 0.7 + 0.3 * (1 - Math.pow(1 - pop, 3));
  const fade = b.t > b.dur - 0.5 ? Math.max(0, (b.dur - b.t) / 0.5) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(CENTER_X, CENTER_Y - 108);
  ctx.scale(scale, scale);
  const teamColor = b.team >= 0 ? TEAMS[b.team].shirt : '#ffd94d';
  ctx.fillStyle = 'rgba(6,14,26,0.82)';
  roundRect(ctx, -300, -58, 600, 116, 18); ctx.fill();
  ctx.strokeStyle = teamColor;
  ctx.lineWidth = 3.5;
  roundRect(ctx, -300, -58, 600, 116, 18); ctx.stroke();
  ctx.fillStyle = teamColor;
  ctx.font = `900 62px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.title, 0, -14);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 23px ${FONT}`;
  ctx.fillText(b.sub, 0, 34);
  ctx.restore();
}

function drawTitle(ctx, m) {
  // Attract mode: the match plays itself behind a translucent title, so the
  // first thing anyone sees is live football, never a static menu.
  ctx.save();
  ctx.fillStyle = 'rgba(5,12,22,0.34)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd94d';
  ctx.font = `900 96px ${FONT}`;
  ctx.fillText('MIDNIGHT DERBY', CENTER_X, 252);
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 27px ${FONT}`;
  ctx.fillText('Harbour  vs  Comets  ·  seven-a-side under the floodlights', CENTER_X, 302);
  const pulse = 0.72 + Math.sin(m.time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#8be04e';
  ctx.fillText('PRESS ANY KEY TO PLAY', CENTER_X, 528);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#e8f2fa';
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('WASD move · J pass · hold K shoot · L through ball · Shift sprint · Space switch / tackle', CENTER_X, 570);
  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = '#bcd6ea';
  ctx.fillText(`Difficulty: ${DIFFICULTIES[m.difficulty].name}  (press 1 Rookie · 2 Pro · 3 Legend)   ·   mouse aims passes and picks your corner`, CENTER_X, 600);
  ctx.restore();
}

function drawFullTime(ctx, m) {
  const [possA, possB] = possessionPct(m);
  const rows = [
    ['Possession', `${possA}%`, `${possB}%`],
    ['Shots', m.stats[0].shots, m.stats[1].shots],
    ['On target', m.stats[0].onTarget, m.stats[1].onTarget],
    ['Passes', m.stats[0].passes, m.stats[1].passes],
    ['Tackles won', m.stats[0].tackles, m.stats[1].tackles],
  ];
  ctx.save();
  ctx.fillStyle = 'rgba(5,12,22,0.45)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  const w = 640, h = 400, x = CENTER_X - w / 2, y = 150;
  ctx.fillStyle = 'rgba(8,18,32,0.94)';
  roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 20); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94d';
  ctx.font = `900 46px ${FONT}`;
  ctx.fillText('FULL TIME', CENTER_X, y + 48);
  TEAMS.forEach((team, i) => {
    const cx = CENTER_X + (i === 0 ? -170 : 170);
    ctx.fillStyle = team.shirt;
    roundRect(ctx, cx - 26, y + 86, 52, 52, 12); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText(team.name, cx, y + 162);
    ctx.font = `900 64px ${FONT}`;
    ctx.fillText(String(m.score[i]), cx, y + 112);
  });
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText('—', CENTER_X, y + 112);
  rows.forEach(([label, a, b], i) => {
    const ry = y + 204 + i * 34;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.10)';
    roundRect(ctx, x + 60, ry - 15, w - 120, 30, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 19px ${FONT}`;
    ctx.fillText(String(a), CENTER_X - 170, ry);
    ctx.fillText(String(b), CENTER_X + 170, ry);
    ctx.fillStyle = '#bcd6ea';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(label, CENTER_X, ry);
  });
  const winner = m.score[0] === m.score[1] ? 'Honours even under the lights.'
    : m.score[0] > m.score[1] ? 'Harbour lift the harbour trophy!' : 'The Comets take the derby.';
  ctx.fillStyle = '#8be04e';
  ctx.font = `800 21px ${FONT}`;
  ctx.fillText(`${winner}   Press R for a rematch`, CENTER_X, y + h - 26);
  ctx.restore();
}

function drawParticles(ctx, m) {
  for (const pt of m.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.globalAlpha = Math.min(1, pt.life);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
    ctx.restore();
  }
}

export function drawMatch(ctx, m, opts = {}) {
  ctx.clearRect(0, 0, STAGE_W, STAGE_H);
  drawStadium(ctx, m);
  drawPitch(ctx);
  const sorted = [...m.players[0], ...m.players[1]].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, m, p);
  drawBall(ctx, m);
  drawParticles(ctx, m);
  drawScorebug(ctx, m);
  drawRadar(ctx, m);
  drawTicker(ctx, m);
  drawStaminaAndCharge(ctx, m);
  if (m.attract && !opts.hideTitle) drawTitle(ctx, m);
  if (m.mode === 'fulltime') drawFullTime(ctx, m);
  else drawBanner(ctx, m);
  if (opts.paused) {
    ctx.fillStyle = 'rgba(5,12,22,0.55)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', CENTER_X, CENTER_Y - 20);
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText('P to resume · M to mute · R to restart', CENTER_X, CENTER_Y + 34);
  }
}
