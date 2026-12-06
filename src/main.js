import './style.css';
import * as THREE from 'three';
import { Track } from './game/Track.js';
import { TRACKS } from './game/tracks.js';
import { Game } from './game/game.js';
import { PHYS } from './game/physics.js';
import { AI_LEVELS } from './game/ai.js';
import { createEnvironment } from './scene/environment.js';
import { buildTrack3D } from './scene/track3d.js';
import { buildProps } from './scene/props.js';
import { createMarble, createMarker, createAimArrow, createSpring, JERSEYS } from './scene/pieces.js';
import { CameraRig } from './scene/cameraRig.js';
import { FlickInput } from './ui/input.js';
import { Sound } from './ui/audio.js';

const $ = (s) => document.querySelector(s);

// ---------- Réglages persistants ----------
const settings = {
  mode: localStorage.getItem('tdp-mode') || 'spring',
  penalty: localStorage.getItem('tdp-penalty') === '1',
  quality: localStorage.getItem('tdp-quality') || (Math.min(screen.width, screen.height) < 500 && devicePixelRatio > 2.5 ? 'low' : 'high'),
};
const sound = new Sound();

// ---------- Rendu ----------
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2000);
const env = createEnvironment(scene, renderer);

function applyQuality() {
  const high = settings.quality === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 2 : 1.25));
  env.sun.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
  if (env.sun.shadow.map) { env.sun.shadow.map.dispose(); env.sun.shadow.map = null; }
  resize();
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
applyQuality();

// ---------- Circuit courant ----------
let track = null, track3d = null, props = null;
function loadTrack(id) {
  if (track && track.def.id === id) return;
  for (const g of [track3d?.group, props]) {
    if (!g) continue;
    scene.remove(g);
    g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
  }
  track = new Track(TRACKS.find((t) => t.id === id) || TRACKS[0]);
  track3d = buildTrack3D(track);
  props = buildProps(track);
  scene.add(track3d.group, props);
  rig = new CameraRig(camera, track);
}
let rig = null;
loadTrack(TRACKS[0].id);

// ---------- Minuteries (suspendues pendant la pause) ----------
let timers = [];
let clockMs = 0;
function later(ms, fn) { timers.push({ at: clockMs + ms, fn }); }
function runTimers() {
  const due = timers.filter((t) => t.at <= clockMs);
  timers = timers.filter((t) => t.at > clockMs);
  for (const t of due) t.fn();
}

// ---------- Interface ----------
const screens = ['#menu', '#setup', '#rules', '#options', '#pause', '#results'];
let backTarget = '#menu';
function show(id) {
  for (const s of screens) $(s).classList.toggle('hidden', s !== id);
}
let toastTimer = 0;
function toast(html, ms = 1400) {
  const t = $('#toast');
  t.innerHTML = html;
  t.classList.remove('hidden');
  // relance l'animation
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  toastTimer = ms;
}

document.addEventListener('pointerdown', () => sound.unlock(), { capture: true });

$('#btn-solo').onclick = () => openSetup('solo');
$('#btn-multi').onclick = () => openSetup('multi');
$('#btn-rules').onclick = () => { backTarget = '#menu'; show('#rules'); };
$('#btn-options').onclick = () => { backTarget = '#menu'; syncOptions(); show('#options'); };
for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => show(backTarget);

