"use strict";

// Above the wall, a perfectly calm face. Below it, feelings push up, and the player's thumb
// keeps them out of sight: tap the small ones, hold the stubborn ones, drag back the ones that
// slip round the side. They never go away, they only lie at the bottom until they rise again.
// If one gets through, the face stays calm but trembles, the eyes lean closer, and the story
// waits until it's put back. At the end nobody is watching, and all of them can go.
//
// Words, timing and kinds of feelings come from LEVEL (level.js); the screen, sounds and
// creature from ../shared/lcd.js. press(), slide() and lift() are the thumb.

const REACH = 46; // px around the thumb in which it finds something to press

const board = document.getElementById("board");
const screenView = createScreen(document.getElementById("game"));
const { ctx } = screenView;
const openingEl = document.getElementById("opening");
const closingEls = [...document.querySelectorAll(".closing")];
const linksEl = document.getElementById("links");
const linkEl = document.getElementById("link");
const againBtn = document.getElementById("again");
const sound = createSound(document.getElementById("sound"), "perfectlycalm.sound");
const LAST_ARRIVAL = LEVEL.arrivals[LEVEL.arrivals.length - 1][0];

let W, H, R, wallY; // sizes; R is the creature's radius
let me; // the creature
let feelings; // { kind, way, shape, x, y, size, mode, ... }
let watchers;
let clock, script, started, ended;
let playTime; // moves only while nothing has got through
let delta = 0; // seconds since the last frame
let next; // index into LEVEL.arrivals
let strain; // 0 is all hidden, 1 is plenty showing: the tremble, and how close the eyes lean
let idleFor; // seconds since the last touch
let wallDrop; // 0 is up, 1 is lowered at the end
let learned; // ways of pressing the player has managed so far
const fingers = new Map(); // pointer id -> { x, y, feeling }
let marks; // where the thumb is, and fading out where it was

// ---------- the story, step by step ----------

function reset() {
  me = { face: "calm", faceFor: 0, blinkIn: 2, lookX: 0, lookY: 0, focus: null, breath: 0, slump: 0 };
  feelings = [];
  watchers = [];
  marks = [];
  clock = playTime = strain = idleFor = wallDrop = next = 0;
  started = ended = false;
  learned = new Set();
  fingers.clear();
  show(openingEl, true);
  closingEls.forEach((el) => show(el, false));
  show(linksEl, false);
  againBtn.textContent = "";
  script = story();
}

function* story() {
  arrive();
  while (!learned.size) yield; // the first one pushes patiently until it's pressed down
  started = true;

  // Over once every feeling has come, and every one of them has been put back.
  while (next < LEVEL.arrivals.length || feelings.some(isUp)) {
    if (!feelings.some(isShowing)) playTime += delta;
    if (playTime > 2.2) show(openingEl, false);
    if (playTime > (LEVEL.eyesAt[watchers.length] ?? Infinity)) addWatcher();
    if (next < LEVEL.arrivals.length && playTime >= LEVEL.arrivals[next][0]) arrive();
    yield;
  }
  yield* satisfied();
  yield* lettingGo();
  yield* ending();
}

function arrive() {
  const [, kind, where] = LEVEL.arrivals[next];
  const { shape, way, size, most } = LEVEL.kinds[kind];
  const same = feelings.filter((f) => f.kind === kind);
  const resting = same.filter((f) => f.mode === "rest");
  // Often it's one that was pushed down before.
  let f = resting[0];
  if (!f || (same.length < most && next % 2 === 0)) {
    f = { kind, shape, way, x: W * where, y: H * 1.1, squash: 1, wobble: next * 1.7, done: 0, turn: 0 };
    feelings.push(f);
  }
  // Moved to the end, so the one that rests longest is the next to come back.
  feelings.splice(feelings.indexOf(f), 1);
  feelings.push(f);
  f.size = W * size * grown(LEVEL.growth);
  f.side = where < 0.5 ? -1 : 1;
  f.toX = way === "drag" ? W * (where < 0.5 ? 0.1 : 0.9) : W * where;
  f.riseTime = grown(LEVEL.riseTime);
  f.pushTime = grown(LEVEL.pushTime);
  f.holdTime = grown(LEVEL.holdTime);
  f.first = next === 0;
  f.mode = "rise";
  f.done = 0;
  next++;
}

