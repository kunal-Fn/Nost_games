"use strict";

// Star Patrol: guard the planet at the bottom of the screen. The ship fires by itself;
// the player steers, collects stars and spends three of them on a star burst.
// Raiders that slip past wear down the planet's shield. The world is 140 x 100, scaled up
// to the screen, so the pixels are chunky enough to read on a phone.

const W = 140;
const H = 100;
const SHIP_Y = H - 17;
const SHIP_SPEED = 90; // world units per second
const FIRE_EVERY = 0.26;
const SHOT_SPEED = 130;
const LIVES = 3;
const SHIELD = 5;
const STARS_FOR_BURST = 3;
const STAR_CHANCE = 0.2;
const SAFE_TIME = 2; // seconds of blinking after a hit
const BOSS_EVERY = 5;
const LCD = "#c7f0d8";
const PIXEL = "#43523d";

// "#" is a lit pixel.
const SPRITES = {
  ship: ["....###....", "....#.#....", "#...###...#", "#..#####..#", "###########", "##.#####.##", "#...#.#...#"],
  rock: ["..####..", ".##.####", "####.###", "#.######", "#####.##", ".######.", "..###..."],
  darter: ["##.....##", ".##...##.", ".#######.", "..#.#.#..", "...###...", "....#...."],
  gunner: ["...#####...", ".#########.", "##.##.##.##", "###########", "..##...##..", "..#.....#.."],
  boss: [
    "........##########........",
    "....##################....",
    "..####..####..####..####..",
    "##########################",
    "###.####.########.####.###",
    ".########################.",
    "...####..########..####...",
    "...##.....##..##.....##...",
    "...##................##...",
  ],
  star: ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."],
};
const ENEMIES = {
  rock: { hp: 3, points: 5 },
  darter: { hp: 1, points: 10 },
  gunner: { hp: 2, points: 20 },
  boss: { hp: 25, points: 200 },
};
const sizeOf = (name) => ({ w: SPRITES[name][0].length, h: SPRITES[name].length });
const SHIP = sizeOf("ship");

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const overlay = document.getElementById("overlay");
const scoreEl = document.getElementById("score");
const statusEl = document.getElementById("status");
const bestEl = document.getElementById("best");
const soundBtn = document.getElementById("sound");
const pauseBtn = document.getElementById("pause");
const burstKey = document.getElementById("burst");

let shipX, shots, enemies, enemyShots, stars, sparks, queue;
let score, lives, shield, charge, wave, waveTime, fireIn, safe, banner, flash, overAt;
let state = "title";
let best = Number(localStorage.getItem("starpatrol.best")) || 0;
let soundOn = localStorage.getItem("starpatrol.sound") !== "off";
let scale = 2;
const held = { left: false, right: false };
const sky = Array.from({ length: 26 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  v: 4 + Math.random() * 11,
}));

// ---------- game state ----------

function newGame() {
  shipX = (W - SHIP.w) / 2;
  shots = [];
  enemies = [];
  enemyShots = [];
  stars = [];
  sparks = [];
  score = 0;
  lives = LIVES;
  shield = SHIELD;
  charge = 0;
  fireIn = 0;
  safe = 0;
  flash = 0;
  startWave(1);
}

function startWave(n) {
  wave = n;
  waveTime = 0;
  queue = buildWave(n);
  banner = { text: n % BOSS_EVERY === 0 ? "BIG RAIDER!" : `WAVE ${n}`, time: 1.6 };
  updateHud();
}

// List of enemies with the second each one appears, in order.
function buildWave(n) {
  if (n % BOSS_EVERY === 0) return [{ at: 1.5, type: "boss", x: (W - sizeOf("boss").w) / 2 }];
  const list = [];
  const gap = Math.max(0.7, 1.7 - n * 0.08);
  const groups = Math.min(14, 5 + n);
  let at = 1.5;
  for (let i = 0; i < groups; i++) {
    const roll = Math.random();
    if (n >= 2 && roll < Math.min(0.45, 0.15 + n * 0.03)) {
      list.push({ at, type: "gunner", x: between(10, W - 21) });
    } else if (roll > 0.8) {
      list.push({ at, type: "rock", x: between(4, W - 12) });
    } else {
      // Darters fly in threes, following each other down the same weaving path.
      const x = between(22, W - 31);
      const phase = Math.random() * Math.PI * 2;
      for (let k = 0; k < 3; k++) list.push({ at: at + k * 0.35, type: "darter", x, phase });
    }
    at += gap;
  }
  return list.sort((a, b) => a.at - b.at);
}