// Options
function syncOptions() {
  $('#opt-mode').value = settings.mode;
  $('#opt-penalty').value = settings.penalty ? '1' : '0';
  $('#opt-sound').checked = sound.enabled;
  $('#opt-quality').value = settings.quality;
}
const MODES = { spring: 'Ressort', flick: 'Pichenette', drag: 'Précision' };
function setMode(m) {
  settings.mode = m;
  localStorage.setItem('tdp-mode', m);
  $('#btn-mode').textContent = MODES[m];
  updateHint();
}
$('#opt-mode').onchange = (e) => setMode(e.target.value);
$('#btn-mode').onclick = () => {
  const keys = Object.keys(MODES);
  setMode(keys[(keys.indexOf(settings.mode) + 1) % keys.length]);
  toast(`Mode ${MODES[settings.mode]}`, 900);
};
$('#btn-mode').textContent = MODES[settings.mode] || 'Ressort';
$('#opt-penalty').onchange = (e) => { settings.penalty = e.target.value === '1'; localStorage.setItem('tdp-penalty', e.target.value); if (game) game.rules.extraPenalty = settings.penalty; };
$('#opt-sound').onchange = (e) => sound.setEnabled(e.target.checked);
$('#opt-quality').onchange = (e) => { settings.quality = e.target.value; localStorage.setItem('tdp-quality', settings.quality); applyQuality(); };

// Installation PWA
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
  $('#btn-install').classList.remove('hidden');
});
$('#btn-install').onclick = async () => {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice;
  installEvt = null;
  $('#btn-install').classList.add('hidden');
};

// ---------- Préparation ----------
const AI_NAMES = ['Bodhi', 'Kalani', 'Malia', 'Rio', 'Sunny', 'Dune'];
const TYPE_LABELS = { human: 'Humain', easy: AI_LEVELS.easy.label, medium: AI_LEVELS.medium.label, hard: AI_LEVELS.hard.label };
const setup = {
  trackId: localStorage.getItem('tdp-track') || TRACKS[0].id,
  players: [],
};

function openSetup(kind) {
  if (kind === 'solo') {
    $('#setup-title').textContent = 'Course solo';
    setup.players = [
      { name: localStorage.getItem('tdp-name') || 'Toi', type: 'human' },
      { name: AI_NAMES[0], type: 'easy' },
      { name: AI_NAMES[1], type: 'medium' },
      { name: AI_NAMES[2], type: 'hard' },
    ];
  } else {
    $('#setup-title').textContent = 'Multijoueur';
    setup.players = [
      { name: 'Joueur 1', type: 'human' },
      { name: 'Joueur 2', type: 'human' },
    ];
  }
  renderSetup();
  show('#setup');
}

