import { attackTiming, canHit, channel } from './model.mjs?v=21';
import { autumnWidth } from './autumn.mjs?v=21';
import { autumnPlate, paintTerrain, paintWaterline, prepareTerrain } from './terrain.mjs?v=21';
const backdrop = new Image();
backdrop.src = new URL('./river.jpg', import.meta.url);
const deck = new Image();
deck.src = new URL('./npc-user-boards.png?v=21', import.meta.url);
const heroAtlas = new Image();
heroAtlas.src = new URL('./hero-user-atlas.png?v=21', import.meta.url);
const heroBoard = new Image();
heroBoard.src = new URL('./hero-user-board.png?v=21', import.meta.url);
const heroFall = new Image();
heroFall.src = new URL('./hero-user-fall.png?v=21', import.meta.url);
const npcAtlas = new Image();
npcAtlas.src = new URL('./npc-user-atlas.png?v=21', import.meta.url);
const npcBackFirst = new Set([4, 8, 10]);
const ready = img => img.complete && img.naturalWidth;
const hash = n => ((Math.sin(n * 127.1 + 8.3) * 43758.5453) % 1 + 1) % 1;

export function courseWidth(level) {
  return (level.autumn ? autumnWidth : 15) / 1.5;
}

function camera(w, h, run) {
  const scale = w / courseWidth(run.level);
  const playerY = h * .77;
  const depth = Math.max(12, h * .72 / scale);
  const verticalScale = h * .72 / depth;
  return { scale, playerY, depth, verticalScale,
    project: (x, at) => ({ x: w / 2 + x * scale, y: playerY - (at - run.z) * verticalScale }) };
}

export function pickNPC(run, w, h, x, y) {
  const { project, scale } = camera(w, h, run);
  let nearest;
  let best = Infinity;
  for (const npc of run.people) {
    if (npc.fallen || npc.active === false) continue;
    const p = project(npc.x, npc.z);
    const dx = (p.x - x) / Math.max(14, scale * .65);
    const dy = (p.y - scale * .38 - y) / Math.max(20, scale * 1.08);
    const distance = dx * dx + dy * dy;
    if (distance <= 1 && distance < best) {
      nearest = npc;
      best = distance;
    }
  }
  return nearest;
}