function spawn({ type, x, phase = 0 }) {
  const size = sizeOf(type);
  const bossRound = Math.floor(wave / BOSS_EVERY);
  enemies.push({
    type, x, phase, ...size,
    homeX: x,
    y: -size.h,
    age: 0,
    hit: 0,
    hp: type === "boss" ? ENEMIES.boss.hp + (bossRound - 1) * 10 : ENEMIES[type].hp,
    fireIn: between(0.6, 1.6),
  });
}

// 2, Space or a double tap: starts the game, or sets off a star burst while playing.
function action() {
  if (state === "playing") burst();
  else start();
}

function start() {
  unlockAudio();
  if (state === "playing") return;
  if (state === "over" && performance.now() - overAt < 700) return; // thumbs are still tapping
  if (state !== "paused") newGame();
  state = "playing";
  pauseBtn.textContent = "Pause";
  showOverlay(null);
}

function pause() {
  if (state !== "playing") return;
  state = "paused";
  pauseBtn.textContent = "Resume";
  showOverlay('<div class="big">PAUSED</div><div>Press 5 or tap</div>');
}

function togglePause() {
  if (state === "playing") pause();
  else start();
}

function burst() {
  if (charge < STARS_FOR_BURST) return;
  charge = 0;
  flash = 0.25;
  enemyShots = [];
  enemies.forEach((e) => damage(e, e.type === "boss" ? 8 : e.hp));
  beep(220, 0.1);
  setTimeout(() => beep(440, 0.1), 80);
  setTimeout(() => beep(880, 0.15), 160);
  updateHud();
}

function damage(e, amount) {
  if (e.hp <= 0) return;
  e.hp -= amount;
  e.hit = 0.08;
  if (e.hp > 0) return;
  score += ENEMIES[e.type].points;
  explode(e.x + e.w / 2, e.y + e.h / 2, e.type === "boss" ? 40 : 8);
  beep(e.type === "boss" ? 110 : 300, e.type === "boss" ? 0.4 : 0.05);
  if (e.type === "boss" || Math.random() < STAR_CHANCE) {
    const s = sizeOf("star");
    stars.push({ ...s, x: clamp(e.x + e.w / 2 - s.w / 2, 0, W - s.w), y: Math.max(0, e.y) });
  }
  updateHud();
}

function hitShip() {
  if (safe > 0 || state !== "playing") return;
  lives--;
  safe = SAFE_TIME;
  enemyShots = [];
  explode(shipX + SHIP.w / 2, SHIP_Y + SHIP.h / 2, 16);
  beep(140, 0.3);
  updateHud();
  if (lives <= 0) gameOver("Your ship is down");
}

function hitPlanet() {
  if (state !== "playing") return;
  shield--;
  beep(90, 0.2);
  if (shield < 0) gameOver("The planet is lost");
}

function saveBest() {
  if (!(score > best)) return false;
  best = score;
  localStorage.setItem("starpatrol.best", String(best));
  return true;
}

function gameOver(reason) {
  state = "over";
  overAt = performance.now();
  const newBest = saveBest();
  updateHud();
  pauseBtn.textContent = "Play";
  showOverlay(
    '<div class="big">GAME OVER</div>' +
      `<div>${reason}</div>` +
      `<div>Score ${pad(score)}</div>` +
      (newBest ? "<div>New high score!</div>" : "") +
      "<div>Press 2, 5 or tap</div>"
  );
}

// ---------- simulation ----------

function update(dt) {
  if (state === "paused") return;
  sky.forEach((s) => {
    s.y += s.v * dt;
    if (s.y > H) {
      s.y = 0;
      s.x = Math.random() * W;
    }
  });
  if (state !== "playing") return;

  waveTime += dt;
  safe = Math.max(0, safe - dt);
  flash = Math.max(0, flash - dt);
  banner.time -= dt;

  const move = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  if (move) moveShip(shipX + move * SHIP_SPEED * dt);

  fireIn -= dt;
  if (fireIn <= 0) {
    fireIn = FIRE_EVERY;
    shots.push({ x: shipX + SHIP.w / 2 - 0.5, y: SHIP_Y - 4, w: 1, h: 4 });
    beep(1200, 0.012);
  }

  while (queue.length && queue[0].at <= waveTime) spawn(queue.shift());

  shots.forEach((s) => (s.y -= SHOT_SPEED * dt));
  enemyShots.forEach((s) => {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  });
  stars.forEach((s) => (s.y += 21 * dt));
  sparks.forEach((s) => {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
  });
  enemies.forEach((e) => moveEnemy(e, dt));

  collide();
  if (state !== "playing") return;

  shots = shots.filter((s) => !s.gone && s.y > -4);
  enemyShots = enemyShots.filter((s) => !s.gone && s.y < H && s.x > -3 && s.x < W);
  stars = stars.filter((s) => !s.gone && s.y < H);
  sparks = sparks.filter((s) => s.life > 0);
  enemies = enemies.filter((e) => e.hp > 0 && !e.gone);

  if (!queue.length && !enemies.length) {
    shield = Math.min(SHIELD, shield + 1);
    score += wave * 10;
    beep(660, 0.08);
    setTimeout(() => beep(990, 0.12), 100);
    startWave(wave + 1);
  }
}

