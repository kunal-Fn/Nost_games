"use strict";

// One small round worry. Throw it, poke it, drop it in a corner: it always comes back.
// There is no score and nothing to learn. Words and rules come from LEVEL (levels/*.js).
// Drawn small, in two colours, then scaled up so it looks like an old phone screen.

const RULES = LEVEL.rules;
const PIXEL_SIZE = 2.5; // screen px per drawn pixel
const GRAVITY = 1700; // everything below is in screen px and seconds
const MAX_THROW = 2000;
const THROUGH_WALL = 620; // sideways speed that takes it off the screen instead of bouncing
const PEEK_TIME = 0.75;
const LIGHT = [199, 240, 216];
const DARK = [67, 82, 61];

const board = document.getElementById("board");
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const lines = [...document.querySelectorAll(".words")];
const soundBtn = document.getElementById("sound");
const againBtn = document.getElementById("again");
const linkEl = document.getElementById("link");
const linksEl = document.getElementById("links");

let W, H, R; // board size and the worry's radius
let it; // the worry
let phase; // intro, play, empty (gone, first line), back (second line, still playable)
let time, phaseTime, finger, dust;
let soundOn = load("worries.sound") !== "off";

// ---------- round ----------

function reset() {
  it = {
    x: W / 2, y: H - R,
    vx: 0, vy: 0,
    angle: 0,
    squash: 1, squashV: 0, // height, 1 is round; springs back
    mode: "free", // free, held, gone, peek
    timer: 0,
    idle: 0,
    side: "left",
    lookX: 0, lookY: 0,
    blinkIn: 2, ouch: 0,
    throws: 0,
    backFor: 0,
  };
  phase = "intro";
  time = phaseTime = 0;
  finger = null;
  dust = [];
  say(LEVEL.opening, "", "");
  againBtn.textContent = "";
  linksEl.classList.add("quiet");
}

function say(...texts) {
  lines.forEach((el, i) => {
    if (texts[i]) el.textContent = texts[i];
    el.classList.toggle("quiet", !texts[i]);
  });
}

// ---------- what it does ----------

function hop(vx, vy) {
  it.vx = vx;
  it.vy = vy;
  it.idle = 0;
  it.squash = 1.25;
  chirp(420 + Math.random() * 120, 0.07);
}

function leave() {
  const speed = Math.hypot(it.vx, it.vy);
  const [gentle, hard] = RULES.awayFor;
  const force = clamp((speed - THROUGH_WALL) / (MAX_THROW - THROUGH_WALL), 0, 1);
  it.side = it.x < W / 2 ? "left" : "right";
  it.mode = "gone";
  it.timer = gentle + (hard - gentle) * force;
  it.throws++;
  slide(700, 180, 0.3);
  if (phase === "play" && time >= RULES.seconds) {
    phase = "empty";
    phaseTime = 0;
  }
}

// Eyes first, from any side but the one it left by.
function peek() {
  const sides = ["left", "right", "top", "bottom"].filter((s) => s !== it.side);
  it.side = phase === "empty" ? "left" : sides[Math.floor(Math.random() * sides.length)];
  it.mode = "peek";
  it.timer = 0;
  it.vx = it.vy = 0;
  it.angle = { left: 0.35, right: -0.35, top: Math.PI, bottom: 0 }[it.side];
  it.along = 0.25 + Math.random() * 0.5;
  placePeek();
  chirp(520, 0.06);
  setTimeout(() => chirp(700, 0.08), 110);
}

function placePeek() {
  const out = clamp(it.timer / 0.2, 0, 1) * R * 1.05 - R; // how far its middle is inside
  if (it.side === "left") [it.x, it.y] = [out, H * (0.3 + it.along * 0.6)];
  if (it.side === "right") [it.x, it.y] = [W - out, H * (0.3 + it.along * 0.6)];
  if (it.side === "top") [it.x, it.y] = [W * it.along, out];
  if (it.side === "bottom") [it.x, it.y] = [W * it.along, H - out];
}