// The eyes have seen what they came to see.
function* satisfied() {
  yield* wait(0.35);
  for (const w of watchers) {
    w.happy = true;
    w.mark = 1;
    sound.tone(523, 0.12, 0.05, 587);
    yield* wait(0.22);
  }
  yield* wait(0.6);
  for (const w of watchers) {
    w.toY = -H * 0.2;
    yield* wait(0.18);
  }
  yield* wait(0.7);
  watchers = [];
}

// Slow and tired: the wall comes down, the eyes close, and one by one everything it was
// holding floats up and away.
function* lettingGo() {
  me.face = "rest";
  me.letGo = true;
  sound.tone(330, 1.4, 0.07, 196);
  yield* wait(0.7);
  const notes = [262, 294, 330, 392, 440, 392, 330];
  for (const [i, f] of feelings.entries()) {
    f.mode = "free";
    f.freeFor = 0;
    sound.tone(notes[i % notes.length], 0.7, 0.045);
    yield* wait(0.24);
  }
  yield* wait(1.3);
}

function* ending() {
  show(closingEls[0], true);
  yield* wait(2.2);
  show(closingEls[1], true);
  yield* wait(1.2);
  ended = true;
  againBtn.textContent = "Play again";
  yield* wait(1.4);
  show(linksEl, true);
  for (;;) yield;
}

function* wait(seconds) {
  const until = clock + seconds;
  while (clock < until) yield;
}

function addWatcher() {
  const k = watchers.length;
  watchers.push({
    x: W / 2, y: -H * 0.1, r: 0, lid: 0.2, happy: false, mark: 0, shown: 0,
    lookX: 0, lookY: 0.5, blinkIn: 1 + Math.random() * 2, brow: 0,
  });
  const count = watchers.length;
  const places = { 1: [0.5], 2: [0.29, 0.71], 3: [0.19, 0.5, 0.81] }[count];
  watchers.forEach((w, i) => {
    w.toX = W * places[i];
    w.toY = H * [0.115, 0.105, 0.12][i];
    w.toR = Math.min(W * 0.064, H * 0.042) * [1, 0.88, 0.95][i] * { 1: 1.35, 2: 1.2, 3: 1 }[count];
  });
  watchers[k].x = watchers[k].toX;
  sound.tone(330 + k * 40, 0.12, 0.05, 392 + k * 40);
}

const grown = ([from, to]) => mix(from, to, clamp(playTime / LAST_ARRIVAL, 0, 1));
const isUp = (f) => ["rise", "push", "out", "held"].includes(f.mode);
const isShowing = (f) => f.mode === "out";

// ---------- the thumb ----------

function press(id, x, y) {
  sound.unlock();
  idleFor = 0;
  const finger = { x, y, feeling: null };
  fingers.set(id, finger);
  marks.push({ id, x, y, life: 1 });
  if (ended) {
    comfort(x, y);
    return;
  }
  // Whatever is nearest; one that shows, or is about to, comes first.
  const urgency = { out: 14, push: 7, rise: 0 };
  const near = feelings
    .filter((f) => f.mode in urgency)
    .map((f) => ({ f, d: Math.hypot(f.x - x, f.y - y) - urgency[f.mode] }))
    .filter(({ f, d }) => d < Math.max(REACH, f.size * 0.85))
    .sort((a, b) => a.d - b.d)[0];
  if (!near) return;
  const { f } = near;
  if (f.way === "tap") {
    putBack(f);
    return;
  }
  finger.feeling = f;
  f.from = f.mode;
  f.mode = "held";
  f.dx = f.x - x;
  f.dy = f.y - y;
  f.squash = 0.8;
  sound.tone(165, 0.12, 0.07, 140);
}

function slide(id, x, y) {
  const finger = fingers.get(id);
  if (!finger) return;
  idleFor = 0;
  finger.x = x;
  finger.y = y;
  const mark = marks.find((m) => m.id === id);
  if (mark) Object.assign(mark, { x, y });
}

function lift(id) {
  const finger = fingers.get(id);
  if (!finger) return;
  fingers.delete(id);
  const mark = marks.find((m) => m.id === id);
  if (mark) mark.id = null;
  const f = finger.feeling;
  if (!f || f.mode !== "held") return;
  if (f.way === "drag" && isInside(f)) putBack(f);
  else {
    // Let go too soon: it comes straight back up.
    f.mode = f.y < wallY ? "out" : "rise";
    f.squash = 1.25;
  }
}

const isInside = (f) => f.x > W * 0.24 && f.x < W * 0.76 && f.y > wallY + f.size * 0.3;

