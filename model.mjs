export const boards = [
  { name: 'Прокатный', cost: 0, speed: 13, turn: 8, shield: 0, info: 'Лёгкий и предсказуемый' },
  { name: 'Электрощука', cost: 450, speed: 18, turn: 7, shield: 0, info: 'Электромотор · высокая скорость' },
  { name: 'Неваляшка', cost: 650, speed: 12, turn: 9, shield: 2, info: 'Два спасения от падения за заезд' }
];
export const levels = [
  { name: 'Суринь', time: 'Суббота, 12:00', cost: 0, length: 330, gap: 23, bend: 1, hue: '#306e68' },
  { name: 'Тосканка', time: 'Воскресенье, 10:30', cost: 500, length: 410, gap: 21, bend: .45, hue: '#3e7882' },
  { name: 'Ключик', time: 'Воскресенье, 16:00', cost: 800, length: 460, gap: 18, bend: 1.25, hue: '#27675a' }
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
      people.push({ x: channel(z, level).center + offset, origin: offset, z: z + lane * 1.1, base: z, phase: row * 1.3 + lane, color: (row + lane) % 4, splash: 0, fallen: false });
    }
  }
  return { level, board, people, x: 0, z: 0, vx: 0, speed: 0, time: 0, points: 0, combo: 0, bestCombo: 0,
    lastHit: -99, falls: 0, wet: 0, grace: 0, swing: 0, shield: board.shield, done: false, bonus: 0, events: [] };
}
function fall(run, source) {
  if (run.grace > 0) return;
  run.grace = 2.1;
  run.speed *= .26;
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
export function step(run, dt, steer, paddle) {
  if (run.done) return;
  run.events.length = 0;
  run.time += dt;
  run.swing = Math.max(0, run.swing - dt);
  run.grace = Math.max(0, run.grace - dt);
  run.wet = Math.max(0, run.wet - dt);
  if (run.time - run.lastHit > 2.8) run.combo = 0;
  if (paddle && !run.swing && !run.wet) {
    run.swing = .52;
    run.events.push({ type: 'paddle' });
  }
  const moving = !run.wet;
  run.vx += ((moving ? steer * run.board.turn : 0) - run.vx) * Math.min(1, dt * 7);
  run.x += run.vx * dt;
  run.speed += ((moving ? run.board.speed : 1.1) - run.speed) * Math.min(1, dt * 2.8);
  run.z = Math.min(run.level.length, run.z + run.speed * dt);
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
    const current = Math.sin(run.time * .88 + npc.phase);
    npc.z = npc.base + (npc.phase % 1.3) + current * 1.15;
    npc.x = channel(npc.z, run.level).center + npc.origin + current * .65;
    const dx = Math.abs(npc.x - run.x);
    const dz = npc.z - run.z;
    if (run.swing > .27 && moving && dx < 2.12 && dz > -.7 && dz < 3.4) {
      npc.fallen = true;
      npc.direction = npc.x < run.x ? -1 : 1;
      run.combo++;
      run.bestCombo = Math.max(run.bestCombo, run.combo);
      run.lastHit = run.time;
      const points = 100 + 50 * Math.min(5, run.combo - 1);
      run.points += points;
      run.events.push({ type: 'hit', label: '+' + points + (run.combo > 1 ? ' · ×' + run.combo : '') });
    } else if (dx < .92 && Math.abs(dz) < 1.12) {
      fall(run, 'npc');
    }
  }
  if (run.z >= run.level.length) {
    run.done = true;
    run.bonus = Math.max(0, Math.round(500 - Math.max(0, run.time - run.level.length / 16) * 23));
    run.points = Math.max(0, run.points + run.bonus);
    run.events.push({ type: 'finish' });
  }
}
