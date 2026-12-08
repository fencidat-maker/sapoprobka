import { channel, levels } from './model.mjs';

const plate = new Image();
plate.src = new URL('./surin-terrain.jpg', import.meta.url);

const pixelsPerUnit = 22;
const farEdge = 145;
const nearEdge = -35;
const worldWidth = 15;
const stretch = 32;
let terrain;

function buildTerrain(level) {
  const tile = document.createElement('canvas');
  tile.width = pixelsPerUnit * worldWidth;
  tile.height = (farEdge - nearEdge) * pixelsPerUnit;
  const ctx = tile.getContext('2d', { alpha: false });
  const imageWidth = plate.naturalWidth;
  const imageHeight = plate.naturalHeight;
  for (let y = 0; y < tile.height; y++) {
    const z = farEdge - (y + .5) / pixelsPerUnit;
    const { center, width } = channel(z, level);
    // Map the photographed waterline to the model's bank on both sides.
    const left = Math.round((worldWidth / 2 + center - width) * pixelsPerUnit);
    const right = Math.round((worldWidth / 2 + center + width) * pixelsPerUnit);
    const cycle = ((z / stretch % 2) + 2) % 2;
    const t = cycle <= 1 ? 1 - cycle : cycle - 1;
    const sourceY = (imageHeight - 2) * t;
    const leftCut = imageWidth * .224;
    const rightCut = imageWidth * .773;
    const waterWidth = rightCut - leftCut;
    const sourcePerPixel = waterWidth / (right - left);
    const leftSpan = Math.min(leftCut, left * sourcePerPixel);
    const rightSpan = Math.min(imageWidth - rightCut, (tile.width - right) * sourcePerPixel);
    ctx.drawImage(plate, leftCut - leftSpan, sourceY, leftSpan, 1, 0, y, left, 1);
    ctx.drawImage(plate, leftCut, sourceY, waterWidth, 1, left, y, right - left, 1);
    ctx.drawImage(plate, rightCut, sourceY, rightSpan, 1, right, y, tile.width - right, 1);
    if (t > .467 && t < .534) {
      // Keep the water scale unchanged when moving the wooden dock onto the bank.
      const patchLeft = imageWidth * .592;
      const patchX = left + (patchLeft - leftCut) / sourcePerPixel;
      const fade = Math.min(1, (t - .467) / .010, (.534 - t) / .010);
      const above = imageHeight * .465;
      const below = imageHeight * .536;
      const mix = (t - .467) / (.534 - .467);
      ctx.globalAlpha = fade;
      ctx.drawImage(plate, patchLeft, above, rightCut - patchLeft, 1, patchX, y, right - patchX, 1);
      ctx.globalAlpha = fade * mix;
      ctx.drawImage(plate, patchLeft, below, rightCut - patchLeft, 1, patchX, y, right - patchX, 1);
      ctx.globalAlpha = 1;
    }
    if (t > .477 && t < .525) {
      const dockWidth = Math.min(tile.width - right, 1.34 * pixelsPerUnit);
      ctx.drawImage(plate, imageWidth * .602, sourceY, imageWidth * .21, 1,
        right - .26 * pixelsPerUnit, y, dockWidth, 1);
    }
  }
  return tile;
}

export function paintTerrain(ctx, run, w, h, playerY, verticalScale) {
  if (run.level !== levels[0] || !plate.complete || !plate.naturalWidth) return false;
  terrain ??= buildTerrain(run.level);
  const top = playerY - (farEdge - run.z) * verticalScale;
  const bottom = top + (farEdge - nearEdge) * verticalScale;
  ctx.fillStyle = '#344b34';
  ctx.fillRect(0, 0, w, h);
  const start = Math.max(0, top);
  const end = Math.min(h, bottom);
  if (end > start) {
    const ratio = pixelsPerUnit / verticalScale;
    ctx.drawImage(terrain, 0, (start - top) * ratio, terrain.width, (end - start) * ratio,
      0, start, w, end - start);
  }
  return true;
}
