// ============================================================
// NOVA DRIFT — arcade dodge & collect space game
// ============================================================

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let W, H, DPR;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ---------- Audio (simple WebAudio beeps, no assets needed) ----------
const AudioCtx = window.AudioContext || window.webkitAudioContext;
const actx = new AudioCtx();
function beep(freq, dur, type = 'square', vol = 0.15, delay = 0) {
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const gain = actx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(actx.destination);
  osc.start(t0);
  osc.stop(t0 + dur);
}
const sfx = {
  collect: () => { beep(880, 0.08, 'square', 0.12); beep(1320, 0.12, 'square', 0.1, 0.05); },
  shield: () => { beep(440, 0.1, 'sawtooth', 0.12); beep(660, 0.18, 'sine', 0.12, 0.06); },
  hit: () => { beep(140, 0.25, 'sawtooth', 0.2); beep(80, 0.3, 'square', 0.18, 0.05); },
  gameover: () => { beep(300, 0.2, 'sawtooth', 0.15); beep(220, 0.2, 'sawtooth', 0.15, 0.18); beep(140, 0.35, 'sawtooth', 0.15, 0.36); },
  levelup: () => { beep(660, 0.1, 'square', 0.12); beep(880, 0.1, 'square', 0.12, 0.08); beep(1100, 0.15, 'square', 0.12, 0.16); },
};

// ---------- Input ----------
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key.toLowerCase() === 'p') togglePause();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

// touch controls: drag ship with finger
let touchTarget = null;
canvas.addEventListener('touchstart', (e) => { touchTarget = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
canvas.addEventListener('touchmove', (e) => { touchTarget = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
canvas.addEventListener('touchend', () => { touchTarget = null; });

// ---------- Utility ----------
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Starfield background ----------
let stars = [];
function initStars() {
  stars = [];
  const count = Math.floor((W * H) / 3000);
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rand(0, W), y: rand(0, H),
      z: rand(0.2, 1.4),
      r: rand(0.4, 1.8),
      tw: rand(0, Math.PI * 2),
    });
  }
}
initStars();

// ---------- Player ----------
const player = {
  x: 0, y: 0, r: 16,
  vx: 0, vy: 0,
  speed: 5.4,
  shield: 0, // seconds remaining
  invuln: 0, // brief post-hit invulnerability
  thrusterPhase: 0,
};
function resetPlayer() {
  player.x = W / 2;
  player.y = H - 120;
  player.vx = 0; player.vy = 0;
  player.shield = 0;
  player.invuln = 1.5;
}

// ---------- Entities ----------
let asteroids = [];
let orbs = [];
let particles = [];
let shards = []; // screen-space debris on explosion

function makeAsteroidShape(r) {
  const points = randInt(7, 10);
  const shape = [];
  for (let i = 0; i < points; i++) {
    const ang = (i / points) * Math.PI * 2;
    const rad = r * rand(0.72, 1.15);
    shape.push({ a: ang, r: rad });
  }
  return shape;
}

function spawnAsteroid() {
  const size = Math.random();
  let r;
  if (size < 0.5) r = rand(14, 24);
  else if (size < 0.85) r = rand(24, 38);
  else r = rand(38, 56);

  const x = rand(r, W - r);
  const speed = rand(1.3, 2.6) * difficultyFactor() + rand(0, r > 40 ? 0.4 : 1.2);
  asteroids.push({
    x, y: -r - 10, r,
    vy: speed,
    vx: rand(-0.6, 0.6),
    rot: rand(0, Math.PI * 2),
    vrot: rand(-0.02, 0.02),
    shape: makeAsteroidShape(r),
    hue: rand(20, 40),
  });
}

function spawnOrb() {
  const isShield = Math.random() < 0.16;
  const r = isShield ? 14 : 11;
  orbs.push({
    x: rand(r + 10, W - r - 10), y: -r - 10,
    r, vy: rand(1.6, 2.4),
    type: isShield ? 'shield' : 'energy',
    phase: rand(0, Math.PI * 2),
  });
}

function spawnParticles(x, y, color, count, spread = 3.5, life = 0.6) {
  for (let i = 0; i < count; i++) {
    const ang = rand(0, Math.PI * 2);
    const spd = rand(0.5, spread);
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life, maxLife: life,
      color,
      r: rand(1.5, 3.5),
    });
  }
}

// ---------- Game state ----------
let score = 0;
let lives = 3;
let level = 1;
let running = false;
let paused = false;
let over = false;
let timeSinceStart = 0;
let asteroidTimer = 0;
let orbTimer = 0;
let shake = 0;
let bestScore = Number(localStorage.getItem('novadrift_best') || 0);

function difficultyFactor() {
  return 1 + Math.min(timeSinceStart / 40, 2.2);
}
function asteroidInterval() {
  return clamp(0.95 - timeSinceStart * 0.006, 0.22, 0.95);
}
function orbInterval() {
  return clamp(1.6 - timeSinceStart * 0.004, 0.7, 1.6);
}