export async function preloadGraphics(report) {
  const images = [backdrop, deck, heroAtlas, heroBoard, npcAtlas];
  const total = images.length + 2;
  let loaded = 0;
  const progress = () => report(++loaded, total);
  await Promise.all([
    ...images.map(async image => { await image.decode(); progress(); }),
    prepareTerrain(progress)
  ]);
}

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const shadow = document.createElement('canvas');
  shadow.width = shadow.height = 96;
  const shadowCtx = shadow.getContext('2d');
  const soft = shadowCtx.createRadialGradient(48, 48, 5.76, 48, 48, 48);
  soft.addColorStop(0, 'rgba(8,28,29,.37)');
  soft.addColorStop(.52, 'rgba(8,28,29,.28)');
  soft.addColorStop(1, 'rgba(8,28,29,0)');
  shadowCtx.fillStyle = soft;
  shadowCtx.fillRect(0, 0, 96, 96);
  let w, h, dpr;
  new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }).observe(canvas);

  function oval(x, y, rx, ry, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function ripple(x, y, radius, alpha, time, seed = 0, angle = 0, arc = Math.PI * 2) {
    if (alpha <= .014 || radius <= 0) return;
    const c = Math.cos(angle), d = Math.sin(angle);
    ctx.strokeStyle = 'rgba(217,245,219,' + alpha + ')';
    ctx.lineWidth = Math.max(.65, 1.48 - radius * .012);
    ctx.beginPath();
    for (let n = 0; n <= 24; n++) {
      const t = -arc / 2 + arc * n / 24;
      const shape = 1 + .088 * Math.sin(t * 3 + time * 3.2 + seed)
        + .049 * Math.sin(t * 7 - time * 2.1 + seed * .67);
      const u = Math.cos(t) * radius * shape;
      const v = Math.sin(t) * radius * (.39 + .044 * Math.sin(t * 2 + time * 2));
      const px = x + u * c - v * d;
      const py = y + u * d + v * c;
      if (n === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  function wake(p, scale, vx, vz, time, seed, speedLimit = 3.5, opacity = .48) {
    const speed = Math.hypot(vx, vz);
    if (speed < .08) return;
    const strength = Math.min(1, speed / speedLimit);
    const heading = Math.atan2(-vz, vx);
    const tailX = -vx / speed, tailY = vz / speed;
    for (let i = 0; i < 3; i++) {
      const age = (time * 1.55 + i / 3 + seed * .27) % 1;
      const distance = scale * (.53 + age * (.42 + strength * .96));
      ripple(p.x + tailX * distance, p.y + tailY * distance,
        scale * (.14 + age * (.31 + .28 * strength)),
        Math.sin(age * Math.PI) * (.17 + strength * .30) * opacity,
        time, seed + i, heading + Math.PI, 3.2);
    }
  }

  function splashRipples(p, scale, age, time, seed = 0) {
    for (let i = 0; i < 3; i++) {
      const waveAge = age - i * .12;
      if (waveAge < 0 || waveAge > .78) continue;
      const progress = waveAge / .78;
      ripple(p.x, p.y + waveAge * scale * .09, scale * (.13 + progress * 1.38),
        .56 * (1 - progress) ** 1.3, time, seed + i * 1.5);
    }
  }

  function npcSprite(kind, frame, x, y, size, mirror, standing = false) {
    if (!ready(npcAtlas)) return;
    ctx.save();
    ctx.translate(x, y);
    if (mirror) ctx.scale(-1, 1);
    const cell = npcAtlas.naturalWidth / 12;
    ctx.drawImage(npcAtlas, frame * cell, kind * cell, cell, cell,
      -size / 2, standing ? -size * .72 : -size / 2, size, size);
    ctx.restore();
  }

  function deckShadow(size, time, seed) {
    const wave = time * 2.2 + seed;
    ctx.save();
    ctx.translate(size * (.066 + .025 * Math.sin(wave)), size * .05);
    ctx.scale(size * (.32 + .027 * Math.sin(wave * 1.19)), size * (.66 + .034 * Math.cos(wave * .81)));
    ctx.drawImage(shadow, -1, -1, 2, 2);
    ctx.restore();
  }

  function rider(x, y, size, heading, travel, frame, mirror, player, color, afloat = true, kind = 0, cadence = 0, boardSkin = 0, time = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.save();
    ctx.rotate(travel < 0 ? Math.PI - heading : heading);
    deckShadow(size, time, boardSkin);
    if (player && !afloat && ready(heroFall)) {
      // The supplied water-fall pose already contains the board and paddle.
      // Keep it upright with the character instead of banking the rider.
      ctx.restore();
      if (mirror) ctx.scale(-1, 1);
      const fallSize = size * 1.72;
      ctx.drawImage(heroFall, -fallSize * .5, -fallSize * .5, fallSize, fallSize);
      ctx.restore();
      return;
    } else if (player && ready(heroBoard)) {
      const bh = size * 1.11;
      const bw = bh * heroBoard.naturalWidth / heroBoard.naturalHeight;
      ctx.drawImage(heroBoard, -bw / 2, -bh / 2, bw, bh);
    } else if (ready(deck)) {
      const col = boardSkin % 6;
      const row = Math.floor(boardSkin / 6);
      const cellWidth = deck.naturalWidth / 6, cellHeight = deck.naturalHeight / 4;
      ctx.drawImage(deck, col * cellWidth, row * cellHeight, cellWidth, cellHeight,
        -size * .30, -size * .59, size * .60, size * 1.18);
    } else {
      oval(0, 0, size * .24, size * .48, '#f7e5b3');
      oval(0, 0, size * .19, size * .43, '#e5ad4a');
    }
    ctx.restore();
    if (player && afloat && ready(heroAtlas)) {
      if (mirror) ctx.scale(-1, 1);
      const sprite = size * 1.61;
      const cell = heroAtlas.naturalWidth / 4;
      ctx.drawImage(heroAtlas, frame % 4 * cell, Math.floor(frame / 4) * cell, cell, cell,
        -sprite * 65 / 160, size * .178 - sprite * 123 / 160, sprite, sprite);
    } else if (afloat && !player) {
      npcSprite(kind, frame, Math.sin(heading) * size * .065, cadence * size * .025, size * 1.17, mirror, true);
    }
    ctx.restore();
  }

  return function draw(run, cover) {
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cover && ready(backdrop)) {
      const background = run.level.autumn ? autumnPlate : backdrop;
      const ratio = Math.max(w / background.naturalWidth, h / background.naturalHeight);
      const bw = background.naturalWidth * ratio;
      const bh = background.naturalHeight * ratio;
      ctx.drawImage(background, (w - bw) / 2, (h - bh) / 2, bw, bh);
      if (ready(heroAtlas)) rider(w * .54, h * .38, w * .20, -.1, 1, 0, false, true, 0);
      return;
    }
    const { scale, depth, playerY, verticalScale, project } = camera(w, h, run);
    const far = run.z + depth + 5;
    const near = run.z - depth * .45;
    if (!paintTerrain(ctx, run, w, h, playerY, verticalScale, scale)) {
      ctx.fillStyle = '#4d6240';
      ctx.fillRect(0, 0, w, h);
      function water(extra, fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (const sign of [-1, 1]) {
          for (let i = 0; i <= 57; i++) {
            const z = sign < 0 ? far + (near - far) * i / 57 : near + (far - near) * i / 57;
            const { center, width } = channel(z, run.level);
            const p = project(center + sign * (width + extra), z);
            if (sign < 0 && !i) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
        }
        ctx.fill();
      }
      water(.62, '#9d8b50');
      water(.27, '#b8aa68');
      water(0, run.level.hue);
      for (let i = Math.floor(near * 2); i < far * 2; i++) {
        const z = i * .5;
        const { center, width } = channel(z, run.level);
        const side = i % 2 ? 1 : -1;
        const plant = project(center + side * (width + .55 + hash(i) * 2.4), z);
        const crown = scale * (.28 + hash(i + 11) * .63);
        oval(plant.x + 4, plant.y + 4, crown, crown * .59, '#1b382d');
        oval(plant.x, plant.y, crown * .91, crown * .81, ['#71804a','#506d40','#7c8e50'][Math.abs(i % 3)]);
        oval(plant.x - crown * .22, plant.y - crown * .27, crown * .42, crown * .34, '#bac18042');
        const wave = project(center + (hash(i + 90) * 2 - 1) * width * .89, z);
        oval(wave.x, wave.y, 3 + hash(i + 21) * 12, .75, '#b4d7bf54');
      }
      paintWaterline(ctx, run, w, playerY, verticalScale, scale, near, far);
    }
    for (const [z, label] of [[1.8, 'СТАРТ'], [run.level.length, 'ФИНИШ']]) {
      if (z < near || z > far) continue;
      const { center, width } = channel(z, run.level);
      const left = project(center - width - .15, z);
      const right = project(center + width + .15, z);
      const ropeY = t => left.y - scale * .47 + Math.sin(t * Math.PI) * scale * .32;
      ctx.strokeStyle = '#594733';
      ctx.lineWidth = Math.max(1.2, scale * .045);
      ctx.beginPath();
      ctx.moveTo(left.x, left.y + scale * .16);
      ctx.lineTo(left.x, ropeY(0));
      for (let i = 1; i <= 24; i++) ctx.lineTo(left.x + (right.x - left.x) * i / 24, ropeY(i / 24));
      ctx.lineTo(right.x, right.y + scale * .16);
      ctx.stroke();
      for (let i = 1; i < 13; i++) {
        const t = i / 13;
        const x = left.x + (right.x - left.x) * t;
        const y = ropeY(t);
        const flutter = Math.sin(run.time * 2.4 + i * .9) * scale * .055;
        ctx.fillStyle = ['#d87b49', '#f0d7a1', '#5a9182'][i % 3];
        ctx.beginPath();
        ctx.moveTo(x - scale * .13, y);
        ctx.lineTo(x + scale * .13, y);
        ctx.lineTo(x + flutter, y + scale * .32);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#f9e6be';
      ctx.textAlign = 'center';
      ctx.font = '800 ' + Math.round(scale * .32) + 'px system-ui';
      ctx.fillText(label, (left.x + right.x) / 2, left.y - scale * .67);
    }
    const ticks = Math.floor(run.time * 10);
    const actors = [...run.people.filter(npc => npc.active !== false), run].sort((a,b) => b.z - a.z);
    for (const actor of actors) {
      const p = project(actor.x, actor.z);
      if (p.y < -100 || p.y > h + 100) continue;
      if (actor === run) {
        const attack = run.attack;
        const fallAge = 1.15 - run.wet;
        const tilt = Math.abs(run.heading);
        let frame = tilt < .09 ? 6 : tilt < .24 ? 7 : tilt < .41 ? 8 : 9;
        let mirror = run.heading < 0;
        if (run.wet) {
          frame = fallAge < .14 ? 13 : 14;
          mirror = run.vx < 0;
        } else if (attack) {
          const angle = Math.atan2(attack.x - run.x, attack.z - run.z) - attack.heading;
          const direction = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
          const preparation = direction < .45 ? 7 : direction < 1.7 ? 9 : 10;
          frame = attack.age < attackTiming.impact * .66 ? preparation
            : attack.age < attackTiming.impact + .13 ? 12 : preparation;
          mirror = attack.side < 0;
        } else if (run.swing) {
          const phase = Math.min(5, Math.floor((1 - run.swing / .32) * 6));
          frame = run.strokeDirection > 0 ? phase : 5 - phase;
          mirror = run.windupSide < 0;
        } else if (run.speed < -.13 && tilt > .32) {
          frame = 10;
        }
        if (!run.wet) wake(p, scale, run.vx + Math.abs(run.speed) * Math.sin(run.heading),
          run.speed * Math.cos(run.heading), run.time, 0);
        rider(p.x, p.y, scale * 1.85, run.heading, 1, frame, mirror, true, 0, !run.wet || fallAge < .31, 0, 0, 0, run.time);
      } else if (actor.fallen) {
        const origin = actor.splashOrigin ?? actor;
        const splash = project(origin.x + actor.direction * .33, origin.z + actor.splash * (run.level.current || 0));
        if (actor.splash < 1.02) splashRipples(splash, scale, actor.splash, run.time, actor.phase);
        rider(p.x, p.y, scale * 1.85, actor.heading, actor.travel, 0, false, false, actor.color, false, actor.kind, 0, actor.boardSkin, run.time);
        if (actor.swimmer) {
          const swimmer = project(actor.swimmer.x, actor.swimmer.z);
          if (actor.splash < .48) {
            npcSprite(actor.kind, 6 + Math.min(4, Math.floor(actor.splash / .096)),
              swimmer.x, swimmer.y - scale * .24, scale * 2.4, actor.direction < 0);
          } else {
            const bob = Math.sin(actor.splash * 8) * scale * .045;
            wake({ x: swimmer.x, y: swimmer.y + bob }, scale, actor.swimmer.vx, actor.swimmer.vz, run.time, actor.phase, 1.65, 1);
            npcSprite(actor.kind, 11, swimmer.x, swimmer.y + bob - scale * .18, scale * 1.50, actor.direction < 0);
          }
        }
      } else {
        const beat = (ticks + Math.floor(actor.phase * 4)) % 12;
        const turn = Math.abs(actor.heading);
        const angleFrame = turn < .12 ? 0 : turn < .3 ? 1 : 2;
        const front = actor.travel < 0;
        const useFirst = front !== npcBackFirst.has(actor.kind);
        const frame = actor.kind === 3 ? 0 : useFirst ? angleFrame : 5 - angleFrame;
        const mirror = actor.heading < 0;
        wake(p, scale, actor.velocityX, actor.velocityZ, run.time, actor.phase, 2.1);
        if (canHit(run, actor)) {
          const pulse = .5 + .5 * Math.sin(run.time * 8 + actor.phase);
          ripple(p.x, p.y, scale * (.68 + pulse * .14), .31 + pulse * .25,
            run.time, actor.phase, -Math.PI / 2, 4.85);
        }
        rider(p.x, p.y, scale * 1.85, actor.heading, actor.travel, frame, mirror, false, actor.color, true, actor.kind, beat < 6 ? .6 : -.6, actor.boardSkin, run.time);
      }
    }
    const p = project(run.x, run.z);
    if (run.swing && !run.wet && !run.attack) {
      const age = 1 - run.swing / .32;
      ripple(p.x + run.windupSide * scale * .76, p.y + run.strokeDirection * age * scale * .5,
        scale * (.12 + age * .43), (1 - age) * .63, run.time, run.windupSide);
    }
    if (run.wet) splashRipples(p, scale, 1.15 - run.wet, run.time);
    if (cover) {
      const title = project(0, run.z + depth * .46);
      ctx.font = '800 ' + Math.round(w * .068) + 'px Georgia';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff1c6';
      ctx.fillText(run.level.name.toUpperCase(), w / 2, title.y);
    }
  };
}