function moveEnemy(e, dt) {
  e.age += dt;
  e.hit = Math.max(0, e.hit - dt);
  const fall = Math.min(31, 15 + wave * 1.3);

  if (e.type === "rock") {
    e.y += fall * 1.3 * dt;
  } else if (e.type === "darter") {
    e.y += fall * dt;
    e.x = e.homeX + Math.sin(e.phase + e.age * 2) * 20;
  } else if (e.type === "gunner") {
    e.y += fall * 0.6 * dt;
    e.fireIn -= dt;
    if (e.fireIn <= 0 && e.y > 0 && e.y < SHIP_Y - 27) {
      e.fireIn = Math.max(1.1, 2.4 - wave * 0.08);
      enemyFire(e, 0);
    }
  } else {
    e.y = Math.min(8, e.y + 14 * dt);
    e.x = e.homeX + Math.sin(e.age * 0.8) * (W / 2 - e.w / 2 - 4);
    e.fireIn -= dt;
    if (e.fireIn <= 0 && e.y >= 8) {
      e.fireIn = Math.max(0.9, 1.7 - wave * 0.04);
      [-19, 0, 19].forEach((vx) => enemyFire(e, vx));
    }
  }

  if (e.y > H - 8 && e.hp > 0) {
    e.gone = true;
    if (e.type !== "rock") hitPlanet(); // rocks burn up harmlessly
  }
}

function enemyFire(e, vx) {
  enemyShots.push({ x: e.x + e.w / 2 - 1, y: e.y + e.h, w: 2, h: 3, vx, vy: Math.min(62, 38 + wave * 2) });
}

function collide() {
  for (const s of shots) {
    const e = enemies.find((x) => x.hp > 0 && !x.gone && overlaps(s, x));
    if (!e) continue;
    s.gone = true;
    damage(e, 1);
  }

  const whole = { x: shipX, y: SHIP_Y, w: SHIP.w, h: SHIP.h };
  for (const s of stars) {
    if (!overlaps(s, whole)) continue;
    s.gone = true;
    score += 5;
    charge = Math.min(STARS_FOR_BURST, charge + 1);
    beep(charge === STARS_FOR_BURST ? 1320 : 990, 0.08);
    updateHud();
  }

  // Slightly smaller than the drawing, so near misses stay misses.
  const core = { x: shipX + 2, y: SHIP_Y + 1, w: SHIP.w - 4, h: SHIP.h - 2 };
  for (const s of enemyShots) {
    if (overlaps(s, core)) {
      hitShip();
      return;
    }
  }
  for (const e of enemies) {
    if (safe <= 0 && e.hp > 0 && !e.gone && overlaps(e, core)) {
      damage(e, e.hp);
      hitShip();
      return;
    }
  }
}

function explode(x, y, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = between(10, 38);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: between(0.2, 0.5) });
  }
}

function moveShip(x) {
  shipX = clamp(x, 0, W - SHIP.w);
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function between(min, max) {
  return min + Math.random() * (max - min);
}

// ---------- drawing ----------

function resize() {
  const width = canvas.parentElement.clientWidth;
  scale = width / W;
  const ratio = window.devicePixelRatio || 1;
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
  canvas.width = Math.round(W * scale * ratio);
  canvas.height = Math.round(H * scale * ratio);
  ctx.setTransform(scale * ratio, 0, 0, scale * ratio, 0, 0);
}

function sprite(name, x, y) {
  SPRITES[name].forEach((row, r) => {
    // Draw each run of pixels as one block, so no hairline gaps show between them.
    for (const run of row.matchAll(/#+/g)) {
      ctx.fillRect(Math.round(x) + run.index, Math.round(y) + r, run[0].length, 1);
    }
  });
}

function draw() {
  const inverted = flash > 0;
  ctx.fillStyle = inverted ? PIXEL : LCD;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = inverted ? LCD : PIXEL;

  ctx.globalAlpha = 0.35;
  sky.forEach((s) => ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1));
  ctx.globalAlpha = 1;

  // Planet surface, with one shield block per hit it can still take.
  ctx.fillRect(0, H - 3, W, 3);
  const block = W / SHIELD;
  for (let i = 0; i < shield; i++) ctx.fillRect(i * block + 2, H - 7, block - 4, 2);

  shots.forEach((s) => ctx.fillRect(s.x, s.y, s.w, s.h));
  enemyShots.forEach((s) => ctx.fillRect(s.x, s.y, s.w, s.h));
  sparks.forEach((s) => ctx.fillRect(s.x, s.y, 1, 1));
  stars.forEach((s) => sprite("star", s.x, s.y));
  enemies.forEach((e) => {
    if (e.hit <= 0) sprite(e.type, e.x, e.y);
  });
  if (lives > 0 && (safe <= 0 || Math.floor(safe * 10) % 2 === 0)) sprite("ship", shipX, SHIP_Y);

  if (state === "playing" && banner.time > 0) {
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillText(banner.text, W / 2, H / 2);
  }
}

function updateHud() {
  scoreEl.textContent = pad(score);
  statusEl.textContent = `W${wave} ♥${lives} ${"★".repeat(charge)}${"☆".repeat(STARS_FOR_BURST - charge)}`;
  bestEl.textContent = `HI ${pad(best)}`;
  burstKey.classList.toggle("ready", charge >= STARS_FOR_BURST);
}

function pad(n) {
  return String(n).padStart(4, "0");
}

function showOverlay(html) {
  overlay.innerHTML = html || "";
  overlay.classList.toggle("hidden", !html);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0, now - last) / 1000); // cap so shots can't skip past a target
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------- sound ----------