// Down among the others again. Not gone.
function putBack(f) {
  fingers.forEach((finger) => finger.feeling === f && (finger.feeling = null));
  f.mode = "sink";
  f.squash = 0.55;
  f.done = 0;
  learned.add(f.way);
  sound.tone({ tap: 262, hold: 196, drag: 233 }[f.way], 0.16, 0.09, 130);
}

// After the end, a touch is only a touch.
function comfort(x, y) {
  if (Math.hypot(x - W / 2, y - creatureY()) > R * 1.8) return;
  me.face = "happy";
  me.faceFor = 1.6;
  sound.tone(392, 0.2, 0.05, 440);
}

// ---------- simulation ----------

function update(dt) {
  delta = dt;
  clock += dt;
  idleFor = fingers.size ? 0 : idleFor + dt;
  script.next();
  feelings.forEach((f) => updateFeeling(f, dt));
  feelings = feelings.filter((f) => !f.gone);

  const showing = feelings.filter(isShowing).length;
  const target = Math.min(1, showing * 0.65);
  const before = strain;
  strain = clamp(strain + clamp(target - strain, -2 * dt, 0.9 * dt), 0, 1);
  if (strain > 0.3 && Math.floor(clock * 5) !== Math.floor((clock - dt) * 5)) {
    sound.tone(150 + strain * 30, 0.09, 0.045 * strain, 140);
  }
  if (before > 0.3 && strain <= 0.3) sound.tone(294, 0.2, 0.05, 392); // steady again

  updateCreature(dt);
  watchers.forEach((w) => updateWatcher(w, dt));
  marks.forEach((m) => m.id === null && (m.life -= dt * 3));
  marks = marks.filter((m) => m.life > 0);
}

function updateFeeling(f, dt) {
  f.wobble += dt;
  f.squash = mix(f.squash, 1, 1 - Math.exp(-7 * dt));
  if (f.mode === "rise") {
    f.y -= ((H * 1.02 - wallY) / f.riseTime) * dt;
    const k = 1 - Math.exp(-(f.way === "drag" ? 2.6 : 3.5) * dt);
    f.x = mix(f.x, f.toX, k);
    if (f.y <= wallY + f.size * 0.5) {
      f.mode = "push";
      f.pushed = 0;
    }
  } else if (f.mode === "push") {
    f.pushed += dt / f.pushTime;
    f.x = mix(f.x, f.toX, 1 - Math.exp(-5 * dt));
    f.y = wallY + f.size * (0.56 - Math.min(1, f.pushed) * 0.06) + Math.sin(f.wobble * 9) * 1.5;
    // The very first one waits; there's nothing to miss before the player has begun.
    if (f.pushed >= 1 && !(f.first && !started)) {
      f.mode = "out";
      f.squash = 1.3;
      sound.tone(311, 0.16, 0.05, 370);
    }
  } else if (f.mode === "out") {
    // Over the wall, beside the face, where it can be seen.
    const beside = W / 2 + (f.x < W / 2 ? -1 : 1) * (R * 1.15 + f.size * 0.45);
    const x = Math.abs(f.x - W / 2) < Math.abs(beside - W / 2) ? beside : f.x;
    const k = 1 - Math.exp(-6 * dt);
    f.x = mix(f.x, x, k);
    f.y = mix(f.y, wallY - f.size * 0.4 + Math.sin(f.wobble * 3) * 3, k);
  } else if (f.mode === "held") {
    const finger = [...fingers.values()].find((g) => g.feeling === f);
    if (!finger) f.mode = "rise";
    else if (f.way === "hold") {
      f.done += dt / f.holdTime;
      f.squash = 0.72 + Math.sin(f.wobble * 30) * 0.05 * (1 - f.done);
      // Pushed down while the thumb stays, a little at a time.
      f.dy = mix(f.dy, 0, 1 - Math.exp(-6 * dt));
      f.x = mix(f.x, finger.x, 1 - Math.exp(-10 * dt));
      f.y = mix(f.y, Math.max(finger.y + f.dy, wallY + f.size * 0.45) + f.done * 10, 1 - Math.exp(-10 * dt));
      if (Math.floor(f.done * 5) !== Math.floor((f.done - dt / f.holdTime) * 5)) sound.tone(120 - f.done * 20, 0.1, 0.07);
      if (f.done >= 1) putBack(f);
    } else {
      const k = 1 - Math.exp(-22 * dt);
      f.x = mix(f.x, finger.x + f.dx, k);
      f.y = mix(f.y, finger.y + f.dy, k);
      f.squash = 0.88;
      if (isInside(f) && f.x > W * 0.33 && f.x < W * 0.67) putBack(f);
    }
  } else if (f.mode === "sink" || f.mode === "rest") {
    const [x, y] = restingPlace(f);
    const k = 1 - Math.exp(-(f.mode === "sink" ? 6 : 3) * dt);
    f.x = mix(f.x, x, k);
    f.y = mix(f.y, y, k);
    if (Math.abs(f.y - y) < 4) f.mode = "rest";
  } else if (f.mode === "free") {
    f.freeFor += dt;
    f.y -= H * Math.min(0.17, 0.05 + f.freeFor * 0.07) * dt;
    f.x += (Math.sin(f.wobble * 1.3) * 10 + (f.x < W / 2 ? -7 : 7)) * dt;
    if (f.y < H * 0.3) f.fade = (f.fade ?? 1) - dt * 0.9;
    if (f.fade <= 0) f.gone = true;
  }
}