function updateHUD() {
  document.getElementById('score-val').textContent = Math.floor(score);
  document.getElementById('level-val').textContent = level;
  const shipIcons = '🚀'.repeat(Math.max(lives, 0)) || '💀';
  document.getElementById('lives-val').textContent = shipIcons;
}

function startGame() {
  score = 0; lives = 3; level = 1; timeSinceStart = 0;
  asteroids = []; orbs = []; particles = [];
  asteroidTimer = 0; orbTimer = 0; shake = 0;
  over = false; paused = false; running = true;
  resetPlayer();
  updateHUD();
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('gameover-screen').classList.add('hidden');
  document.getElementById('pause-screen').classList.add('hidden');
  if (actx.state === 'suspended') actx.resume();
  requestAnimationFrame(loop);
}

function togglePause() {
  if (!running || over) return;
  paused = !paused;
  document.getElementById('pause-screen').classList.toggle('hidden', !paused);
}

function endGame() {
  running = false; over = true;
  sfx.gameover();
  if (score > bestScore) {
    bestScore = Math.floor(score);
    localStorage.setItem('novadrift_best', bestScore);
  }
  document.getElementById('final-score').textContent = Math.floor(score);
  document.getElementById('best-score').textContent = bestScore;
  document.getElementById('gameover-screen').classList.remove('hidden');
}

// ---------- Update ----------
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (running && !paused) {
    update(dt);
  }
  draw();

  if (running || paused) requestAnimationFrame(loop);
}

function update(dt) {
  timeSinceStart += dt;
  score += dt * 8; // survival score

  const newLevel = 1 + Math.floor(timeSinceStart / 15);
  if (newLevel !== level) { level = newLevel; sfx.levelup(); }

  // --- player movement ---
  let dx = 0, dy = 0;
  if (keys['arrowleft'] || keys['a']) dx -= 1;
  if (keys['arrowright'] || keys['d']) dx += 1;
  if (keys['arrowup'] || keys['w']) dy -= 1;
  if (keys['arrowdown'] || keys['s']) dy += 1;

  if (touchTarget) {
    const tdx = touchTarget.x - player.x;
    const tdy = touchTarget.y - player.y;
    const d = Math.hypot(tdx, tdy);
    if (d > 4) { dx = tdx / d; dy = tdy / d; }
  } else if (dx !== 0 && dy !== 0) {
    const n = Math.SQRT1_2; dx *= n; dy *= n;
  }

  player.vx += (dx * player.speed - player.vx) * 0.3;
  player.vy += (dy * player.speed - player.vy) * 0.3;
  player.x = clamp(player.x + player.vx, player.r, W - player.r);
  player.y = clamp(player.y + player.vy, player.r, H - player.r);
  player.thrusterPhase += dt * 20;

  if (player.shield > 0) player.shield -= dt;
  if (player.invuln > 0) player.invuln -= dt;

  // thruster trail
  if (Math.random() < 0.6) {
    spawnParticles(player.x + rand(-4, 4), player.y + player.r * 0.8, '124,249,255', 1, 1, 0.3);
  }

  // --- spawn ---
  asteroidTimer += dt;
  if (asteroidTimer > asteroidInterval()) { asteroidTimer = 0; spawnAsteroid(); }
  orbTimer += dt;
  if (orbTimer > orbInterval()) { orbTimer = 0; spawnOrb(); }

  // --- asteroids update ---
  for (let i = asteroids.length - 1; i >= 0; i--) {
    const a = asteroids[i];
    a.y += a.vy * (1 + level * 0.02);
    a.x += a.vx;
    a.rot += a.vrot;
    if (a.x < a.r) a.vx = Math.abs(a.vx);
    if (a.x > W - a.r) a.vx = -Math.abs(a.vx);

    if (a.y - a.r > H) { asteroids.splice(i, 1); continue; }

    const hitDist = a.r + player.r * 0.7;
    if (player.invuln <= 0 && dist(a.x, a.y, player.x, player.y) < hitDist) {
      asteroids.splice(i, 1);
      if (player.shield > 0) {
        player.shield = Math.max(0, player.shield - 1.2);
        spawnParticles(player.x, player.y, '124,249,255', 22, 4.5, 0.5);
        shake = Math.max(shake, 6);
      } else {
        handlePlayerHit();
      }
      continue;
    }
  }

  // --- orbs update ---
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.y += o.vy;
    o.phase += dt * 4;
    if (o.y - o.r > H) { orbs.splice(i, 1); continue; }

    if (dist(o.x, o.y, player.x, player.y) < o.r + player.r * 0.8) {
      orbs.splice(i, 1);
      if (o.type === 'shield') {
        player.shield = Math.min(player.shield + 5, 8);
        sfx.shield();
        spawnParticles(o.x, o.y, '124,249,255', 20, 3.5, 0.6);
      } else {
        score += 35;
        sfx.collect();
        spawnParticles(o.x, o.y, '255,224,102', 18, 3.5, 0.5);
      }
      continue;
    }
  }

  // --- particles ---
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy;
    p.vx *= 0.96; p.vy *= 0.96;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (shake > 0) shake = Math.max(0, shake - dt * 18);

  updateHUD();
}

