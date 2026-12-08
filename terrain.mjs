import { channel, levels } from './model.mjs?v=4';

const plate = new Image();
plate.src = new URL('./surin-terrain-hd.jpg', import.meta.url);

const pixelsPerUnit = 96;
const tileSpan = 12;
const worldWidth = 15;
const stretch = 31;
const terrain = new Map();
const shoreLeft = [.390, .367, .394, .420, .399];
const shoreRight = [.618, .619, .615, .646, .620];

function sampleShore(points, t) {
  const p = t * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(p));
  return points[i] + (points[i + 1] - points[i]) * (p - i);
}

function buildTile(level, index) {
  const tile = document.createElement('canvas');
  tile.width = pixelsPerUnit * worldWidth;
  tile.height = pixelsPerUnit * tileSpan;
  const ctx = tile.getContext('2d', { alpha: false });
  const imageWidth = plate.naturalWidth;
  const imageHeight = plate.naturalHeight;
  ctx.fillStyle = '#294739';
  ctx.fillRect(0, 0, tile.width, tile.height);
  for (let y = 0; y < tile.height; y++) {
    const z = (index + 1) * tileSpan - (y + .5) / pixelsPerUnit;
    const { center, width } = channel(z, level);
    // Keep the photographed waterline on the collision geometry.
    const left = Math.round((worldWidth / 2 + center - width) * pixelsPerUnit);
    const right = Math.round((worldWidth / 2 + center + width) * pixelsPerUnit);
    const cycle = ((z / stretch % 2) + 2) % 2;
    const t = cycle <= 1 ? 1 - cycle : cycle - 1;
    const sourceY = (imageHeight - 2) * t;
    const leftCut = imageWidth * sampleShore(shoreLeft, t);
    const rightCut = imageWidth * sampleShore(shoreRight, t);
    const waterWidth = rightCut - leftCut;
    const sourcePerPixel = 1.35 * imageWidth / tile.width;
    const leftSpan = Math.min(leftCut, left * sourcePerPixel);
    const rightSpan = Math.min(imageWidth - rightCut, (tile.width - right) * sourcePerPixel);
    ctx.drawImage(plate, leftCut - leftSpan, sourceY, leftSpan, 1, 0, y, left, 1);
    ctx.drawImage(plate, leftCut, sourceY, waterWidth, 1, left, y, right - left, 1);
    ctx.drawImage(plate, rightCut, sourceY, rightSpan, 1, right, y, tile.width - right, 1);
  }
  return tile;
}

export function paintTerrain(ctx, run, w, h, playerY, verticalScale) {
  if (run.level !== levels[0] || !plate.complete || !plate.naturalWidth) return false;
  const low = Math.floor((run.z + (playerY - h) / verticalScale) / tileSpan);
  const high = Math.floor((run.z + playerY / verticalScale) / tileSpan);
  for (const index of terrain.keys()) {
    if (index < low - 1 || index > high + 1) terrain.delete(index);
  }
  for (let index = low; index <= high; index++) {
    if (!terrain.has(index)) terrain.set(index, buildTile(run.level, index));
    const top = playerY - ((index + 1) * tileSpan - run.z) * verticalScale;
    ctx.drawImage(terrain.get(index), 0, top, w, tileSpan * verticalScale + .5);
  }
  return true;
}