function restingPlace(f) {
  const i = feelings.indexOf(f);
  const n = Math.max(1, feelings.length - 1);
  return [W * (0.16 + (0.68 * i) / n), H * (0.945 - (i % 2) * 0.03)];
}

// At the end everything settles lower, which also leaves room for the words.
const settled = () => wallDrop * H * 0.12;
const creatureY = () => wallY - R * 0.62 + settled();

function updateCreature(dt) {
  me.blinkIn -= dt;
  if (me.blinkIn < -0.12) me.blinkIn = 2.5 + Math.random() * 3;
  if (me.faceFor > 0) {
    me.faceFor -= dt;
    if (me.faceFor <= 0) me.face = "rest";
  }
  if (me.letGo) {
    wallDrop = mix(wallDrop, 1, 1 - Math.exp(-1.6 * dt));
    me.slump = mix(me.slump, 1, 1 - Math.exp(-1.2 * dt));
    me.breath += dt * 1.9;
  }
}

function updateWatcher(w, dt) {
  const k = 1 - Math.exp(-6 * dt);
  // They lean in when it trembles.
  w.x = mix(w.x, mix(w.toX, W / 2, strain * 0.03), k);
  w.y = mix(w.y, w.toY + strain * H * 0.1, k);
  w.r = mix(w.r, w.toR * (1 + strain * 0.05), k);
  w.shown = mix(w.shown, w.mark, 1 - Math.exp(-16 * dt));
  w.blinkIn -= dt;
  if (w.blinkIn < -0.12) w.blinkIn = 1.5 + Math.random() * 3;
  w.lid = mix(w.lid, w.blinkIn < 0 ? 1 : 0.12, 1 - Math.exp(-(w.blinkIn < 0 ? 30 : 9) * dt));
  w.brow = mix(w.brow, strain > 0.25 ? 1 : 0, k);
  // At the face, or at whatever is showing beside it.
  const showing = feelings.find(isShowing);
  const dx = (showing ? showing.x : W / 2) - w.x;
  const dy = (showing ? showing.y : wallY - R) - w.y;
  const d = Math.hypot(dx, dy) || 1;
  w.lookX = mix(w.lookX, dx / d, k);
  w.lookY = mix(w.lookY, dy / d, k);
}

// ---------- drawing ----------

function resize() {
  const [oldW, oldH] = [W, H];
  W = board.clientWidth;
  H = board.clientHeight;
  R = Math.min(W * 0.155, H * 0.095);
  wallY = H * 0.5;
  screenView.resize(W, H);
  // Positions depend on the size, so a rotated phone starts over.
  if (me && (Math.abs(W - oldW) > 2 || Math.abs(H - oldH) > 60)) reset();
}

function draw() {
  screenView.begin();
  drawFace();
  const inFront = (f) => f.mode === "out" || f.mode === "free" || f.y < wallY;
  feelings.filter((f) => !inFront(f)).forEach(drawFeeling);
  drawWall();
  feelings.filter(inFront).forEach(drawFeeling);
  watchers.forEach(drawWatcher);
  drawHint();
  marks.forEach(drawMark);
  screenView.end();
}