function jumpIn() {
  const inward = { left: 1, right: -1 }[it.side] || (it.x < W / 2 ? 1 : -1) * 0.4;
  it.mode = "free";
  it.x = clamp(it.x, 0, W);
  // The more it's been thrown, the keener it is.
  hop(inward * Math.min(420, 200 + it.throws * 25), it.side === "top" ? 60 : it.side === "bottom" ? -950 : -380);
}

// Poked while peeking: it ducks, and pops up somewhere else.
function duck() {
  it.mode = "gone";
  it.timer = 0.3;
  squeak();
}

function poke(x) {
  squeak();
  it.ouch = 0.35;
  hop((it.x >= x ? 1 : -1) * (90 + Math.random() * 120), -560);
  it.squash = 0.55;
}

function letGo(vx, vy) {
  const speed = Math.hypot(vx, vy);
  const scale = speed > MAX_THROW ? MAX_THROW / speed : 1;
  it.mode = "free";
  it.idle = 0;
  it.vx = vx * scale;
  it.vy = vy * scale;
  if (speed > 300) slide(300, 300 + speed * 0.4, 0.12);
}

function slipOut() {
  finger = null;
  letGo((Math.random() < 0.5 ? -1 : 1) * 260, -800);
  it.ouch = 0.3;
  it.squash = 1.5;
  squeak();
}

function finish() {
  phase = "back";
  phaseTime = 0;
  say("", LEVEL.closing[0], LEVEL.closing[1]);
  againBtn.textContent = "Play again";
  slide(330, 440, 0.5);
}

// ---------- simulation ----------

function update(dt) {
  phaseTime += dt;
  if (phase === "play") {
    time += dt;
    if (time > 1.6) say("", "", "");
  }
  if (phase === "empty" && phaseTime > 1.1) say("", LEVEL.closing[0], "");

  if (phase === "back" && phaseTime > 2.5) linksEl.classList.remove("quiet");
  // Back on screen for a moment: the second line, even if it's already being thrown again.
  if (phase === "empty" && (it.mode === "free" || it.mode === "held")) {
    it.backFor += dt;
    if (it.backFor > 1.3) finish();
  }

  it.timer += it.mode === "gone" ? -dt : dt;
  it.ouch = Math.max(0, it.ouch - dt);
  it.blinkIn -= dt;
  if (it.blinkIn < -0.12) it.blinkIn = 1.5 + Math.random() * 2.5;

  // Squash springs back to round, with a wobble.
  it.squashV += ((1 - it.squash) * 420 - it.squashV * 11) * dt;
  it.squash = clamp(it.squash + it.squashV * dt, 0.45, 1.6);

  if (it.mode === "held") updateHeld(dt);
  else if (it.mode === "free") updateFree(dt);
  else if (it.mode === "gone") {
    // The empty screen is held long enough to read the first closing line.
    if (phase === "empty" ? phaseTime > 4.2 : it.timer <= 0) peek();
  } else {
    placePeek();
    if (it.timer > PEEK_TIME + (phase === "empty" ? 0.6 : 0)) jumpIn();
  }

  look(dt);
  dust.forEach((d) => {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.life -= dt;
  });
  dust = dust.filter((d) => d.life > 0);
}

function updateHeld(dt) {
  if (!finger) return;
  const k = 1 - Math.exp(-28 * dt);
  const dx = finger.x - it.x;
  it.x += dx * k;
  it.y += (Math.min(finger.y, H - R * 0.8) - it.y) * k;
  const squirm = it.timer / RULES.slipsAfter;
  it.angle = clamp(dx * 0.02, -0.6, 0.6) + Math.sin(it.timer * 22) * 0.25 * squirm;
  if (it.timer > RULES.slipsAfter) slipOut();
}

