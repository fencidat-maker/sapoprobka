import { attackTiming, canHit, channel } from './model.mjs?v=6';
import { paintTerrain } from './terrain.mjs?v=6';
const backdrop = new Image();
backdrop.src = new URL('./river.jpg', import.meta.url);
const atlas = Array.from({ length: 4 }, (_, n) => {
  const img = new Image();
  img.src = new URL('./pose-' + n + '.png', import.meta.url);
  return img;
});
const bodies = Object.fromEntries(['front', 'rear', 'attack'].map(view => [view, Array.from({ length: 4 }, (_, n) => {
  const img = new Image();
  img.src = new URL('./' + view + '-' + n + '.png', import.meta.url);
  return img;
})]));
const cast = Object.fromEntries(['hero','swimmers','tourists'].map(group => [group, Array.from({ length: 4 }, (_, n) => {
  const img = new Image();
  img.src = new URL('./' + group + '-' + n + '.png', import.meta.url);
  return img;
})]));
const colors = ['#d57747', '#edb753', '#b5c78b', '#a8abc7'];
const ready = img => img.complete && img.naturalWidth;
const hash = n => ((Math.sin(n * 127.1 + 8.3) * 43758.5453) % 1 + 1) % 1;

function camera(w, h, z) {
  const scale = w / 15;
  const playerY = h * .77;
  const depth = Math.max(12, h * .72 / scale);
  const verticalScale = h * .72 / depth;
  return { scale, playerY, depth, verticalScale,
    project: (x, at) => ({ x: w / 2 + x * scale, y: playerY - (at - z) * verticalScale }) };
}

