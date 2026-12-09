export const originalWidth = 15;
export const autumnWidth = 17;
export const autumnMapLength = 15 * 4128 / 1024;
export const autumnMapStart = -5.8;

// Pixel landmarks on a 409 × 1650 copy of the supplied map, top to bottom.
const shores = [
  [0,76,210], [80,119,266], [160,150,293], [235,176,302],
  [310,211,329], [365,209,329], [430,161,301], [490,107,249],
  [540,78,219], [610,87,229], [690,96,216], [750,98,220],
  [810,126,262], [875,180,329], [930,203,356], [990,181,345],
  [1050,156,306], [1110,148,280], [1170,129,263], [1230,86,229],
  [1290,52,198], [1340,49,203], [1400,99,246], [1470,157,279],
  [1535,175,288], [1600,181,305], [1650,193,325]
];

export function autumnMapPosition(z) {
  const phase = ((z - autumnMapStart) % (2 * autumnMapLength) + 2 * autumnMapLength) % (2 * autumnMapLength);
  return phase <= autumnMapLength ? phase : 2 * autumnMapLength - phase;
}

export function autumnShoreAt(y) {
  let index = 1;
  while (index < shores.length - 1 && y > shores[index][0]) index++;
  const [start, left, right] = shores[index - 1];
  const [end, nextLeft, nextRight] = shores[index];
  const t = (y - start) / (end - start);
  const a = left + (nextLeft - left) * t;
  const b = right + (nextRight - right) * t;
  return [a / 409, b / 409];
}

export function autumnChannel(z) {
  const [a, b] = autumnShoreAt((1 - autumnMapPosition(z) / autumnMapLength) * 1650);
  return { center: ((a + b) / 2 - .5) * originalWidth, width: (b - a) * originalWidth * .625 };
}