function drawTrackPreview(cnv, def) {
  const t = new Track(def);
  const ctx = cnv.getContext('2d');
  const W = (cnv.width = cnv.clientWidth * 2 || 300), H = (cnv.height = 140);
  const b = t.bounds;
  const sc = Math.min((W - 20) / (b.maxX - b.minX), (H - 20) / (b.maxZ - b.minZ));
  const ox = (W - (b.maxX - b.minX) * sc) / 2, oz = (H - (b.maxZ - b.minZ) * sc) / 2;
  const P = (i) => [ox + (t.px[i] - b.minX) * sc, oz + (t.pz[i] - b.minZ) * sc];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ecd2a8'; ctx.lineWidth = 9;
  ctx.beginPath(); for (let i = 0; i < t.N; i += 4) ctx.lineTo(...P(i)); ctx.stroke();
  for (let i = 0; i < t.N - 4; i += 4) {
    const h = t.py[i] / 4;
    ctx.strokeStyle = `rgb(${255}, ${Math.round(190 - h * 110)}, ${Math.round(120 - h * 40)})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(...P(i)); ctx.lineTo(...P(i + 4)); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(43,24,56,0.55)'; ctx.lineWidth = 7;
  for (const [a, c] of t.tunnels) {
    ctx.beginPath();
    for (let s = a; s <= c; s += 1) ctx.lineTo(...P(Math.round(s / t.ds)));
    ctx.stroke();
  }
  const f = P(Math.round(t.finishS / t.ds));
  ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🏁', f[0], f[1]);
}

function renderSetup() {
  const tl = $('#track-list');
  tl.innerHTML = '';
  for (const def of TRACKS) {
    const c = document.createElement('button');
    c.className = 'card' + (def.id === setup.trackId ? ' sel' : '');
    c.innerHTML = `<canvas></canvas><b>${def.name}</b><small>${def.subtitle}</small><div class="stars">${'★'.repeat(def.difficulty)}${'☆'.repeat(3 - def.difficulty)}</div>`;
    c.onclick = () => { setup.trackId = def.id; renderSetup(); };
    tl.appendChild(c);
    requestAnimationFrame(() => drawTrackPreview(c.querySelector('canvas'), def));
  }
  const pl = $('#player-list');
  pl.innerHTML = '';
  setup.players.forEach((p, i) => {
    const j = JERSEYS[i];
    const row = document.createElement('div');
    row.className = 'player-row';
    const bg = j.dots ? `radial-gradient(circle at 30% 30%, ${j.accent} 18%, transparent 20%) 0 0/12px 12px, ${j.color}` : j.color;
    row.innerHTML = `<div class="jersey" title="${j.label}" style="background:${bg}"></div>
      <input maxlength="14" value="${escapeHtml(p.name)}" aria-label="Nom du coureur" />
      <select aria-label="Type de coureur">${Object.entries(TYPE_LABELS).map(([k, v]) => `<option value="${k}" ${k === p.type ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <button class="del" aria-label="Retirer" ${setup.players.length <= 2 ? 'disabled style="opacity:.3"' : ''}>✕</button>`;
    row.querySelector('input').oninput = (e) => { p.name = e.target.value; };
    row.querySelector('select').onchange = (e) => {
      p.type = e.target.value;
    };
    row.querySelector('.del').onclick = () => {
      if (setup.players.length <= 2) return;
      setup.players.splice(i, 1);
      renderSetup();
    };
    pl.appendChild(row);
  });
  $('#btn-add-player').classList.toggle('hidden', setup.players.length >= 4);
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
$('#btn-add-player').onclick = () => {
  if (setup.players.length >= 4) return;
  const humans = setup.players.filter((p) => p.type === 'human').length;
  const solo = $('#setup-title').textContent.includes('solo');
  setup.players.push(solo
    ? { name: AI_NAMES[setup.players.length - 1] || 'IA', type: 'medium' }
    : { name: `Joueur ${humans + 1}`, type: 'human' });
  renderSetup();
};
$('#btn-setup-back').onclick = () => show('#menu');
$('#btn-start').onclick = () => {
  const human = setup.players.find((p) => p.type === 'human');
  if (human && $('#setup-title').textContent.includes('solo')) localStorage.setItem('tdp-name', human.name);
  localStorage.setItem('tdp-track', setup.trackId);
  startRace();
};

// ---------- Course ----------
let game = null;
let marbles = [];
let paused = false;
let fast = false;
let resultsShown = false;
const marker = createMarker();
const aimArrow = createAimArrow();
const spring = createSpring();
scene.add(marker, aimArrow, spring);
marker.visible = false;

function startRace() {
  loadTrack(setup.trackId);
  for (const m of marbles) scene.remove(m);
  timers = [];
  const players = setup.players.map((p, i) => ({
    name: (p.name || '').trim() || (p.type === 'human' ? `Joueur ${i + 1}` : AI_NAMES[i]),
    type: p.type,
    jersey: JERSEYS[i],
  }));
  game = new Game(track, players, { extraPenalty: settings.penalty });
  marbles = game.players.map((p, i) => {
    const m = createMarble(p.jersey, i + 1);
    m.userData.last = new THREE.Vector3(p.ball.x, p.ball.y, p.ball.z);
    m.position.copy(m.userData.last);
    scene.add(m);
    return m;
  });
  wireGame(game);
  resultsShown = false;
  paused = false;
  fast = false;
  $('#btn-fast').classList.remove('on');
  show(null);
  $('#hud').classList.remove('hidden');
  buildProgress();
  rig.resetView();
  rig.setFocus(focusOf(game.players[0].ball));
  rig.snap();
  sound.unlock();
  later(300, () => game.start());
}

function focusOf(b) {
  if (b.out && b.fly) return { x: b.fly.x, y: b.fly.y, z: b.fly.z, s: b.s };
  return { x: b.x, y: b.y, z: b.z, s: b.s };
}

function jerseyCss(j) {
  return j.dots ? `radial-gradient(circle at 50% 50%, ${j.accent} 22%, transparent 26%) 0 0/9px 9px, ${j.color}` : j.color;
}

function updateHint() {
  if (!game) return;
  const p = game.player;
  const h = $('#hint');
  if (!p || game.phase === 'over') { h.textContent = ''; return; }
  if (game.phase === 'aim') {
    h.textContent = settings.mode === 'spring'
      ? 'Tire en arrière, puis lâche'
      : settings.mode === 'drag'
        ? 'Glisse : plus c\'est long, plus c\'est fort'
        : 'Glisse vite le doigt';
  } else if (game.phase === 'ai') h.textContent = `${p.name} vise…`;
  else if (game.phase === 'rolling') h.textContent = '';
}

function setChip(p, sub) {
  const chip = $('#turn-chip');
  chip.querySelector('.dot').style.background = jerseyCss(p.jersey);
  chip.querySelector('.name').textContent = p.name;
  chip.querySelector('.sub').textContent = sub || '';
}

function wireGame(g) {
  let outSounded = false;
  g.on('turn', (p) => {
    outSounded = false;
    const human = p.type === 'human';
    setChip(p, human ? '· à toi !' : `· ${AI_LEVELS[p.type].label}`);
    rig.yaw = 0;
    if (rig.mode === 'overview') rig.mode = 'follow';
    // Coupe franche si la bille suivante est loin (évite un long travelling).
    const f = rig.focus;
    if (!f || Math.hypot(f.x - p.ball.x, f.z - p.ball.z) > 18) {
      rig.setFocus(focusOf(p.ball));
      rig.snap();
    }
    const humans = g.players.filter((x) => x.type === 'human').length;
    if (human && humans > 1) toast(`À ${escapeHtml(p.name)} !<small>tour ${p.shots + 1}</small>`, 1100);
    sound.turn();
    updateHint();
    if (!human) {
      later(700, () => {
        const shot = g.computeAiShot();
        animateAiAim(shot, () => g.shoot(shot.vx, shot.vz));
      });
    }
  });
  g.on('skip', (p) => {
    setChip(p, '· pénalité');
    toast(`${escapeHtml(p.name)}<small>passe son tour</small>`, 1500);
    later(1600, () => g.nextTurn());
  });
  g.on('shot', (p, power) => {
    sound.flick(power);
    aimArrow.visible = false;
    spring.visible = false;
    $('#power').classList.add('hidden');
    $('#swipe').classList.add('hidden');
    updateHint();
  });
  g.on('clack', (v) => sound.clack(v));
  g.on('wall', (v) => sound.thud(v));
  g.on('out-flight', () => {
    if (outSounded) return;
    outSounded = true;
    sound.out();
    toast('Sortie de piste !', 1300);
  });
  g.on('finish', (p, place) => {
    sound.jingle(place === 1);
    toast(place === 1 ? `${escapeHtml(p.name)}<small>remporte l'étape !</small>` : `${escapeHtml(p.name)}<small>${place}e à l'arrivée</small>`, 2200);
  });
  g.on('resolved', ({ shooter, outs }) => {
    if (outs.includes(shooter)) {
      toast(`${escapeHtml(shooter.name)}<small>retour à sa place · tour perdu${g.rules.extraPenalty ? ' + 1 tour de pénalité' : ''}</small>`, 1600);
    }
    const delay = outs.length ? 1700 : 600;
    if (g.finishOrder.length && !resultsShown && !g.continueAfterWin) {
      resultsShown = true;
      later(1800, () => showResults(false));
      return;
    }
    if (g.continueAfterWin && g.racing.length <= 1) {
      later(1200, () => g.end());
      return;
    }
    later(delay, () => g.nextTurn());
  });
  g.on('over', () => showResults(true));
}

function animateAiAim(shot, done) {
  const p = game.player;
  const b = p.ball;
  const dir = new THREE.Vector2(shot.vx, shot.vz);
  const power = dir.length() / PHYS.maxShot;
  dir.normalize();
  let t = 0;
  const step = () => {
    t += 1;
    const k = Math.min(1, t / 40);
    showArrow(b, dir, power * k);
    if (k < 1) later(16, step);
    else later(220, done);
  };
  step();
}

function showArrow(b, dir, power) {
  aimArrow.visible = true;
  aimArrow.position.set(b.x + dir.x * 0.35, b.y - 0.27, b.z + dir.y * 0.35);
  aimArrow.rotation.set(0, Math.atan2(dir.x, dir.y), 0);
  const len = 0.5 + power * 3;
  aimArrow.scale.set(1 + power * 0.6, 1, len);
  aimArrow.material.color.setHSL(0.33 - power * 0.33, 0.95, 0.55);
}

function showResults(final) {
  const st = game.standings();
  const winner = game.finishOrder[0];
  $('#results-title').textContent = winner ? `🏆 ${winner.name} gagne !` : 'Classement';
  const ol = $('#podium');
  ol.innerHTML = '';
  st.forEach((p, i) => {
    const li = document.createElement('li');
    const detail = p.ball.finished
      ? `${p.shots} pichenette${p.shots > 1 ? 's' : ''}`
      : `à ${Math.max(0, Math.round(track.finishS - p.ball.s))} m de l'arrivée`;
    li.innerHTML = `<span class="rank">${i + 1}</span><span class="dot" style="background:${jerseyCss(p.jersey)}"></span><span>${escapeHtml(p.name)}<br><small>${detail}${p.outs ? ` · ${p.outs} sortie${p.outs > 1 ? 's' : ''}` : ''}</small></span><span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : ''}</span>`;
    ol.appendChild(li);
  });
  $('#btn-continue').classList.toggle('hidden', final || game.racing.length < 2);
  show('#results');
}
$('#btn-continue').onclick = () => {
  game.continueAfterWin = true;
  show(null);
  later(300, () => game.nextTurn());
};
$('#btn-again').onclick = () => startRace();
$('#btn-menu').onclick = () => quitRace();

function quitRace() {
  game = null;
  timers = [];
  for (const m of marbles) scene.remove(m);
  marbles = [];
  marker.visible = false;
  aimArrow.visible = false;
  $('#hud').classList.add('hidden');
  $('#toast').classList.add('hidden');
  paused = false;
  rig.mode = 'follow';
  show('#menu');
}

// Pause
$('#btn-pause').onclick = () => { paused = true; show('#pause'); };
$('#btn-resume').onclick = () => { paused = false; show(null); };
$('#btn-pause-options').onclick = () => { backTarget = '#pause'; syncOptions(); show('#options'); };
$('#btn-restart').onclick = () => startRace();
$('#btn-quit').onclick = () => quitRace();
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && !paused && !game.ended) { paused = true; show('#pause'); }
});