function handlePlayerHit() {
  lives -= 1;
  player.invuln = 2;
  shake = 14;
  sfx.hit();
  spawnParticles(player.x, player.y, '255,90,90', 30, 5, 0.7);
  updateHUD();
  if (lives <= 0) endGame();
}

// ---------- Draw ----------
function draw() {
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  if (shake > 0) {
    ctx.translate(rand(-shake, shake), rand(-shake, shake));
  }

  drawStars();

  if (running || paused) {
    drawOrbs();
    drawAsteroids();
    drawParticles();
    drawPlayer();
  }

  ctx.restore();
}

function drawStars() {
  ctx.save();
  for (const s of stars) {
    s.tw += 0.02;
    const alpha = 0.5 + Math.sin(s.tw) * 0.5;
    if (running && !paused) s.y += s.z * 1.4;
    if (s.y > H) s.y = 0;
    ctx.globalAlpha = alpha * s.z;
    ctx.fillStyle = '#bcd9ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer() {
  if (!running && !paused) return;
  const { x, y, r } = player;
  const blinking = player.invuln > 0 && Math.floor(player.invuln * 10) % 2 === 0;
  if (blinking) return;

  ctx.save();
  ctx.translate(x, y);

  // thruster flame
  const flameLen = 10 + Math.sin(player.thrusterPhase) * 4;
  ctx.beginPath();
  ctx.moveTo(-6, r * 0.7);
  ctx.lineTo(0, r * 0.7 + flameLen);
  ctx.lineTo(6, r * 0.7);
  const flameGrad = ctx.createLinearGradient(0, r * 0.7, 0, r * 0.7 + flameLen);
  flameGrad.addColorStop(0, 'rgba(255,180,60,0.9)');
  flameGrad.addColorStop(1, 'rgba(255,60,60,0)');
  ctx.fillStyle = flameGrad;
  ctx.fill();

  // shield ring
  if (player.shield > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(124,249,255,${0.5 + Math.sin(player.thrusterPhase * 0.5) * 0.3})`;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#7cf9ff';
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ship body
  ctx.shadowColor = '#2fe3ff';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.75, r * 0.8);
  ctx.lineTo(0, r * 0.4);
  ctx.lineTo(-r * 0.75, r * 0.8);
  ctx.closePath();
  const bodyGrad = ctx.createLinearGradient(0, -r, 0, r);
  bodyGrad.addColorStop(0, '#e8faff');
  bodyGrad.addColorStop(0.5, '#7cf9ff');
  bodyGrad.addColorStop(1, '#1490c8');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#0a2a3a';
  ctx.stroke();

  // cockpit
  ctx.beginPath();
  ctx.arc(0, -r * 0.15, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#ff5ecb';
  ctx.shadowColor = '#ff5ecb';
  ctx.shadowBlur = 10;
  ctx.fill();

  ctx.restore();
}

function drawAsteroids() {
  for (const a of asteroids) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    a.shape.forEach((pt, i) => {
      const px = Math.cos(pt.a) * pt.r;
      const py = Math.sin(pt.a) * pt.r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    const grad = ctx.createRadialGradient(0, 0, a.r * 0.1, 0, 0, a.r);
    grad.addColorStop(0, `hsl(${a.hue}, 40%, 45%)`);
    grad.addColorStop(1, `hsl(${a.hue}, 30%, 18%)`);
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(255,120,60,0.4)';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawOrbs() {
  for (const o of orbs) {
    const pulse = 1 + Math.sin(o.phase) * 0.15;
    ctx.save();
    ctx.translate(o.x, o.y);
    const color = o.type === 'shield' ? '124,249,255' : '255,224,102';
    ctx.beginPath();
    ctx.arc(0, 0, o.r * pulse, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, o.r * pulse * 1.8);
    grad.addColorStop(0, `rgba(${color},1)`);
    grad.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, o.r * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${color},0.95)`;
    ctx.shadowColor = `rgba(${color},1)`;
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles() {
  for (const p of particles) {
    const alpha = p.life / p.maxLife;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * alpha, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${p.color},${alpha})`;
    ctx.fill();
  }
}

// ---------- UI wiring ----------
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);
document.getElementById('resume-btn').addEventListener('click', togglePause);

document.getElementById('best-score').textContent = bestScore;

// initial idle animation loop (stars moving on start screen)
requestAnimationFrame(loop);
