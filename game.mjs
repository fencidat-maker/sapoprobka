import { frameMonitor } from './performance.mjs?v=22';
import { snapshot, interpolate } from './motion.mjs?v=22';
import { boards, levels, newRun, step } from './model.mjs?v=22';
import { courseWidth, makeRenderer, pickNPC, preloadGraphics } from './render.mjs?v=22';

const $ = id => document.getElementById(id);
const draw = makeRenderer($('river'));
const telegram = window.Telegram?.WebApp;
telegram?.ready();
telegram?.expand();
telegram?.disableVerticalSwipes?.();
const storage = 'sapoprobka-v1';
const defaults = { wallet: 0, boards: [0], levels: [0], board: 0, level: 0, best: {}, sound: true };
let profile = { ...defaults };
try {
  profile = { ...defaults, ...JSON.parse(localStorage.getItem(storage)) };
} catch {}
if (profile.autumnRecord !== true) {
  delete profile.best[0];
  profile.autumnRecord = true;
}
function save() {
  try { localStorage.setItem(storage, JSON.stringify(profile)); } catch {}
}
const effects = {};
for (const name of ['paddle', 'hit', 'fall', 'shield', 'finish', 'music']) {
  effects[name] = new Audio(new URL('./' + name + '.wav', import.meta.url));
  effects[name].volume = name === 'music' ? .29 : .56;
}
effects.music.loop = true;
let audioContext;
const soundBuffers = new Map();
const lastSoundAt = new Map();
async function prepareSounds() {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  if (!AudioEngine) return;
  try { audioContext = new AudioEngine(); } catch { return; }
  await Promise.all(['paddle', 'hit', 'fall', 'shield', 'finish'].map(async name => {
    try {
      const response = await fetch(effects[name].src);
      if (!response.ok) return;
      soundBuffers.set(name, await audioContext.decodeAudioData(await response.arrayBuffer()));
    } catch { /* HTML audio remains the fallback. */ }
  }));
}
const soundsReady = prepareSounds();
function play(name) {
  if (!profile.sound) return;
  const now = performance.now();
  const minGap = name === 'paddle' ? 95 : 0;
  if (minGap && now - (lastSoundAt.get(name) || -Infinity) < minGap) return;
  lastSoundAt.set(name, now);
  if (soundBuffers.has(name)) {
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    const source = audioContext.createBufferSource();
    const volume = audioContext.createGain();
    source.buffer = soundBuffers.get(name);
    volume.gain.value = .56;
    source.connect(volume).connect(audioContext.destination);
    source.onended = () => { source.disconnect(); volume.disconnect(); };
    source.start();
    return;
  }
  const sound = effects[name];
  if (name !== 'music') sound.currentTime = 0;
  sound.play().catch(() => {});
}
function updateSound() {
  $('sound').textContent = profile.sound ? '♫' : '♪';
  $('sound').setAttribute('aria-pressed', profile.sound);
  $('sound').setAttribute('aria-label', profile.sound ? 'Выключить звук' : 'Включить звук');
}
$('sound').onclick = () => {
  profile.sound = !profile.sound;
  if (!profile.sound) Object.values(effects).forEach(effect => effect.pause());
  else if (mode === 'run') play('music');
  save();
  updateSound();
};
updateSound();

let previousPose;
let mode = 'loading';
let run = newRun(levels[profile.level], boards[profile.board]);
let toastUntil = 0;
const pointer = new Map();
const strokes = [];
const targets = [];
function clearInput() {
  pointer.clear();
  strokes.length = 0;
  targets.length = 0;
}
function setMode(next) {
  clearInput();
  mode = next;
  previousPose = undefined;
  const running = next === 'run';
  $('panel').hidden = running;
  $('dock').hidden = !running;
  $('hud').hidden = !['run','pause'].includes(next);
  $('toast').textContent = '';
  if (!running) effects.music.pause();
}
function renderPanel(html, focus = true) {
  const panel = $('panel');
  panel.innerHTML = html;
  panel.scrollTop = 0;
  if (focus) $('heading').focus({ preventScroll: true });
}
const buttons = (main, second) => '<div class="actions"><button id="main-action" class="primary">' + main + '</button>' +
  (second ? '<button id="alt-action">' + second + '</button>' : '') + '</div>';
