import { boards, levels, newRun, step } from './model.mjs';
import { makeRenderer } from './render.mjs';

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
function save() {
  try { localStorage.setItem(storage, JSON.stringify(profile)); } catch {}
}
const effects = {};
for (const name of ['paddle', 'hit', 'fall', 'shield', 'finish', 'music']) {
  effects[name] = new Audio(new URL('./' + name + '.wav', import.meta.url));
  effects[name].volume = name === 'music' ? .29 : .56;
}
effects.music.loop = true;
function play(name) {
  if (!profile.sound) return;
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

let mode = 'home';
let run = newRun(levels[profile.level], boards[profile.board]);
let toastUntil = 0;
const held = new Set();
const pointer = new Map();
let queuedPaddle = false;
function clearInput() {
  pointer.clear();
  held.clear();
  queuedPaddle = false;
  document.querySelectorAll('.held').forEach(button => button.classList.remove('held'));
}
function setMode(next) {
  clearInput();
  mode = next;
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
    '<p>Туристы перегородили русло. Найди проход или расчисти его веслом.</p>' +
    buttons('На воду', 'Причал · ' + profile.wallet) +
    '<p class="instructions">← → поворот · Пробел — взмах' + (best ? ' · Рекорд ' + best.score : '') + '</p>', focus);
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

const keys = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'paddle' };
addEventListener('keydown', event => {
  if (event.code === 'Escape' && mode === 'run') pause();
  else if (event.code === 'Escape' && mode === 'pause') resume();
  if (mode !== 'run' || !keys[event.code]) return;
  event.preventDefault();
  held.add(event.code);
  if (event.code === 'Space' && !event.repeat) queuedPaddle = true;
});
addEventListener('keyup', event => held.delete(event.code));
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
telegram?.onEvent?.('deactivated', pause);
for (const control of ['left','right','paddle']) {
  const button = $(control);
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || mode !== 'run') return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pointer.set(event.pointerId, control);
    button.classList.add('held');
    if (control === 'paddle') queuedPaddle = true;
  });
  const release = event => {
    pointer.delete(event.pointerId);
    if (![...pointer.values()].includes(control)) button.classList.remove('held');
  };
  for (const event of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(event, release);
  button.addEventListener('contextmenu', event => event.preventDefault());
}

let previous = 0;
let remainder = 0;
const tick = 1 / 120;
function frame(now) {
  const dt = Math.min(.075, (now - (previous || now)) / 1000);
  previous = now;
  if (mode === 'run') {
    remainder += dt;
    const controls = new Set([...pointer.values(), ...Array.from(held, key => keys[key])]);
    while (remainder >= tick && !run.done) {
      remainder -= tick;
      step(run, tick, Number(controls.has('right')) - Number(controls.has('left')), controls.has('paddle') || queuedPaddle);
      if (run.swing || run.wet) queuedPaddle = false;
      for (const event of run.events) {
        play(event.type);
        if (event.label) {
          $('toast').textContent = event.label;
          toastUntil = run.time + 1;
          if (profile.sound) telegram?.HapticFeedback?.impactOccurred(event.type === 'fall' ? 'medium' : 'light');
        }
      }
    }
    if (run.time >= toastUntil) $('toast').textContent = '';
    $('clock').textContent = timer(run.time);
    $('score').textContent = run.points + (run.board.shield ? ' · Защита ' + run.shield : '');
    $('distance').value = 100 * run.z / run.level.length;
    if (run.done) finish();
  } else remainder = 0;
  draw(run, mode === 'home' || mode === 'shop');
  requestAnimationFrame(frame);
}
home(false);
requestAnimationFrame(frame);
