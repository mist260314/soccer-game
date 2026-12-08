// Midnight Derby — shared constants: pitch geometry, teams, formations, difficulty.
// The whole game is drawn on a fixed 1280x720 logical stage and scaled to fit,
// so screenshots and gameplay look identical at any window size.

export const STAGE_W = 1280;
export const STAGE_H = 720;

// The pitch in stage pixels. Goals sit on the left and right touchlines' ends.
export const PITCH = { x: 96, y: 118, w: 1088, h: 512 };
export const GOAL_MOUTH = 168;          // goal opening height in pixels
export const GOAL_DEPTH = 34;           // how far the net box sticks out
export const CENTER_X = PITCH.x + PITCH.w / 2;
export const CENTER_Y = PITCH.y + PITCH.h / 2;

export const MATCH_SECONDS = 120;       // two 60-second halves, shown as 90'
export const TEAM_SIZE = 7;             // GK + 2 DF + 2 MF + 2 FW

// Two invented street clubs. Home (you) attack right in the first half.
export const TEAMS = [
  {
    id: 'home', name: 'HARBOUR', short: 'HAR', attackDir: 1,
    shirt: '#ffcf3f', shirtDark: '#e8a812', shorts: '#14213d', trim: '#14213d',
    skin: ['#f2c79b', '#c98a5a', '#8a5a38', '#f7d7b0', '#a96f42', '#6e4526', '#eebd8f'],
    hair: ['#1c1c22', '#3a2415', '#0d0d10', '#5a3a1a', '#22222a', '#101014', '#7a4a20'],
  },
  {
    id: 'away', name: 'COMETS', short: 'COM', attackDir: -1,
    shirt: '#e63b4e', shirtDark: '#b81f33', shorts: '#f4f1e8', trim: '#ffffff',
    skin: ['#8a5a38', '#f2c79b', '#6e4526', '#c98a5a', '#f7d7b0', '#a96f42', '#eebd8f'],
    hair: ['#0d0d10', '#5a3a1a', '#1c1c22', '#101014', '#3a2415', '#22222a', '#2a1a0d'],
  },
];

// Formation spots as fractions of pitch width/height, from own goal (0) to
// the opponent's goal (1). Role names double as the commentary vocabulary.
export const FORMATION = [
  { role: 'GK', num: 1,  fx: 0.035, fy: 0.50, pace: 0.86 },
  { role: 'DF', num: 4,  fx: 0.20,  fy: 0.28, pace: 0.94 },
  { role: 'DF', num: 5,  fx: 0.20,  fy: 0.72, pace: 0.92 },
  { role: 'MF', num: 8,  fx: 0.40,  fy: 0.30, pace: 1.00 },
  { role: 'MF', num: 10, fx: 0.44,  fy: 0.68, pace: 1.02 },
  { role: 'FW', num: 9,  fx: 0.63,  fy: 0.38, pace: 1.06 },
  { role: 'FW', num: 11, fx: 0.63,  fy: 0.64, pace: 1.08 },
];

// Difficulty tunes the Comets: pace, how fast they decide, and shot quality.
export const DIFFICULTIES = [
  { name: 'ROOKIE', aiPace: 0.88, aiThink: 0.55, aiShot: 0.55, aiPress: 1 },
  { name: 'PRO',    aiPace: 0.99, aiThink: 0.34, aiShot: 0.78, aiPress: 2 },
  { name: 'LEGEND', aiPace: 1.09, aiThink: 0.20, aiShot: 0.95, aiPress: 2 },
];

export const PLAYER_RADIUS = 15;
export const BALL_RADIUS = 8;
export const BASE_PACE = 196;           // stage px per second at pace 1.0
export const SPRINT_MULT = 1.38;
export const DRIBBLE_MULT = 0.82;       // carrying the ball costs a step
