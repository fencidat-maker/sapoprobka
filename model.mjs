import { autumnChannel } from './autumn.mjs?v=22';
import { boardContact, separateBoards } from './contact.mjs?v=22';

export const boards = [
  { name: 'Прокатный', cost: 0, speed: 4.2, turn: 1.05, shield: 0, info: 'Лёгкий и предсказуемый' },
  { name: 'Электрощука', cost: 450, speed: 5.2, turn: .94, shield: 0, info: 'Электромотор · высокая скорость' },
  { name: 'Неваляшка', cost: 650, speed: 3.8, turn: 1.14, shield: 2, info: 'Два спасения от падения за заезд' }
];
export const levels = [
  { name: 'Осенняя Суринь', time: 'Суббота, 16:00', cost: 0, length: 45, gap: 4, autumn: true, current: -.15, hue: '#1e6661' },
  { name: 'Тосканка', time: 'Воскресенье, 10:30', cost: 500, length: 112, gap: 21, bend: .45, hue: '#3e7882' },
  { name: 'Ключик', time: 'Воскресенье, 16:00', cost: 800, length: 125, gap: 18, bend: 1.25, hue: '#27675a' }
];
export const attackTiming = { impact: .13, duration: .39 };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function channel(z, level) {
  if (level.autumn) return autumnChannel(z);
  return { center: level.bend * (1.08 * Math.sin(z / 8.5) + .42 * Math.sin(z / 4.8)), width: 4.85 + .48 * Math.cos(z / 13) };
}
const hullEdges = [[-.95,.10],[-.59,.24],[0,.31],[.59,.24],[.95,.10]];
export function bankLimits(z, heading, level) {
  if (!level.autumn) {
    const { center, width } = channel(z, level);
    return [center - width + .42, center + width - .42];
  }
  const sin = Math.sin(heading), cos = Math.cos(heading);
  let min = -Infinity, max = Infinity;
  for (const [along, beam] of hullEdges) {
    for (const side of [-1, 1]) {
      const across = side * beam;
      const offsetX = along * sin + across * cos;
      const offsetZ = along * cos - across * sin;
      const bank = channel(z + offsetZ, level);
      min = Math.max(min, bank.center - bank.width - offsetX);
      max = Math.min(max, bank.center + bank.width - offsetX);
    }
  }
  return [min, max];
}

export const temperaments = [
  { pace: .78, weave: .08, turn: .65, avoid: .85 },
  { pace: 1.32, weave: .16, turn: 1.1, avoid: .9 },
  { pace: .65, weave: .08, turn: .5, avoid: .6 },
  { pace: .85, weave: .48, turn: 1.25, avoid: .8 },
  { pace: 1.18, weave: .02, turn: .45, avoid: 0 },
  { pace: .72, weave: .05, turn: .6, avoid: .25 },
  { pace: 1.10, weave: .14, turn: 1.2, avoid: 1 },
  { pace: .60, weave: .32, turn: .7, avoid: .45 },
  { pace: 1.48, weave: .16, turn: 1.35, avoid: .8 },
  { pace: .90, weave: .38, turn: 1.05, avoid: .75 },
  { pace: .76, weave: .22, turn: .9, avoid: .65 },
  { pace: 1.22, weave: .03, turn: .5, avoid: 0 }
];

export function npcSteering(run, npc) {
  const style = temperaments[npc.kind ?? 0];
  const bank = channel(npc.z, run.level);
  const ahead = (run.z - npc.z) * npc.travel;
  const danger = Math.max(0, 1 - Math.abs(npc.x - run.x) / 2.2)
    * Math.max(0, 1 - Math.max(0, ahead) / 7);
  const avoids = ahead > -1.2 ? danger * style.avoid : 0;
  const side = Math.abs(npc.x - run.x) > .12 ? Math.sign(npc.x - run.x)
    : (npc.id ?? npc.kind ?? 0) % 2 ? 1 : -1;
  const lane = clamp(bank.center + npc.origin + style.weave * Math.sin(run.time * .86 + npc.phase)
    + side * avoids * 1.5, bank.center - bank.width + .55, bank.center + bank.width - .55);
  return { lateral: clamp((lane - npc.x) * 1.7, -style.turn, style.turn),
    pace: style.pace * (1 - avoids * .30) };
}