function home(focus = true) {
  setMode('home');
  run = newRun(levels[profile.level], boards[profile.board]);
  const best = profile.best[profile.level];
  renderPanel('<p class="eyebrow">' + run.level.time + ' · Нижегородская область</p>' +
    '<h1 id="heading" tabindex="-1">' + run.level.name + '</h1>' +
    '<p>Греби вдоль берега и уступай встречным сапам.</p>' +
    buttons('На воду', 'Причал · ' + profile.wallet) +
    '<p class="instructions">Свайп вниз — вперёд, вверх — назад и разворот. Тап по NPC рядом — удар.' + (best ? ' · Рекорд ' + best.score : '') + '</p>', focus);
  $('main-action').onclick = start;
  $('alt-action').onclick = shop;
}
function start() {
  run = newRun(levels[profile.level], boards[profile.board]);
  setMode('run');
  $('pause').focus({ preventScroll: true });
  effects.music.currentTime = 0;
  play('music');
}
function shop() {
  setMode('shop');
  const catalog = (key, list, selected) => '<div class="catalog">' + list.map((item, index) => {
    const owned = profile[key].includes(index);
    return '<button class="item" data-key="' + key + '" data-index="' + index + '" aria-pressed="' +
      (profile[selected] === index) + '"' + (!owned && profile.wallet < item.cost ? ' disabled' : '') +
      '><span>' + item.name + '<small>' + (item.info || item.time) + '</small></span><b>' +
      (profile[selected] === index ? 'Выбрано' : owned ? 'Выбрать' : item.cost + ' очков') + '</b></button>';
  }).join('') + '</div>';
  renderPanel('<p class="eyebrow">На счету ' + profile.wallet + ' очков</p><h1 id="heading" tabindex="-1">Причал</h1>' +
    '<h2 class="shop-title">Маршруты</h2>' + catalog('levels', levels, 'level') +
    '<h2 class="shop-title">Сапы</h2>' + catalog('boards', boards, 'board') + buttons('К старту'));
  $('main-action').onclick = () => home();
  document.querySelectorAll('.item').forEach(button => button.onclick = () => {
    const { key } = button.dataset;
    const n = Number(button.dataset.index);
    const entries = key === 'levels' ? levels : boards;
    if (!profile[key].includes(n)) {
      if (profile.wallet < entries[n].cost) return;
      profile.wallet -= entries[n].cost;
      profile[key] = [...profile[key], n];
    }
    profile[key === 'levels' ? 'level' : 'board'] = n;
    save();
    shop();
  });
}
function pause() {
  if (mode !== 'run') return;
  setMode('pause');
  renderPanel('<h1 id="heading" tabindex="-1">Пауза</h1>' + buttons('Продолжить', 'К старту'));
  $('main-action').onclick = resume;
  $('alt-action').onclick = () => home();
}
function resume() {
  setMode('run');
  $('pause').focus({ preventScroll: true });
  play('music');
}
$('pause').onclick = pause;
const timer = time => [Math.floor(time / 60), Math.floor(time % 60)].map(n => String(n).padStart(2, '0')).join(':');
function finish() {
  setMode('finish');
  profile.wallet += run.points;
  const best = profile.best[profile.level];
  if (!best || run.points > best.score || (run.points === best.score && run.time < best.time)) {
    profile.best[profile.level] = { score: run.points, time: run.time };
  }
  save();
  renderPanel('<p class="eyebrow">' + run.level.name + ' · ' + timer(run.time) + '</p>' +
    '<h1 id="heading" tabindex="-1">Финиш!</h1><p><strong>' + run.points + ' очков</strong> · бонус за скорость ' +
    run.bonus + '<br>Лучшее комбо ×' + run.bestCombo + ' · падений ' + run.falls + '</p>' +
    buttons('Ещё заезд', 'Причал · ' + profile.wallet));
  $('main-action').onclick = start;
  $('alt-action').onclick = shop;
}