// Caméra
$('#btn-rot-l').onclick = () => rig.rotate(-Math.PI / 6);
$('#btn-rot-r').onclick = () => rig.rotate(Math.PI / 6);
$('#btn-view').onclick = () => rig.toggleOverview();
$('#btn-fast').onclick = () => { fast = !fast; $('#btn-fast').style.background = fast ? '#ffd166' : ''; };
$('#minimap').onclick = () => rig.toggleOverview();

// Geste de tir
const swipeLine = $('#swipe line');
new FlickInput(canvas, camera, {
  mode: () => settings.mode,
  canAim: () => !!game && !paused && game.phase === 'aim',
  ballPos: () => game.player.ball,
  onAim: (dir, power, scr) => {
    const b = game.player.ball;
    showArrow(b, dir, power);
    spring.visible = settings.mode === 'spring';
    if (spring.visible) {
      spring.position.set(b.x - dir.x * 0.3, b.y - 0.15, b.z - dir.y * 0.3);
      spring.rotation.set(0, Math.atan2(-dir.x, -dir.y), 0);
      spring.scale.set(1, 1, 0.25 + power * 2.2);
      spring.material.color.copy(aimArrow.material.color);
    }
    $('#power').classList.remove('hidden');
    $('#power .fill').style.width = `${Math.round(power * 100)}%`;
    $('#swipe').classList.remove('hidden');
    swipeLine.setAttribute('x1', scr.x0); swipeLine.setAttribute('y1', scr.y0);
    swipeLine.setAttribute('x2', scr.x); swipeLine.setAttribute('y2', scr.y);
  },
  onShoot: (dir, power) => {
    const v = power * PHYS.maxShot;
    game.shoot(dir.x * v, dir.y * v);
  },
  onCancel: () => {
    aimArrow.visible = false;
    spring.visible = false;
    $('#power').classList.add('hidden');
    $('#swipe').classList.add('hidden');
  },
  onZoom: (f) => rig?.zoomBy(f),
  onRotate: (a) => rig?.rotate(a),
});