export function newRun(level = levels[0], board = boards[0]) {
  const people = [];
  for (let z = level.autumn ? 9 : 13, row = 0; z < level.length + 20; z += level.gap, row++) {
    for (let lane = 0; lane < (row % 3 === 1 ? 3 : 2); lane++) {
      const offset = (row % 3 === 1 ? [-3.1, 0, 3.1] : row % 2 ? [-2.7, .8] : [-.5, 2.8])[lane];
      const pos = z + lane * 1.8;
      const kind = people.length % 12;
      const travel = kind !== 3 && (row + lane * 2) % 4 === 3 ? 1 : -1;
      people.push({ id: people.length, x: channel(pos, level).center + offset * (level.autumn ? .60 : 1), origin: offset * (level.autumn ? .60 : 1),
        z: pos, active: pos < 30, travel, speed: .82 + lane * .22 + (row % 3) * .12, heading: 0, kind, boardSkin: (people.length + levels.indexOf(level) * 8 + 24) % 24, bumpX: 0, bumpZ: 0, velocityX: 0, velocityZ: 0,
        phase: row * 1.3 + lane, color: (row + lane) % 4, splash: 0, fallen: false });
    }
  }
  return { level, board, people, x: level.autumn ? channel(0, level).center : 0, z: 0, vx: 0, speed: 0, heading: 0, spin: 0, windupSide: 1, strokeDirection: 1, time: 0, points: 0, combo: 0, bestCombo: 0,
    lastHit: -99, falls: 0, wet: 0, grace: 0, swing: 0, shield: board.shield, attack: null, drive: 0, steer: 0, torque: 0, done: false, bonus: 0, events: [] };
}
function fall(run, source) {
  if (run.grace > 0) return;
  run.grace = 2.1;
  run.speed *= .26;
  run.vx *= .26;
  run.spin *= .3;
  run.drive = run.steer = run.torque = 0;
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
export function canHit(run, npc) {
  return !run.wet && !run.done && !npc.fallen && Math.hypot(npc.x - run.x, npc.z - run.z) <= 2.45;
}

function advanceAttack(run, dt) {
  const attack = run.attack;
  attack.age += dt;
  if (run.wet || attack.age >= attackTiming.duration) {
    run.attack = null;
    return;
  }
  if (attack.landed) return;
  const target = attack.target;
  attack.x = target.x;
  attack.z = target.z;
  if (attack.age < attackTiming.impact) return;
  if (!canHit(run, target)) {
    run.events.push({ type: 'reach', label: 'Подплыви ближе' });
    run.attack = null;
    return;
  }
  attack.landed = true;
  target.fallen = true;
  target.direction = Math.sign(target.x - run.x) || attack.side;
  target.swimmer = { x: target.x, z: target.z, side: target.direction, vx: 0, vz: 0 };
  target.splashOrigin = { x: target.x, z: target.z };
  run.combo++;
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  run.lastHit = run.time;
  const points = 100 + 50 * Math.min(5, run.combo - 1);
  run.points += points;
  run.events.push({ type: 'hit', label: '+' + points + (run.combo > 1 ? ' · ×' + run.combo : '') });
}

function resolveContacts(run) {
  const playerVelocity = { x: run.vx + Math.abs(run.speed) * Math.sin(run.heading), z: run.speed * Math.cos(run.heading) };
  const boats = run.people.filter(npc => !npc.fallen && Math.abs(npc.z - run.z) < 26);
  const velocities = boats.map(npc => ({ x: npc.velocityX, z: npc.velocityZ }));
  let impact = 0;
  let impactAlignment = 0;
  for (let i = 0; i < boats.length; i++) {
    const npc = boats[i];
    const hit = boardContact(run, npc);
    if (hit) {
      const closing = separateBoards(run, npc, hit, playerVelocity, velocities[i]);
      if (closing > impact) {
        impact = closing;
        // 1 = head-on, 0 = a glancing side scrape. Side scrapes are much
        // less destabilising for the rider than a fast bow-to-bow hit.
        impactAlignment = Math.abs(hit.x * Math.sin(run.heading) + hit.z * Math.cos(run.heading));
      }
    }
    for (let j = i + 1; j < boats.length; j++) {
      const other = boats[j];
      if (Math.abs(npc.z - other.z) > 2 || Math.abs(npc.x - other.x) > 2) continue;
      const contact = boardContact(npc, other);
      if (contact) separateBoards(npc, other, contact, velocities[i], velocities[j]);
    }
  }
  boats.forEach((npc, i) => {
    npc.bumpX += velocities[i].x - npc.velocityX;
    npc.bumpZ += velocities[i].z - npc.velocityZ;
  });
  const [left, right] = bankLimits(run.z, run.heading, run.level);
  run.x = clamp(run.x, left, right);
  run.z = Math.max(-4, run.z);
  run.speed = playerVelocity.z / Math.cos(run.heading);
  run.vx = playerVelocity.x - Math.abs(run.speed) * Math.sin(run.heading);
  if (impact > 2.75) {
    const side = 1 - impactAlignment;
    const threshold = 3.05 + side * .62;
    const risk = clamp((impact - threshold) / 1.65, 0, 1);
    // Keep the outcome physical but avoid making every contact a fall. The
    // deterministic gate prevents frame-rate-dependent randomness.
    const gate = (Math.sin(run.time * 17.31 + run.x * 2.7 + run.z * .41) + 1) * .5;
    if (risk >= .92 || gate < risk) fall(run, 'npc');
  }
}

export function step(run, dt, stroke, target) {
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
    const reverse = direction < 0;
    // A reverse stroke is primarily a pivot: a small amount of translation,
    // with a stronger turning impulse so the board can be lined up precisely.
    const drivePower = reverse ? .78 : 2.25;
    const steerPower = reverse ? 1.02 : .76;
    const torquePower = reverse ? 1.28 : .84;
    run.drive = clamp(run.drive + direction * drivePower * run.board.speed / 4.2, -3, 3);
    run.steer = clamp(run.steer + turn * steerPower * run.board.turn, -1.6, 1.6);
    run.torque = clamp(run.torque + turn * torquePower * run.board.turn, -1.7, 1.7);
    run.events.push({ type: 'paddle' });
  }
  const transfer = 1 - Math.exp(-8 * dt);
  run.speed = clamp(run.speed + run.drive * transfer, -run.board.speed * .60, run.board.speed);
  run.vx = clamp(run.vx + run.steer * transfer, -2.7, 2.7);
  run.spin = clamp(run.spin + run.torque * transfer, -1.7, 1.7);
  run.drive *= 1 - transfer;
  run.steer *= 1 - transfer;
  run.torque *= 1 - transfer;
  run.heading = clamp(run.heading + run.spin * dt, -.66, .66);
  run.spin *= Math.exp(-3.2 * dt);
  run.heading *= Math.exp(-.55 * dt);
  run.speed *= Math.exp(-(run.wet ? 3.2 : .82) * dt);
  run.vx *= Math.exp(-1.85 * dt);
  if (Math.abs(run.speed) < .022) run.speed = 0;
  if (Math.abs(run.vx) < .015) run.vx = 0;
  run.x += (Math.abs(run.speed) * Math.sin(run.heading) + run.vx) * dt;
  run.z = clamp(run.z + (run.speed * Math.cos(run.heading) + (run.level.current || 0)) * dt, -4, run.level.length);
  const [left, right] = bankLimits(run.z, run.heading, run.level);
  if (run.x < left || run.x > right) {
    run.x = clamp(run.x, left + .015, right - .015);
    run.vx *= -.24;
    fall(run, 'bank');
  }
  if (target && run.people.includes(target) && !run.attack) {
    if (canHit(run, target)) {
      const dx = target.x - run.x;
      const dz = target.z - run.z;
      const cross = dx * Math.cos(run.heading) - dz * Math.sin(run.heading);
      run.attack = { target, age: 0, x: target.x, z: target.z, heading: run.heading,
        side: cross < 0 ? -1 : 1, landed: false };
    } else if (!target.fallen && !run.wet) {
      run.events.push({ type: 'reach', label: 'Подплыви ближе' });
    }
  }
  if (run.attack) advanceAttack(run, dt);
  for (const npc of run.people) {
    if (npc.active === false) {
      if (npc.z - run.z >= 30) continue;
      npc.active = true;
    }
    npc.bumpX = (npc.bumpX || 0) * Math.exp(-2.2 * dt);
    npc.bumpZ = (npc.bumpZ || 0) * Math.exp(-2.2 * dt);
    const lastX = npc.x;
    const steering = npc.fallen ? { lateral: 0, pace: 0 } : npcSteering(run, npc);
    const dz = ((npc.fallen ? 0 : npc.travel * npc.speed * steering.pace) + npc.bumpZ) * dt;
    npc.z += dz;
    if (npc.fallen) {
      npc.splash += dt;
      npc.z += (run.level.current || 0) * dt;
      npc.x += npc.bumpX * dt;
      const swimmer = npc.swimmer;
      if (swimmer) {
        const bank = channel(swimmer.z, run.level);
        const edge = bank.center + swimmer.side * (bank.width - .48);
        swimmer.vx = clamp((edge - swimmer.x) / dt, -1.18, 1.18);
        swimmer.vz = Math.abs(edge - swimmer.x) > .08 ? .34 : 0;
        swimmer.x += swimmer.vx * dt;
        swimmer.z += (swimmer.vz + (run.level.current || 0)) * dt;
      }
    } else {
      const lateral = steering.lateral;
      npc.x += (lateral + npc.bumpX) * dt;
      npc.heading = clamp(Math.atan2(lateral, npc.speed), -.66, .66);
    }
    const [minX, maxX] = bankLimits(npc.z, npc.heading, run.level);
    npc.x = clamp(npc.x, minX, maxX);
    npc.velocityX = (npc.x - lastX) / dt;
    npc.velocityZ = dz / dt;
  }
  resolveContacts(run);
  if (run.z >= run.level.length) {
    run.done = true;
    run.bonus = Math.max(0, Math.round(500 - Math.max(0, run.time - run.level.length / 3.4) * 11));
    run.points = Math.max(0, run.points + run.bonus);
    run.events.push({ type: 'finish' });
  }
}