const keys = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
addEventListener('keydown', event => {
  if (event.code === 'Escape' && mode === 'run') pause();
  else if (event.code === 'Escape' && mode === 'pause') resume();
  if (mode !== 'run' || !keys[event.code]) return;
  event.preventDefault();
  if (!event.repeat) strokes.push({ side: keys[event.code], direction: event.shiftKey ? -1 : 1 });
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
telegram?.onEvent?.('deactivated', pause);
const river = $('river');
river.addEventListener('pointerdown', event => {
  if (event.button !== 0 || mode !== 'run') return;
  const rect = river.getBoundingClientRect();
  const boardX = rect.left + rect.width * (.5 + run.x / courseWidth(run.level));
  river.setPointerCapture(event.pointerId);
  pointer.set(event.pointerId, { x: event.clientX, y: event.clientY, side: event.clientX < boardX ? -1 : 1 });
});
river.addEventListener('pointerup', event => {
  const start = pointer.get(event.pointerId);
  pointer.delete(event.pointerId);
  if (mode !== 'run' || !start) return;
  const dy = event.clientY - start.y;
  const dx = event.clientX - start.x;
  if (Math.abs(dy) >= 26 && Math.abs(dy) >= Math.abs(dx) * 1.25) {
    // Keep the original forward gesture. Only the reverse stroke (upward)
    // receives the new low-translation / high-pivot balance in model.mjs.
    strokes.push({ side: start.side, direction: Math.sign(dy) });
  } else if (Math.hypot(dx, dy) < 12) {
    const rect = river.getBoundingClientRect();
    const target = pickNPC(run, rect.width, rect.height, event.clientX - rect.left, event.clientY - rect.top);
    if (target) targets.push(target);
  }
});
for (const event of ['pointercancel','lostpointercapture']) {
  river.addEventListener(event, e => pointer.delete(e.pointerId));
}
river.addEventListener('contextmenu', event => event.preventDefault());

const monitor = frameMonitor();
const renderPose = { people: [] };
let nextHud = 0;
const setText = (id, value) => { const el=$(id); if (el.textContent !== value) el.textContent=value; };
let previous = 0;
let remainder = 0;
// 60 Hz is enough for the board physics and leaves the iPhone main thread
// headroom for Canvas compositing and audio during rapid paddle strokes.
const tick = 1 / 60;
function frame(now) {
  const started = performance.now();
  const dt = Math.min(.075, (now - (previous || now)) / 1000);
  previous = now;
  if (mode === 'run') {
    remainder += dt;
    while (remainder >= tick && !run.done) {
      remainder -= tick;
      previousPose = snapshot(run, previousPose);
      step(run, tick, strokes.shift(), targets.shift());
      for (const event of run.events) {
        if (effects[event.type]) play(event.type);
        if (event.label) {
          $('toast').textContent = event.label;
          toastUntil = run.time + 1;
          if (profile.sound && event.type !== 'reach') telegram?.HapticFeedback?.impactOccurred(event.type === 'fall' ? 'medium' : 'light');
        }
      }
    }
    if (run.time >= toastUntil) setText('toast', '');
    setText('clock', timer(run.time));
    setText('score', run.points + (run.board.shield ? ' · Защита ' + run.shield : ''));
    if (now >= nextHud) {
      $('distance').value = 100 * Math.max(0, run.z) / run.level.length;
      nextHud = now + 100;
    }
    if (run.done) finish();
  } else remainder = 0;
  draw(mode === 'run' ? interpolate(previousPose, run, remainder / tick, renderPose) : run, mode === 'home' || mode === 'shop');
  monitor(now, started);
  requestAnimationFrame(frame);
}
const progress = $('loading-progress');
$('loading-retry').onclick = () => location.reload();
preloadGraphics( (loaded, total) => {
  progress.max = total;
  progress.value = loaded;
  if (loaded === total - 1) $('loading-status').textContent = 'Готовим реку';
}).then(() => {
  home(false);
  $('loading').hidden = true;
  requestAnimationFrame(frame);
}).catch(() => {
  $('loading-status').textContent = 'Не удалось загрузить графику';
  $('loading-retry').hidden = false;
});
