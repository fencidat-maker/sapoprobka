import { channel } from './model.mjs';
import { paintTerrain } from './terrain.mjs';
const backdrop = new Image();
backdrop.src = new URL('./river.jpg', import.meta.url);
const atlas = Array.from({ length: 4 }, (_, n) => {
  const img = new Image();
  img.src = new URL('./pose-' + n + '.png', import.meta.url);
  return img;
});
const colors = ['#d57747', '#edb753', '#b5c78b', '#a8abc7'];
const ready = img => img.complete && img.naturalWidth;
const hash = n => ((Math.sin(n * 127.1 + 8.3) * 43758.5453) % 1 + 1) % 1;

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

  return function draw(run, cover) {
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cover && ready(backdrop)) {
      const ratio = Math.max(w / backdrop.naturalWidth, h / backdrop.naturalHeight);
      const bw = backdrop.naturalWidth * ratio;
      const bh = backdrop.naturalHeight * ratio;
      ctx.drawImage(backdrop, (w - bw) / 2, (h - bh) / 2, bw, bh);
      if (ready(atlas[0])) puppet(w * .54, h * .38, w * .33, 0, -.14, true, 0);
      return;
    }
    const scale = w / 15;
    const depth = Math.max(12, h * .72 / scale);
    const playerY = h * .77;
    const project = (x, z) => ({ x: w / 2 + x * scale, y: playerY - (z - run.z) * h * .72 / depth });
    const far = run.z + depth + 5;
    const near = run.z - depth * .45;
    if (!paintTerrain(ctx, run, w, h, playerY, h * .72 / depth)) {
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
    for (const npc of [...run.people].sort((a,b) => b.z - a.z)) {
      const p = project(npc.x, npc.z);
      if (p.y < -100 || p.y > h + 100) continue;
      const size = scale * 1.85;
      if (npc.fallen) {
        const splash = project(npc.x + npc.direction * Math.min(.95, npc.splash * 2.8), npc.z);
        if (npc.splash < .8) ripple(splash.x, splash.y, 7 + npc.splash * 41, 1 - npc.splash);
        puppet(p.x, p.y, size, 3, .25, false, npc.color);
      } else {
        ripple(p.x, p.y + 12, scale * .64, .31);
        puppet(p.x, p.y, size, Number((ticks + npc.color) % 11 < 3), Math.sin(ticks / 4 + npc.phase) * .14, false, npc.color);
      }
    }
    const p = project(run.x, run.z);
    const phase = run.wet ? 3 : run.swing > .23 ? 1 : run.swing > 0 ? 2 : 0;
    for (let i = 0; i < 3; i++) ripple(p.x - run.vx * i * 1.5, p.y + 12 + i * 9, 15 + i * 5, (.45 - i * .11) * Math.min(1, Math.abs(run.speed) / 2));
    puppet(p.x, p.y, scale * 2.35, phase, run.heading, true, 0, phase === 2 ? run.windupSide > 0 : run.windupSide < 0);
    if (run.swing && !run.wet) {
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
