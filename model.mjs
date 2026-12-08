export const boards = [
  { name: 'Прокатный', cost: 0, speed: 4.2, turn: 1.05, shield: 0, info: 'Лёгкий и предсказуемый' },
  { name: 'Электрощука', cost: 450, speed: 5.2, turn: .94, shield: 0, info: 'Электромотор · высокая скорость' },
  { name: 'Неваляшка', cost: 650, speed: 3.8, turn: 1.14, shield: 2, info: 'Два спасения от падения за заезд' }
];
export const levels = [
  { name: 'Суринь', time: 'Суббота, 12:00', cost: 0, length: 90, gap: 19, bend: .45, hue: '#306e68' },
  { name: 'Тосканка', time: 'Воскресенье, 10:30', cost: 500, length: 112, gap: 21, bend: .45, hue: '#3e7882' },
  { name: 'Ключик', time: 'Воскресенье, 16:00', cost: 800, length: 125, gap: 18, bend: 1.25, hue: '#27675a' }
];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function channel(z, level) {
  return { center: level.bend * (1.45 * Math.sin(z / 45) + .66 * Math.sin(z / 20)), width: 5.2 + .75 * Math.cos(z / 22) };
}
export function newRun(level = levels[0], board = boards[0]) {
  const people = [];
  for (let z = 25, row = 0; z < level.length - 13; z += level.gap, row++) {
    for (let lane = 0; lane < (row % 3 === 1 ? 3 : 2); lane++) {
      const offset = (row % 3 === 1 ? [-3.1, 0, 3.1] : row % 2 ? [-2.7, .8] : [-.5, 2.8])[lane];
      people.push({ x: channel(z, level).center + offset, origin: offset, z: z + lane * 1.1, phase: row * 1.3 + lane, color: (row + lane) % 4, splash: 0, fallen: false });
    }
  }
  return { level, board, people, x: 0, z: 0, vx: 0, speed: 0, heading: 0, spin: 0, windupSide: 1, strokeDirection: 1, time: 0, points: 0, combo: 0, bestCombo: 0,
    lastHit: -99, falls: 0, wet: 0, grace: 0, swing: 0, shield: board.shield, done: false, bonus: 0, events: [] };
}
function fall(run, source) {
  if (run.grace > 0) return;
  run.grace = 2.1;
  run.speed *= .26;
  run.vx *= .26;
  run.spin *= .3;
  run.combo = 0;
  run.lastHit = -99;
  if (run.shield) {
    run.shield--;
    run.events.push({ type: 'shield', label: 'Защита сработала' });
    return;
  }
  run.wet = 1.15;
  run.falls++;
  run.events.push({ type: 'fall', label: source === 'bank' ? 'Берег! −50' : 'Плюх! −50' });
  run.points -= 50;
}
export function step(run, dt, stroke) {
  if (run.done) return;
  run.events.length = 0;
  run.time += dt;
  run.swing = Math.max(0, run.swing - dt);
  run.grace = Math.max(0, run.grace - dt);
  run.wet = Math.max(0, run.wet - dt);
  if (run.time - run.lastHit > 2.8) run.combo = 0;
  if (stroke && !run.wet) {
    const { side, direction } = stroke;
    const turn = -side * direction;
    run.swing = .32;
    run.windupSide = side;
    run.strokeDirection = direction;
    run.speed = clamp(run.speed + direction * 2.25 * run.board.speed / 4.2, -run.board.speed * .60, run.board.speed);
    run.vx = clamp(run.vx + turn * .76 * run.board.turn, -2.7, 2.7);
    run.spin = clamp(run.spin + turn * .84 * run.board.turn, -1.7, 1.7);
    run.events.push({ type: 'paddle' });
  }
  run.heading = clamp(run.heading + run.spin * dt, -.66, .66);
  run.spin *= Math.exp(-3.2 * dt);
  run.heading *= Math.exp(-.55 * dt);
  run.speed *= Math.exp(-(run.wet ? 3.2 : .82) * dt);
  run.vx *= Math.exp(-1.85 * dt);
  if (Math.abs(run.speed) < .022) run.speed = 0;
  if (Math.abs(run.vx) < .015) run.vx = 0;
  run.x += (Math.abs(run.speed) * Math.sin(run.heading) + run.vx) * dt;
  run.z = clamp(run.z + run.speed * Math.cos(run.heading) * dt, -4, run.level.length);
  const { center, width } = channel(run.z, run.level);
  if (Math.abs(run.x - center) > width - .42) {
    run.x = center + Math.sign(run.x - center) * (width - .47);
    run.vx *= -.24;
    fall(run, 'bank');
  }
  for (const npc of run.people) {
    if (npc.fallen) {
      npc.splash += dt;
      continue;
    }
    const offset = npc.x - run.x;
    const dx = Math.abs(offset);
    const dz = npc.z - run.z;
    if (run.swing > .11 && !run.wet && dx < 2.12 && offset * run.windupSide > -.25 && Math.abs(dz - run.strokeDirection * .65) < 1.4) {
      npc.fallen = true;
      npc.direction = npc.x < run.x ? -1 : 1;
      run.combo++;
      run.bestCombo = Math.max(run.bestCombo, run.combo);
      run.lastHit = run.time;
      const points = 100 + 50 * Math.min(5, run.combo - 1);
      run.points += points;
      run.events.push({ type: 'hit', label: '+' + points + (run.combo > 1 ? ' · ×' + run.combo : '') });
    } else if (dx < .92 && Math.abs(dz) < 1.12 && Math.hypot(run.speed, run.vx) > .4) {
      fall(run, 'npc');
    }
  }
  if (run.z >= run.level.length) {
    run.done = true;
    run.bonus = Math.max(0, Math.round(500 - Math.max(0, run.time - run.level.length / 3.4) * 11));
    run.points = Math.max(0, run.points + run.bonus);
    run.events.push({ type: 'finish' });
  }
}