function drawFace() {
  const breathing = me.letGo ? Math.sin(me.breath) * 0.035 : 0;
  const squash = 1 - me.slump * 0.05 + breathing;
  drawCreature(ctx, {
    ...me,
    // It doesn't move at all, whatever goes on below, unless something shows.
    x: W / 2 + Math.sin(clock * 47) * strain * R * 0.11,
    y: creatureY() + R * (1 - squash),
    r: R,
    angle: Math.sin(clock * 39) * strain * 0.05,
    squash,
    face: me.face === "calm" && me.blinkIn < 0 ? "blink" : me.face,
  });
}

// All that anyone up there ever sees over. It bulges where something pushes.
function drawWall() {
  const base = wallY + settled() + wallDrop * R * 0.4;
  const left = W * 0.2;
  const right = W * 0.8;
  // What's below stays below.
  ctx.fillStyle = "#fff";
  if (wallDrop < 0.98) ctx.fillRect(W / 2 - R, base, R * 2, R * 0.42 * (1 - wallDrop));
  feelings.filter((f) => f.mode !== "out" && f.mode !== "free" && f.y < base + R).forEach(drawFeeling);
  ctx.fillStyle = "#000";
  const pushing = feelings.filter((f) => f.mode === "push" && f.way !== "drag");
  for (let x = left; x < right; x += PIXEL_SIZE) {
    const lift = pushing.reduce((sum, f) => {
      const d = (x - f.x) / (f.size * 0.5);
      return sum + Math.exp(-d * d) * f.size * 0.11 * Math.min(1, f.pushed + 0.3);
    }, 0);
    ctx.fillRect(x, base - lift, PIXEL_SIZE + 0.5, PIXEL_SIZE * 2);
  }
}

function drawFeeling(f) {
  const fade = f.fade ?? 1;
  const small = f.mode === "rest" ? 0.72 : 1;
  const s = (f.size / 2) * small * (1 - f.done * 0.3) * Math.max(0, fade);
  if (s < 2) return;
  const breathe = 1 + Math.sin(f.wobble * (f.mode === "push" ? 9 : 2.5)) * 0.05;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale((1 / Math.sqrt(f.squash)) * breathe, f.squash / breathe);
  ctx.fillStyle = ctx.strokeStyle = "#000";
  if (f.shape === "tangle") {
    // Wound up tight, with a loose end like its hair.
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 0, s, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.sin(f.wobble * 1.5) * 0.2);
    ctx.lineWidth = Math.max(PIXEL_SIZE * 1.2, s * 0.13);
    const loop = (x, y, rx, ry, turn, from = 0, to = Math.PI * 2) => {
      ctx.beginPath();
      ctx.ellipse(x * s, y * s, rx * s, ry * s, turn, from, to);
      ctx.stroke();
    };
    loop(0, 0, 0.9, 0.86, 0);
    loop(0.02, 0, 0.88, 0.36, 0.7);
    loop(0, 0.02, 0.86, 0.34, -0.75);
    loop(0.78, -0.95, 0.28, 0.24, 0, Math.PI * 0.5, Math.PI * 1.6);
  } else {
    ctx.beginPath();
    if (f.shape === "drop") {
      ctx.moveTo(0, -s * 1.35);
      ctx.bezierCurveTo(s * 0.35, -s * 0.5, s, -s * 0.1, s * 0.92, s * 0.35);
      ctx.bezierCurveTo(s * 0.8, s * 1.15, -s * 0.8, s * 1.15, -s * 0.92, s * 0.35);
      ctx.bezierCurveTo(-s, -s * 0.1, -s * 0.35, -s * 0.5, 0, -s * 1.35);
    } else ctx.arc(0, 0, s, 0, Math.PI * 2);
    ctx.fill();
    // A soft shine, so it reads as round.
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(PIXEL_SIZE, s * 0.14);
    ctx.beginPath();
    ctx.arc(0, s * 0.1, s * 0.6, Math.PI * 1.08, Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.restore();
}

// Where the thumb is.
function drawMark(m) {
  ring(m.x, m.y, 21 + (1 - m.life) * 7, m.id === null ? m.life : 1);
}

function ring(x, y, r, strength = 1) {
  ctx.lineWidth = PIXEL_SIZE * (strength > 0.5 ? 1.2 : 0.8);
  [["#fff", r + PIXEL_SIZE * 1.2], ["#000", r], ["#fff", r - PIXEL_SIZE * 1.2]].forEach(([color, radius]) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
  });
}