let audio = null;

function unlockAudio() {
  // Browsers only allow audio after a user gesture, so it's created on the first key or tap.
  if (!audio && window.AudioContext) audio = new AudioContext();
  if (audio && audio.state === "suspended") audio.resume();
}

function beep(freq, seconds) {
  if (!soundOn || !audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "square";
  osc.frequency.value = freq;
  gain.gain.value = 0.04;
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + seconds);
}

function updateSoundButton() {
  soundBtn.textContent = `Sound: ${soundOn ? "on" : "off"}`;
}

// ---------- input ----------

const MOVE_KEYS = {
  ArrowLeft: "left", a: "left", A: "left", 4: "left",
  ArrowRight: "right", d: "right", D: "right", 6: "right",
};

document.addEventListener("keydown", (e) => {
  if (MOVE_KEYS[e.key]) {
    e.preventDefault();
    unlockAudio();
    held[MOVE_KEYS[e.key]] = true;
  } else if (["ArrowUp", "w", "W", "2", " "].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) action();
  } else if (e.key === "5") {
    e.preventDefault();
    start();
  } else if (["p", "P", "Enter"].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) togglePause();
  }
});

document.addEventListener("keyup", (e) => {
  if (MOVE_KEYS[e.key]) held[MOVE_KEYS[e.key]] = false;
});

document.querySelectorAll(".key").forEach((btn) => {
  const dir = btn.dataset.dir;
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    unlockAudio();
    if (dir) held[dir] = true;
    else if (btn.dataset.action === "burst") action();
    else start();
  });
  if (dir) {
    // Release on every way a finger can leave the key, or the ship keeps sliding.
    ["pointerup", "pointerleave", "pointercancel"].forEach((type) =>
      btn.addEventListener(type, () => (held[dir] = false))
    );
  }
});

pauseBtn.addEventListener("click", togglePause);
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  localStorage.setItem("starpatrol.sound", soundOn ? "on" : "off");
  updateSoundButton();
  unlockAudio();
});

// Drag anywhere on the screen: the ship moves as far as the finger does, so the finger
// needn't cover it. Tap to start, double tap for a star burst.
const board = canvas.parentElement;
let drag = null;
let lastTap = 0;

board.addEventListener("pointerdown", (e) => {
  unlockAudio();
  drag = { x: e.clientX, y: e.clientY, shipX, moved: 0 };
  board.setPointerCapture(e.pointerId);
});
board.addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y));
  if (state === "playing") moveShip(drag.shipX + (e.clientX - drag.x) / scale);
});
board.addEventListener("pointerup", () => {
  const tapped = drag && drag.moved < 10;
  drag = null;
  if (!tapped) return;
  if (state !== "playing") {
    start();
    return;
  }
  const now = performance.now();
  if (now - lastTap < 350) burst();
  lastTap = now;
});
board.addEventListener("pointercancel", () => (drag = null));

function letGo() {
  held.left = held.right = false;
  pause();
}
window.addEventListener("blur", letGo);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) letGo();
});
window.addEventListener("pagehide", saveBest); // leaving mid-game still keeps a new high score
window.addEventListener("resize", resize);

// ---------- boot ----------

updateSoundButton();
resize();
newGame();
pauseBtn.textContent = "Play";
showOverlay(
  '<div class="big">STAR PATROL</div><div>Guard the planet!</div>' +
    "<div>3 stars = star burst</div><div>Press 2, 5 or tap</div>"
);
requestAnimationFrame(frame);