// ---------- Mini-carte et progression ----------
const mini = $('#minimap');
const mctx = mini.getContext('2d');
let miniBase = null;
function buildProgress() {
  const pr = $('#progress');
  pr.innerHTML = '<span class="flag">🏁</span>';
  for (const p of game.players) {
    const d = document.createElement('div');
    d.className = 'p';
    d.style.background = jerseyCss(p.jersey);
    pr.appendChild(d);
    p.progressEl = d;
  }
  miniBase = null;
}
function drawMinimap() {
  const W = (mini.width = 264), H = (mini.height = 192);
  const b = track.bounds;
  const sc = Math.min((W - 24) / (b.maxX - b.minX), (H - 24) / (b.maxZ - b.minZ));
  const ox = (W - (b.maxX - b.minX) * sc) / 2, oz = (H - (b.maxZ - b.minZ) * sc) / 2;
  const P = (x, z) => [ox + (x - b.minX) * sc, oz + (z - b.minZ) * sc];
  mctx.lineCap = 'round'; mctx.lineJoin = 'round';
  mctx.strokeStyle = 'rgba(255,255,255,0.95)'; mctx.lineWidth = 9;
  mctx.beginPath(); for (let i = 0; i < track.N; i += 5) mctx.lineTo(...P(track.px[i], track.pz[i])); mctx.stroke();
  mctx.strokeStyle = '#e9b97a'; mctx.lineWidth = 5;
  mctx.beginPath(); for (let i = 0; i < track.N; i += 5) mctx.lineTo(...P(track.px[i], track.pz[i])); mctx.stroke();
  const f = track.sample(track.finishS);
  mctx.fillStyle = '#111';
  mctx.beginPath(); mctx.arc(...P(f.x, f.z), 5, 0, 7); mctx.fill();
  if (!game) return;
  game.players.forEach((p, i) => {
    const pt = focusOf(p.ball);
    const [x, y] = P(pt.x, pt.z);
    mctx.fillStyle = p.jersey.dots ? '#e8112d' : p.jersey.color;
    mctx.strokeStyle = i === game.current ? '#2b1838' : '#fff';
    mctx.lineWidth = i === game.current ? 4 : 2.5;
    mctx.beginPath(); mctx.arc(x, y, i === game.current ? 8 : 6.5, 0, 7); mctx.fill(); mctx.stroke();
  });
}