// Shows a way of pressing the first time it's needed, and again after a rest. No words.
function drawHint() {
  if (fingers.size || me.letGo) return;
  const f = feelings.find((o) => isUp(o) && o.y < H * 0.86 && (!learned.has(o.way) || idleFor > 3));
  if (!f) return;
  const t = (clock % 1.6) / 1.6;
  const down = clamp(t / 0.22, 0, 1);
  let [x, y, r] = [f.x, f.y, mix(27, 15, down)];
  if (f.way === "tap" && t > 0.4) r = mix(15, 27, clamp((t - 0.4) / 0.25, 0, 1));
  if (f.way === "drag") {
    const go = clamp((t - 0.25) / 0.55, 0, 1);
    const [toX, toY] = [W / 2, wallY + H * 0.2];
    ctx.fillStyle = "#000";
    for (let i = 1; i <= 7; i++) ctx.fillRect(mix(f.x, toX, i / 7), mix(f.y, toY, i / 7), PIXEL_SIZE, PIXEL_SIZE);
    [x, y] = [mix(f.x, toX, go), mix(f.y, toY, go)];
  }
  ring(x, y, r);
}

function drawWatcher(w) {
  const { r } = w;
  if (r < PIXEL_SIZE * 2) return; // still growing in
  const openness = Math.max(0.1, 1 - w.lid);
  [-1, 1].forEach((side) => {
    const x = w.x + side * r * 1.12;
    ctx.fillStyle = ctx.strokeStyle = "#000";
    ctx.lineWidth = PIXEL_SIZE * 1.1;
    if (w.happy) {
      ctx.beginPath();
      ctx.arc(x, w.y + r * 0.35, r * 0.8, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      return;
    }
    ctx.beginPath();
    ctx.ellipse(x, w.y, r, r * openness, 0, 0, Math.PI * 2);
    ctx.fill();
    if (openness > 0.25) {
      ctx.save();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.ellipse(x, w.y, r - PIXEL_SIZE * 1.1, Math.max(0, r * openness - PIXEL_SIZE * 1.1), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(x + w.lookX * r * 0.42, w.y + w.lookY * r * 0.42, r * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const top = w.y - r * 1.35 - w.brow * r * (side < 0 ? 0.5 : 0.1);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.7, top + (side > 0 ? 0 : r * 0.25));
    ctx.lineTo(x + r * 0.7, top + (side > 0 ? r * 0.25 : 0));
    ctx.stroke();
  });
  if (w.shown > 0.05) {
    const m = r * 0.8 * w.shown;
    const y = w.y + r * 2.2;
    ctx.lineWidth = PIXEL_SIZE * 1.8;
    ctx.beginPath();
    ctx.moveTo(w.x - m, y);
    ctx.lineTo(w.x - m * 0.25, y + m * 0.7);
    ctx.lineTo(w.x + m, y - m * 0.8);
    ctx.stroke();
  }
}

function show(el, visible) {
  el.classList.toggle("quiet", !visible);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------- input ----------

function where(e) {
  const rect = board.getBoundingClientRect();
  return [e.clientX - rect.left - board.clientLeft, e.clientY - rect.top - board.clientTop];
}

board.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  press(e.pointerId, ...where(e));
});
board.addEventListener("pointermove", (e) => slide(e.pointerId, ...where(e)));
["pointerup", "pointercancel"].forEach((type) => board.addEventListener(type, (e) => lift(e.pointerId)));
board.addEventListener("contextmenu", (e) => e.preventDefault());

// Keyboard: Space presses whatever is highest, for as long as it's held.
document.addEventListener("keydown", (e) => {
  if (e.key !== " " || e.target.closest?.("button, a")) return;
  e.preventDefault();
  if (e.repeat) return;
  const f = feelings.filter((o) => ["rise", "push", "out"].includes(o.mode)).sort((a, b) => a.y - b.y)[0];
  if (!f) return;
  press("key", f.x, f.y);
  if (f.way === "drag") slide("key", W / 2, wallY + H * 0.2);
});
document.addEventListener("keyup", (e) => e.key === " " && lift("key"));

linksEl.addEventListener("pointerdown", (e) => e.stopPropagation());
againBtn.addEventListener("click", () => ended && reset());
window.addEventListener("resize", resize);

// ---------- boot ----------

document.title = LEVEL.title;
openingEl.textContent = LEVEL.opening;
closingEls.forEach((el, i) => (el.textContent = LEVEL.closing[i]));
linkEl.textContent = LEVEL.link.text;
linkEl.hidden = !LEVEL.link.url;
if (LEVEL.link.url) linkEl.href = LEVEL.link.url;
resize();
reset();
requestAnimationFrame(frame);