export function pickNPC(run, w, h, x, y) {
  const { project, scale } = camera(w, h, run.z);
  let nearest;
  let best = Infinity;
  for (const npc of run.people) {
    if (npc.fallen) continue;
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

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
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
  function ripple(x, y, r, alpha) {
    ctx.strokeStyle = 'rgba(230,250,216,' + alpha + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * .38, 0, 0, 6.29);
    ctx.stroke();
  }
  function puppet(x, y, size, phase, tilt, player, color, mirror = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    if (mirror) ctx.scale(-1, 1);
    oval(4, 10, size * .29, size * .43, '#0f36395c');
    if (ready(atlas[phase])) {
      if (!player) ctx.filter = 'hue-rotate(' + [0, 38, 86, 155][color] + 'deg)';
      ctx.drawImage(atlas[phase], -size * .72, -size * .81, size * 1.44, size * 1.44);
      ctx.restore();
      return;
    }
    oval(0, 4, size * .24, size * .48, '#f7e5b3');
    oval(0, 2, size * .20, size * .45, player ? '#e5ad4a' : colors[color]);
    if (phase !== 3) {
      oval(1, 12, size * .16, size * .19, '#24343a');
      oval(0, 0, size * .19, size * .25, player ? '#dc6c39' : colors[color]);
      oval(0, -size * .22, size * .145, size * .16, '#ecdbb7');
      ctx.translate(size * .19, -size * .1);
      ctx.rotate([.2, -.65, -1.32][phase]);
      ctx.fillStyle = '#58432b';
      ctx.fillRect(-2, -size * .35, 4, size * .66);
      oval(0, size * .32, size * .065, size * .13, '#efe9c9');
    }
    ctx.restore();
  }

  function rider(x, y, size, heading, travel, frame, mirror, player, color, afloat = true, striking = false, kind = 0, cadence = 0) {
    ctx.save();
    ctx.translate(x, y);
    const tint = player ? 0 : [0, 38, 86, 155][color];
    oval(3, 5, size * .29, size * .40, '#0f36395c');
    ctx.save();
    ctx.rotate(travel < 0 ? Math.PI - heading : heading);
    if (tint) ctx.filter = 'hue-rotate(' + tint + 'deg)';
    if (ready(atlas[3])) {
      ctx.drawImage(atlas[3], -size * .72, -size * .72, size * 1.44, size * 1.44);
    } else {
      oval(0, 0, size * .24, size * .48, '#f7e5b3');
      oval(0, 0, size * .19, size * .43, '#e5ad4a');
    }
    ctx.restore();
    if (afloat) {
      const costume = player ? cast.hero[striking ? 3 : frame]
        : kind < 3 ? cast.swimmers[travel > 0 ? 3 : kind] : cast.tourists[(kind - 3) * 2 + Number(travel > 0)];
      const body = ready(costume) ? costume : bodies[striking ? 'attack' : travel < 0 ? 'front' : 'rear'][frame];
      const custom = body === costume;
      const feet = Math.abs(heading) * size * .06 + cadence * size * .024;
      ctx.translate(Math.sin(heading) * size * .085, feet);
      if (mirror) ctx.scale(-1, 1);
      if (tint && !custom) ctx.filter = 'hue-rotate(' + tint + 'deg)';
      if (ready(body)) {
        const height = size * 1.04;
        const width = height * body.naturalWidth / body.naturalHeight;
        const anchor = custom ? .5 : (striking ? [.50, .49, .49, .49]
          : travel < 0 ? [.52, .51, .54, .52] : [.51, .50, .48, .50])[frame];
        ctx.drawImage(body, -width * anchor, -height * .92 + size * .14, width, height);
      } else {
        oval(0, -size * .19, size * .17, size * .26, '#d57747');
        oval(0, -size * .46, size * .13, size * .14, '#f3d9b6');
      }
    }
    ctx.restore();
  }

  function paintStrike(attack, p, aim, size) {
    const { age, side } = attack;
    const windup = Math.min(1, age / attackTiming.impact);
    const recovery = Math.max(0, (age - attackTiming.impact) / (attackTiming.duration - attackTiming.impact));
    const gripX = p.x + side * size * .15;
    const gripY = p.y - size * .43;
    const dx = aim.x - gripX;
    const dy = aim.y - gripY;
    const angle = Math.atan2(dy, dx) - side * 1.10 * (1 - windup ** 1.6) + side * .83 * Math.sin(recovery * Math.PI / 2);
    const reach = Math.max(size * .36, Math.hypot(dx, dy));
    const extension = size * .44 + (reach - size * .44) * (1 - (1 - windup) ** 2) * (1 - recovery * .58);
    const blade = size * .25;
    ctx.save();
    ctx.translate(gripX, gripY);
    ctx.rotate(angle);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#54311c';
    ctx.lineWidth = Math.max(2, size * .045);
    ctx.beginPath();
    ctx.moveTo(-size * .14, 0);
    ctx.lineTo(extension - blade * .7, 0);
    ctx.stroke();
    ctx.strokeStyle = '#e5b573';
    ctx.lineWidth = Math.max(1, size * .022);
    ctx.stroke();
    const grain = ctx.createLinearGradient(0, -blade * .22, 0, blade * .22);
    grain.addColorStop(0, '#f4daa1');
    grain.addColorStop(.52, '#bc7c3d');
    grain.addColorStop(1, '#774723');
    ctx.fillStyle = grain;
    ctx.beginPath();
    ctx.moveTo(extension - blade, 0);
    ctx.quadraticCurveTo(extension - blade * .6, -blade * .26, extension - blade * .16, -blade * .25);
    ctx.quadraticCurveTo(extension, -blade * .23, extension, 0);
    ctx.quadraticCurveTo(extension, blade * .23, extension - blade * .16, blade * .25);
    ctx.quadraticCurveTo(extension - blade * .6, blade * .26, extension - blade, 0);
    ctx.fill();
    ctx.restore();
  }

  return function draw(run, cover) {
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cover && ready(backdrop)) {
      const ratio = Math.max(w / backdrop.naturalWidth, h / backdrop.naturalHeight);
      const bw = backdrop.naturalWidth * ratio;
      const bh = backdrop.naturalHeight * ratio;
      ctx.drawImage(backdrop, (w - bw) / 2, (h - bh) / 2, bw, bh);
      if (ready(cast.hero[0])) rider(w * .54, h * .38, w * .25, -.1, 1, 0, false, true, 0);
      else if (ready(atlas[0])) puppet(w * .54, h * .38, w * .33, 0, -.14, true, 0);
      return;
    }
    const { scale, depth, playerY, verticalScale, project } = camera(w, h, run.z);
    const far = run.z + depth + 5;
    const near = run.z - depth * .45;
    if (!paintTerrain(ctx, run, w, h, playerY, verticalScale)) {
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
    }
    if (run.level.length < far) {
      const { center, width } = channel(run.level.length, run.level);
      const p = project(center - width, run.level.length);
      const tile = width * scale / 8;
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 ? '#f0d892' : '#203831';
        ctx.fillRect(p.x + i * tile, p.y - 4, tile + .3, 5);
        ctx.fillStyle = i % 2 ? '#203831' : '#f0d892';
        ctx.fillRect(p.x + i * tile, p.y + 1, tile + .3, 5);
      }
    }
    const ticks = Math.floor(run.time * 10);
    const actors = [...run.people, run].sort((a,b) => b.z - a.z);
    for (const actor of actors) {
      const p = project(actor.x, actor.z);
      if (p.y < -100 || p.y > h + 100) continue;
      if (actor === run) {
        const attack = run.attack;
        const aim = attack && project(attack.x, attack.z);
        const relative = attack && Math.abs(Math.atan2(attack.x - run.x, attack.z - run.z) - attack.heading);
        const turn = relative && Math.min(relative, 2 * Math.PI - relative);
        const frame = attack ? (attack.age < .045 || turn < .32 ? 0 : turn < 1.04 ? 1 : turn < 2.1 ? 2 : 3)
          : run.swing > 0 ? (run.swing > .17 ? 1 : Math.abs(run.heading) > .14 ? 2 : 0)
          : Math.abs(run.heading) > .19 ? 2 : 0;
        const mirror = attack ? attack.side < 0 : frame === 2 ? run.heading < 0
          : run.swing ? (run.windupSide < 0) === (run.strokeDirection > 0) : false;
        for (let i = 0; i < 3; i++) {
          ripple(p.x - run.vx * i * 1.5, p.y + Math.sign(run.speed) * (12 + i * 9),
            15 + i * 5, (.45 - i * .11) * Math.min(1, Math.abs(run.speed) / 2));
        }
        rider(p.x, p.y, scale * 2.35, run.heading, 1, frame, mirror, true, 0, !run.wet, Boolean(attack));
        if (attack && !run.wet) paintStrike(attack, p, aim, scale * 2.35);
      } else if (actor.fallen) {
        const splash = project(actor.x + actor.direction * Math.min(.95, actor.splash * 2.8), actor.z);
        if (actor.splash < .8) ripple(splash.x, splash.y, 7 + actor.splash * 41, 1 - actor.splash);
        rider(p.x, p.y, scale * 1.85, actor.heading, actor.travel, 0, false, false, actor.color, false);
      } else {
        const beat = (ticks + Math.floor(actor.phase * 4)) % 12;
        const turn = Math.abs(actor.heading);
        const frame = actor.travel < 0 && turn > .52 ? 3 : turn > .21 ? 2 : beat < 6 ? 1 : 0;
        const mirror = frame >= 2 ? actor.heading < 0 : beat >= 6;
        ripple(p.x, p.y + actor.travel * 12, scale * .64, .22);
        if (canHit(run, actor)) ripple(p.x, p.y + 2, scale * .85, .68);
        rider(p.x, p.y, scale * 1.85, actor.heading, actor.travel, frame, mirror, false, actor.color, true, false, actor.kind, beat < 6 ? .6 : -.6);
      }
    }
    const p = project(run.x, run.z);
    if (run.swing && !run.wet && !run.attack) {
      const age = 1 - run.swing / .32;
      ripple(p.x + run.windupSide * scale * .76, p.y + run.strokeDirection * age * scale * .5,
        scale * (.12 + age * .43), (1 - age) * .63);
    }
    if (run.wet) ripple(p.x, p.y, 12 + (1.15 - run.wet) * 27, run.wet * .75);
    if (cover) {
      const title = project(0, run.z + depth * .46);
      ctx.font = '800 ' + Math.round(w * .068) + 'px Georgia';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff1c6';
      ctx.fillText(run.level.name.toUpperCase(), w / 2, title.y);
    }
  };
}