function updateFree(dt) {
  it.vy += GRAVITY * dt;
  it.x += it.vx * dt;
  it.y += it.vy * dt;

  // Sides: a hard throw goes through, anything softer bounces.
  const wall = it.x < R ? 1 : it.x > W - R ? -1 : 0;
  if (wall && it.vx * wall < 0) {
    if (Math.abs(it.vx) < THROUGH_WALL) {
      it.x = wall > 0 ? R : W - R;
      thud(Math.abs(it.vx));
      it.vx *= -0.75;
      it.squash = 1.4;
    } else if (it.x < -R * 1.3 || it.x > W + R * 1.3) {
      leave();
      return;
    }
  }

  // The top is open: thrown up, it drops back in by itself.
  const floor = H - R;
  if (it.y >= floor) {
    it.y = floor;
    if (it.vy > 140) {
      thud(it.vy);
      it.squash = Math.max(0.5, 1 - it.vy / 2200);
      it.vy *= -RULES.bounce;
    } else {
      it.vy = 0;
      rest(dt);
    }
    it.vx *= Math.exp(-1.2 * dt);
  }

  // Tumbles in the air, gets its feet under it near the ground.
  const flying = floor - it.y > R * 0.6;
  if (flying) it.angle += (it.vx / R) * 0.5 * dt;
  else {
    const turn = Math.atan2(Math.sin(it.angle), Math.cos(it.angle));
    it.angle = turn * Math.exp(-14 * dt);
  }
}

// On the ground: catches its breath, then makes for the middle, or just fidgets.
function rest(dt) {
  it.vx *= Math.exp(-5 * dt);
  it.idle += dt;
  const off = W / 2 - it.x;

  if (phase === "play" && time > RULES.seconds + 1.5) {
    // Time's up and nobody has thrown it: it wanders off on its own.
    if (it.idle > 0.4) hop((off > 0 ? -1 : 1) * (THROUGH_WALL + 60), -420);
    return;
  }
  if (Math.abs(off) > W * 0.12) {
    if (it.idle > 0.7) hop(clamp(off * 0.85, -230, 230), -430);
    return;
  }
  if (it.idle > (phase === "back" ? 5 : 1.9)) {
    hop((Math.random() - 0.5) * 80, phase === "back" ? -200 : -330);
  }
}

// Watches the finger, or where it's going, or you.
function look(dt) {
  let x = 0;
  let y = 0;
  if (it.mode === "peek") {
    const a = Math.atan2(H / 2 - it.y, W / 2 - it.x);
    [x, y] = [Math.cos(a), Math.sin(a)];
  } else if (finger && it.mode === "free") {
    const d = Math.hypot(finger.x - it.x, finger.y - it.y) || 1;
    [x, y] = [(finger.x - it.x) / d, (finger.y - it.y) / d];
  } else if (it.mode === "free" && it.idle === 0) {
    [x, y] = [clamp(it.vx / 400, -1, 1), clamp(it.vy / 600, -1, 1)];
  } else if (it.mode === "free" && phase !== "back") {
    x = Math.sin(it.idle * 2.2) * 0.8;
  }
  const k = 1 - Math.exp(-14 * dt);
  it.lookX += (x - it.lookX) * k;
  it.lookY += (y - it.lookY) * k;
}

