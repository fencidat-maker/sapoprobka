import { channel } from './model.mjs?v=22';
import { autumnMapLength, autumnMapStart, autumnWidth } from './autumn.mjs?v=22';

export const autumnPlate = new Image();
autumnPlate.src = new URL('./autumn-river-wide-hd.jpg', import.meta.url);
const foliage = new Image();
foliage.src = new URL('./autumn-foliage.png', import.meta.url);
const hash = n => Math.sin(n * 91.73 + 6.1) * 43758 % 1 + 1;

export async function prepareTerrain(progress) {
  await Promise.all([autumnPlate.decode().then(progress), foliage.decode().then(progress)]);
}

function paintWater(ctx, run, w, h, playerY, verticalScale, scale, near, far) {
  const x = (z, cross) => {
    const { center, width } = channel(z, run.level);
    return w / 2 + (center + width * cross) * scale;
  };
  const y = z => playerY - (z - run.z) * verticalScale;
  ctx.save();
  ctx.beginPath();
  const segments = 72;
  for (let i = 0; i <= 2 * segments + 1; i++) {
    const left = i <= segments;
    const t = left ? i / segments : (2 * segments + 1 - i) / segments;
    const z = near + (far - near) * t;
    ctx.lineTo(x(z, left ? -.96 : .96), y(z));
  }
  ctx.closePath();
  ctx.clip();
  const time = run.time;
  const lightX = w * (.64 + .14 * Math.sin(time * .28));
  const lightY = h * (.34 + .075 * Math.sin(time * .33));
  const sunlight = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, w * .62);
  sunlight.addColorStop(0, 'rgba(255,215,132,.13)');
  sunlight.addColorStop(1, 'rgba(255,215,132,0)');
  ctx.fillStyle = sunlight;
  ctx.fillRect(0, 0, w, h);
  for (let i = Math.floor(near + time * .48); i <= far + time * .48 + 1; i++) {
    const z = i - time * .48;
    // Use fixed travel cells so glints remain coherent while the camera scrolls.
    const cross = (hash(i + 9) - 1) * .83;
    const px = x(z, cross);
    const py = y(z);
    const shimmer = .5 + .5 * Math.sin(time * 2.1 + i * 2.1);
    ctx.strokeStyle = 'rgba(222,248,213,' + (.046 + .15 * shimmer) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px - scale * .24, py + 1);
    ctx.quadraticCurveTo(px, py - 2, px + scale * (.19 + .28 * shimmer), py);
    ctx.stroke();
  }
  ctx.restore();
}

export function paintWaterline(ctx, run, w, playerY, verticalScale, scale, near, far) {
  const time = run.time;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const drift = time * .38 + (side + 1) * .5;
    for (let i = Math.floor((near + drift) / 1.14) - 1; i <= (far + drift) / 1.14 + 1; i++) {
      const start = i * 1.14 - drift;
      const extent = .33 + .26 * (hash(i + 37 * side) / 2);
      const visibility = .19 + .18 * (.5 + .5 * Math.sin(start * 1.2 + time * 1.7 + side));
      ctx.beginPath();
      for (let n = 0; n <= 6; n++) {
        const z = start + extent * n / 6;
        const { center, width } = channel(z, run.level);
        const ripple = .029 * Math.sin(z * 9.2 + time * 2.1 + side)
          + .014 * Math.sin(z * 18.1 - time * 1.24);
        const x = w / 2 + (center + side * (width - .043 + ripple)) * scale;
        const y = playerY - (z - run.z) * verticalScale;
        if (n === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(170,227,206,.10)';
      ctx.lineWidth = Math.max(1.7, scale * .095);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(228,253,224,' + visibility + ')';
      ctx.lineWidth = Math.max(.8, scale * .057);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintFoliage(ctx, run, w, playerY, verticalScale, scale, near, far) {
  if (!foliage.naturalWidth) return;
  for (let i = Math.floor(near / 4.3); i <= far / 4.3; i++) {
    const z = i * 4.3 + (hash(i + 11) - 1) * .8;
    const { center, width } = channel(z, run.level);
    const side = i % 2 ? 1 : -1;
    const type = Math.abs(i % 6);
    const x = w / 2 + (center + side * (width + (type < 3 ? 1.18 : .30))) * scale;
    const y = playerY - (z - run.z) * verticalScale * (type < 3 ? 1.065 : 1.018);
    const size = scale * (type < 3 ? 2.85 : 1.32);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(run.time * (type < 3 ? 1.06 : 1.85) + i * 1.8) * (type < 3 ? .045 : .090));
    ctx.drawImage(foliage, type * 192, 0, 192, 192, -size / 2, -size * .85, size, size);
    ctx.restore();
  }
}

export function paintTerrain(ctx, run, w, h, playerY, verticalScale, scale) {
  if (!run.level.autumn || !autumnPlate.naturalWidth) return false;
  const near = run.z + (playerY - h) / verticalScale;
  const far = run.z + playerY / verticalScale;
  const low = Math.floor((near - autumnMapStart) / autumnMapLength);
  const high = Math.floor((far - autumnMapStart) / autumnMapLength);
  const length = autumnMapLength * verticalScale;
  // The supplied plate has a black generator margin at its top. Sample only
  // the photographic portion so the finish never reveals that margin.
  const sourceTop = Math.round(autumnPlate.naturalHeight * .225);
  const sourceSpan = autumnPlate.naturalHeight - sourceTop;
  const mapWidth = autumnWidth * scale;
  const mapLeft = (w - mapWidth) / 2;
  for (let index = low; index <= high; index++) {
    const z = autumnMapStart + (index + 1) * autumnMapLength;
    const top = playerY - (z - run.z) * verticalScale;
    // Sample only the visible strip instead of submitting the entire tall map.
    const visibleTop = Math.max(0, top);
    const visibleBottom = Math.min(h, top + length);
    const visibleHeight = visibleBottom - visibleTop;
    if (visibleHeight <= 0) continue;
    const sourceHeight = visibleHeight / length * sourceSpan;
    const sourceY = sourceTop + (index % 2 ? top + length - visibleBottom : visibleTop - top)
      / length * sourceSpan;
    ctx.save();
    if (index % 2) {
      ctx.translate(0, visibleBottom);
      ctx.scale(1, -1);
    }
    ctx.drawImage(autumnPlate, 0, sourceY, autumnPlate.naturalWidth, sourceHeight,
      mapLeft, index % 2 ? 0 : visibleTop, mapWidth, visibleHeight + .5);
    ctx.restore();
  }
  paintWater(ctx, run, w, h, playerY, verticalScale, scale, near, far);
  paintFoliage(ctx, run, w, playerY, verticalScale, scale, near, far);
  paintWaterline(ctx, run, w, playerY, verticalScale, scale, near, far);
  return true;
}