// Masque les décors qui se trouvent entre la caméra et la bille suivie.
function hideOccluders() {
  const f = rig.focus;
  if (!f || rig.mode === 'overview') {
    for (const o of props.children) o.visible = true;
    return;
  }
  const ax = camera.position.x, az = camera.position.z;
  const bx = f.x - ax, bz = f.z - az;
  const L2 = bx * bx + bz * bz || 1;
  for (const o of props.children) {
    const r = o.userData.occluder;
    if (!r) continue;
    const t = Math.max(0, Math.min(1, ((o.position.x - ax) * bx + (o.position.z - az) * bz) / L2));
    const d = Math.hypot(ax + bx * t - o.position.x, az + bz * t - o.position.z);
    o.visible = d > r || t > 0.97;
  }
}

// ---------- Boucle principale ----------
let lastT = performance.now();
let time = 0;
let uiTick = 0;
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const AXIS = new THREE.Vector3();

function frame() {
  const now = performance.now();
  const dt = Math.min((now - lastT) / 1000, 0.1);
  lastT = now;
  time += dt;
  if (!paused) {
    clockMs += dt * 1000 * (fast && game?.phase === 'rolling' ? 1 : 1);
    runTimers();
  }
  if (toastTimer > 0) {
    toastTimer -= dt * 1000;
    if (toastTimer <= 0) $('#toast').classList.add('hidden');
  }

  if (game) {
    if (!paused) game.update(dt, fast ? 3 : 1);
    let maxSpeed = 0;
    game.players.forEach((p, i) => {
      const b = p.ball, m = marbles[i];
      const f = focusOf(b);
      tmpV.set(f.x, f.y, f.z);
      const last = m.userData.last;
      const dx = tmpV.x - last.x, dz = tmpV.z - last.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-5 && dist < 2) {
        AXIS.set(dz, 0, -dx).normalize();
        tmpQ.setFromAxisAngle(AXIS, dist / 0.3);
        m.quaternion.premultiply(tmpQ);
      }
      m.position.copy(tmpV);
      last.copy(tmpV);
      m.visible = !(b.out && b.fly && b.fly.t > 1.2);
      maxSpeed = Math.max(maxSpeed, Math.hypot(b.vx, b.vz));
    });
    sound.roll(game.phase === 'rolling' ? maxSpeed : 0);

    // Qui suivre ?
    let focusBall = game.player?.ball;
    if (game.phase === 'rolling' && focusBall && !focusBall.moving && !(focusBall.out && focusBall.fly)) {
      let best = 0;
      for (const p of game.players) {
        const v = Math.hypot(p.ball.vx, p.ball.vz);
        if (p.ball.moving && v > best) { best = v; focusBall = p.ball; }
      }
    }
    if (focusBall) rig.setFocus(focusOf(focusBall));

    // Marqueur du joueur actif.
    const cur = game.player;
    marker.visible = !!cur && (game.phase === 'aim' || game.phase === 'ai');
    if (marker.visible) {
      marker.position.set(cur.ball.x, cur.ball.y, cur.ball.z);
      marker.userData.cone.position.y = 0.95 + Math.sin(time * 4) * 0.12;
      const c = cur.jersey.dots ? '#e8112d' : cur.jersey.color;
      marker.userData.cone.material.color.set(c);
      marker.userData.ring.material.color.set(c);
      marker.userData.ring.scale.setScalar(1 + Math.sin(time * 3) * 0.08);
    }

    uiTick -= dt;
    if (uiTick <= 0) {
      uiTick = 0.1;
      drawMinimap();
      for (const p of game.players) {
        p.progressEl.style.left = `${Math.min(100, (Math.max(0, p.ball.s) / track.finishS) * 100)}%`;
      }
    }
  } else {
    // Menu : survol lent du circuit.
    const b = track.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const a = time * 0.05;
    camera.position.set(cx + Math.cos(a) * 62, 26, cz + Math.sin(a) * 62);
    camera.lookAt(cx, 0, cz - 6);
  }

  if (game) {
    rig.update(dt);
    hideOccluders();
    track3d.update(rig.focus ? rig.focus.s : -100);
  } else {
    track3d.update(-100);
    for (const o of props.children) o.visible = true;
  }
  env.update(time, camera);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
resize();
requestAnimationFrame(frame);

// Exposé pour le débogage / les tests automatisés.
window.__tdp = { get game() { return game; }, get rig() { return rig; }, settings, startRace, setup };