function thud(speed) {
  if (speed < 160) return;
  tone(150 + Math.min(300, speed * 0.18), 0.07, 0.09);
  const n = Math.min(8, Math.floor(speed / 130));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI;
    dust.push({ x: it.x, y: Math.min(H - 3, it.y + R * 0.8), vx: Math.cos(a) * 130, vy: -Math.sin(a) * 90, life: 0.15 + Math.random() * 0.25 });
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// ---------- drawing ----------

function resize() {
  const oldW = W;
  const oldH = H;
  W = board.clientWidth;
  H = board.clientHeight;
  R = Math.min(W * 0.15, H * 0.12);
  canvas.width = Math.ceil(W / PIXEL_SIZE);
  canvas.height = Math.ceil(H / PIXEL_SIZE);
  if (it) {
    it.x *= W / oldW;
    it.y = Math.min(it.y * (H / oldH), H - R);
  }
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(1 / PIXEL_SIZE, 1 / PIXEL_SIZE);
  ctx.fillStyle = ctx.strokeStyle = "#000";
  dust.forEach((d) => ctx.fillRect(d.x, d.y, 4, 4));
  if (it.mode !== "gone") {
    drawShadow();
    drawWorry();
  }
  twoColours();
}

function drawShadow() {
  if (it.mode === "peek") return;
  const height = clamp((H - R - it.y) / H, 0, 1);
  const half = R * (0.95 - height * 0.7);
  for (let x = -half; x < half; x += PIXEL_SIZE * 2) ctx.fillRect(it.x + x, H - PIXEL_SIZE, PIXEL_SIZE, PIXEL_SIZE);
}

function drawWorry() {
  const sy = it.squash;
  const sx = 1 / Math.sqrt(sy);
  const grounded = it.mode === "free" && it.y >= H - R - 2;
  ctx.save();
  // Squash from the feet up when it's standing, from the middle otherwise.
  ctx.translate(it.x, it.y + (grounded ? R * (1 - sy) : 0));
  ctx.scale(sx, sy);
  ctx.rotate(it.angle);

  // A scribble of hair, two feet and a round body.
  ctx.lineWidth = R * 0.09;
  ctx.lineCap = "round";
  [-0.5, -0.1, 0.3].forEach((a, i) => {
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * R * 0.8, -Math.cos(a) * R * 0.8);
    ctx.quadraticCurveTo(Math.sin(a) * R * 1.2, -R * 1.25, Math.sin(a) * R * 1.1 + (i - 0.6) * R * 0.2, -R * (1.2 + (i % 2) * 0.12));
    ctx.stroke();
  });
  const kick = it.mode === "held" ? Math.sin(it.timer * 18) * 0.12 : 0;
  ellipse(-0.42, 0.88 + kick, 0.22, 0.13);
  ellipse(0.42, 0.88 - kick, 0.22, 0.13);
  ellipse(0, 0, 0.92, 0.92);

  const content = phase === "back" && it.mode === "free" && it.idle > 0.6;
  // Eyes follow the world, not its own spin, so turn the look back by its angle.
  const c = Math.cos(-it.angle);
  const s = Math.sin(-it.angle);
  const px = (it.lookX * c - it.lookY * s) * 0.12;
  const py = (it.lookX * s + it.lookY * c) * 0.12;
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineWidth = R * 0.1;
  [-0.34, 0.34].forEach((x) => {
    if (it.ouch > 0) {
      const d = x < 0 ? 1 : -1; // > <
      path([x - d * 0.16, -0.32], [x + d * 0.14, -0.16], [x - d * 0.16, 0]);
    } else if (content) {
      path([x - 0.2, -0.06], [x, -0.26], [x + 0.2, -0.06]); // ^ ^
    } else if (it.blinkIn < 0) {
      path([x - 0.2, -0.14], [x + 0.2, -0.14]);
    } else {
      const wide = it.mode === "held" || it.mode === "peek" ? 0.33 : 0.29;
      ellipse(x, -0.16, wide, wide);
      ctx.fillStyle = "#000";
      ellipse(x + px, -0.16 + py, 0.15, 0.15);
      ctx.fillStyle = "#fff";
    }
  });
  if (content) path([-0.2, 0.36], [0, 0.48], [0.2, 0.36]);
  else if (it.mode === "held" || (it.mode === "free" && it.y < H - R * 2)) ellipse(0, 0.44, 0.12, 0.15);
  else path([-0.13, 0.42], [0.13, 0.42]);
  ctx.restore();
}

function ellipse(x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x * R, y * R, rx * R, ry * R, 0, 0, Math.PI * 2);
  ctx.fill();
}

function path(...points) {
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x * R, y * R));
  ctx.stroke();
}

function twoColours() {
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = data[i] > 127 ? LIGHT : DARK;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
  ctx.putImageData(image, 0, 0);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0, now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------- sound and storage ----------

let audio = null;

function unlockAudio() {
  // Browsers only allow audio after a user gesture, so it's created on the first touch.
  if (!audio && window.AudioContext) audio = new AudioContext();
  if (audio && audio.state === "suspended") audio.resume();
}

function tone(from, seconds, volume, to = from) {
  if (!soundOn || !audio) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.linearRampToValueAtTime(0, t + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(t + seconds);
}

const chirp = (freq, seconds) => tone(freq, seconds, 0.07, freq * 1.3);
const slide = (from, to, seconds) => tone(from, seconds, 0.07, to);

function squeak() {
  tone(700, 0.08, 0.1, 1250);
  setTimeout(() => tone(1250, 0.1, 0.1, 650), 80);
}

// Storage throws in some previews and private modes; the game works without it.
function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not saved; nothing else to do.
  }
}

function updateSoundButton() {
  soundBtn.textContent = `Sound: ${soundOn ? "on" : "off"}`;
}

// ---------- input ----------

let trail = []; // recent finger positions, for the throw
let touchStart = null;

function where(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp };
}

board.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary) return;
  e.preventDefault();
  unlockAudio();
  board.setPointerCapture(e.pointerId);
  const p = where(e);
  finger = p;
  trail = [p];
  touchStart = null;
  if (phase === "intro") phase = "play";
  const near = Math.hypot(p.x - it.x, p.y - it.y) < R * 1.5;
  if (it.mode === "peek" && near && phase !== "empty") {
    duck();
  } else if (it.mode === "free" && near) {
    touchStart = p;
    it.mode = "held";
    it.timer = 0;
    it.squash = 0.85;
    chirp(600, 0.05);
  } else if (it.mode === "free" && it.y > H - R * 2) {
    // Touched somewhere else: it comes to see.
    hop(clamp((p.x - it.x) * 1.5, -330, 330), -600);
  }
});

board.addEventListener("pointermove", (e) => {
  if (!finger || !e.isPrimary) return;
  finger = where(e);
  trail.push(finger);
  trail = trail.filter((p) => finger.t - p.t < 100);
});

board.addEventListener("pointerup", (e) => {
  if (!finger || !e.isPrimary) return;
  const p = where(e);
  const held = it.mode === "held" && touchStart;
  finger = null;
  if (!held) return;
  const moved = Math.hypot(p.x - touchStart.x, p.y - touchStart.y);
  const total = p.t - touchStart.t;
  if (moved < 12 && total < 250) {
    it.mode = "free";
    poke(p.x);
    return;
  }
  // Speed over the last moments; over the whole touch if it was one quick swipe.
  const from = total < 300 ? touchStart : trail.find((q) => p.t - q.t < 100) || p;
  const seconds = Math.max(8, p.t - from.t) / 1000;
  letGo((p.x - from.x) / seconds, (p.y - from.y) / seconds);
  // Carried past the edge and left there.
  if (p.x < 0 || p.x > W) it.vx = (p.x < 0 ? -1 : 1) * Math.max(THROUGH_WALL + 40, Math.abs(it.vx));
});

board.addEventListener("pointercancel", () => {
  finger = null;
  if (it.mode === "held") letGo(0, 0);
});
board.addEventListener("contextmenu", (e) => e.preventDefault());

// Keyboard: arrows throw, Space pokes.
document.addEventListener("keydown", (e) => {
  const throwBy = { ArrowLeft: [-900, -500], ArrowRight: [900, -500], ArrowUp: [0, -1300] }[e.key];
  if (e.repeat || e.target.closest?.("button") || (!throwBy && e.key !== " ")) return;
  e.preventDefault();
  unlockAudio();
  if (phase === "intro") phase = "play";
  if (it.mode !== "free") return;
  if (throwBy) letGo(...throwBy);
  else poke(it.x + (Math.random() - 0.5));
});

linksEl.addEventListener("pointerdown", (e) => e.stopPropagation()); // a tap here is not a throw
againBtn.addEventListener("click", () => {
  if (phase === "back") reset();
});
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  save("worries.sound", soundOn ? "on" : "off");
  updateSoundButton();
  unlockAudio();
});
window.addEventListener("resize", resize);

// ---------- boot ----------

document.title = LEVEL.title;
linkEl.textContent = LEVEL.link.text;
linkEl.href = LEVEL.link.url;
updateSoundButton();
resize();
reset();
requestAnimationFrame(frame);
