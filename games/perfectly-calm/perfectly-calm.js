"use strict";

// Above the wall, a perfectly calm face. Below it, legs on a treadmill that keeps getting
// faster. The player's thumb does the running: rub or tap anywhere, harder and harder, and the
// face stays still. Ease off and it trembles, still calm, while the eyes lean closer; the story
// waits there until the thumb picks up again. The eyes only see the top, and they approve. At the end nobody is watching,
// and it can stop. Then the same rubbing that was the work becomes comfort.
// Words and rules come from LEVEL (level.js); screen, sounds and creature from ../shared/lcd.js.

const TAP_WORTH = 0.32; // a tap counts as this much rubbing, in screen widths

const board = document.getElementById("board");
const screenView = createScreen(document.getElementById("game"));
const { ctx } = screenView;
const openingEl = document.getElementById("opening");
const closingEls = [...document.querySelectorAll(".closing")];
const linksEl = document.getElementById("links");
const linkEl = document.getElementById("link");
const againBtn = document.getElementById("again");
const sound = createSound(document.getElementById("sound"), "perfectlycalm.sound");

let W, H, R, wallY, beltY; // sizes; R is the creature's radius
let me; // the creature
let belt; // { speed, wanted, offset }: speeds in screen widths of rubbing per second
let watchers, weights, drops;
let delta = 0; // seconds since the last frame
let clock, playTime, script, started, ended;
let effort; // how hard the thumb is working right now, smoothed
let rubbed; // rubbing since the last frame
let idleFor; // seconds since the last rub
let strain; // 0 is keeping up, 1 is not keeping up at all: the tremble, and how close the eyes lean
const fingers = new Map(); // pointer id -> last position, so two thumbs work too

// ---------- the story, step by step ----------

function reset() {
  me = {
    x: W / 2, lag: 0, // 0 keeps up, 1 is as far behind as it gets
    step: 0, // where its legs are in their stride
    drop: 0, // 0 up at the wall, 1 down on the belt
    face: "calm", faceFor: 0, blinkIn: 2,
    lookX: 0, lookY: 0, focus: null,
    squash: 1, squashV: 0, breath: 0, tired: 1,
  };
  belt = { speed: LEVEL.effort[0], wanted: LEVEL.effort[0], offset: 0 };
  watchers = [];
  weights = [];
  drops = [];
  clock = playTime = effort = rubbed = idleFor = strain = 0;
  started = ended = false;
  fingers.clear();
  show(openingEl, true);
  closingEls.forEach((el) => show(el, false));
  show(linksEl, false);
  againBtn.textContent = "";
  script = story();
}

function* story() {
  while (!started) {
    effort = belt.speed; // strolls along by itself until touched
    yield;
  }
  while (playTime < LEVEL.seconds) {
    // Only effort moves the story on. A tired thumb still gets there, a resting one doesn't.
    const trying = clamp(effort / Math.max(0.2, belt.speed * 0.35), 0, 1);
    if (trying > 0.25) playTime += delta * trying;
    if (playTime > 2.4) show(openingEl, false);
    if (playTime > (LEVEL.eyesAt[watchers.length] ?? Infinity)) addWatcher();
    if (playTime > (LEVEL.weightsAt[weights.length] ?? Infinity)) addWeight();
    // Eases in, so the first seconds are a stroll and the last ones are not.
    const k = playTime / LEVEL.seconds;
    belt.wanted = mix(LEVEL.effort[0], LEVEL.effort[1], k * k * 0.6 + k * 0.4);
    yield;
  }
  yield* satisfied();
  yield* ending();
}

// The eyes have seen what they came to see.
function* satisfied() {
  for (const w of watchers) {
    w.happy = true;
    w.mark = 1;
    sound.tone(523, 0.12, 0.05, 587);
    yield* wait(0.28);
  }
  yield* wait(0.7);
  for (const w of watchers) {
    w.toY = -H * 0.2;
    yield* wait(0.22);
  }
  yield* wait(0.5);
  watchers = [];
}

function* ending() {
  belt.wanted = 0;
  // Still calm. Is anybody there?
  me.focus = "left";
  yield* wait(0.55);
  me.focus = "right";
  yield* wait(0.6);
  me.focus = null;
  yield* wait(0.3);

  // Nobody. It lets go.
  me.letGo = true;
  me.face = "ouch";
  me.faceFor = 0.8;
  sound.tone(620, 0.7, 0.08, 190);
  weights.forEach((w) => (w.free = true));
  yield* wait(1.3);
  show(closingEls[0], true);
  yield* wait(2.4);
  show(closingEls[1], true);
  sound.tone(294, 0.6, 0.06, 247);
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

function addWeight() {
  const size = R * (0.42 + weights.length * 0.08);
  weights.push({ size, x: W + size, landed: false });
  me.squash = 0.86;
  sound.tone(140, 0.12, 0.12, 95);
}

// ---------- simulation ----------

function update(dt) {
  delta = dt;
  clock += dt;
  script.next();

  if (started) effort = mix(effort, rubbed / dt, 1 - Math.exp(-4 * dt));
  idleFor = rubbed ? 0 : idleFor + dt;
  rubbed = 0;
  belt.speed = mix(belt.speed, belt.wanted, 1 - Math.exp(-(belt.wanted ? 3 : 5) * dt));

  // Falling behind makes it a little easier, so nobody gets stuck there. Doing more than enough
  // changes nothing: the face just stays still.
  const need = belt.speed * (1 - me.lag * 0.4);
  if (!me.letGo) me.lag = clamp(me.lag + clamp((need - effort) / Math.max(0.5, belt.speed), -1.4, 1) * 0.6 * dt, 0, 1);
  updateStrain(dt, need);
  const slip = Math.min(1, effort / Math.max(0.01, belt.speed));
  belt.offset += belt.speed * W * 0.5 * dt;
  me.x = mix(me.x, me.letGo ? W / 2 : W / 2 - me.lag * W * 0.27, 1 - Math.exp(-10 * dt));

  updateLegs(dt, slip);
  updateCreature(dt);
  watchers.forEach((w) => updateWatcher(w, dt));
  weights.forEach((w, i) => {
    // Dragged along behind on strings.
    const to = w.free ? -W * 0.4 : Math.max(W * 0.1 + (weights.length - 1 - i) * R * 0.45, me.x - R * (0.95 + i * 0.72));
    w.x = mix(w.x, to, 1 - Math.exp(-(w.free ? 1.5 : 5) * dt));
  });
  drops.forEach((d) => {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vy += 700 * dt;
    d.life -= dt;
  });
  drops = drops.filter((d) => d.life > 0 && d.y < beltY);
}

// Builds over a second or so of easing off, and settles quickly once the thumb picks up.
function updateStrain(dt, need) {
  const working = started && playTime < LEVEL.seconds;
  const shortfall = working ? clamp(1 - effort / need / 0.75, 0, 1) : 0;
  const before = strain;
  strain = clamp(strain + clamp(shortfall - strain, -3 * dt, 0.9 * dt), 0, 1);
  if (strain > 0.35 && Math.floor(clock * 5) !== Math.floor((clock - dt) * 5)) {
    sound.tone(150 + strain * 30, 0.09, 0.05 * strain, 140);
  }
  if (before > 0.5 && strain <= 0.5) sound.tone(294, 0.2, 0.05, 392); // steady again
}

function updateLegs(dt, slip) {
  if (me.letGo) return;
  const before = me.step;
  me.step += Math.min(5.5, 0.9 + Math.max(effort, belt.speed * 0.4) * 1.9) * Math.PI * 2 * dt;
  if (Math.floor(before / Math.PI) === Math.floor(me.step / Math.PI)) return;
  // A footfall.
  if (started) sound.tone(105 + Math.random() * 25, 0.035, 0.05 + belt.speed * 0.012, 80);
  const hard = belt.speed / LEVEL.effort[1];
  if (started && Math.random() < hard * 1.1) {
    drops.push({
      x: me.x + (Math.random() - 0.5) * R, y: wallY + R * 0.5,
      vx: -60 - Math.random() * 110, vy: -60 - Math.random() * 90, life: 0.8,
    });
  }
  if (slip < 0.6) me.squash = 0.95;
}

function updateCreature(dt) {
  me.squashV += ((1 - me.squash) * 420 - me.squashV * 14) * dt;
  me.squash = clamp(me.squash + me.squashV * dt, 0.6, 1.4);
  me.blinkIn -= dt;
  if (me.blinkIn < -0.12) me.blinkIn = 2.5 + Math.random() * 3;
  me.faceFor -= dt;

  if (me.letGo) {
    const before = me.drop;
    me.drop = Math.min(1, me.drop + dt * 2.6);
    if (before < 1 && me.drop === 1) {
      me.squash = 0.62;
      sound.tone(130, 0.12, 0.12, 85);
    }
    // Out of breath. Being rubbed gently helps.
    const soothing = clamp(effort, 0, 1);
    me.tired = clamp(me.tired + (soothing > 0.15 ? -0.4 : 0.05) * dt, 0.12, 1);
    me.breath += (2.2 + me.tired * 7) * dt;
    if (me.faceFor <= 0) me.face = soothing > 0.15 ? "happy" : me.tired > 0.45 ? "wide" : "open";
  }

  const [lx, ly] = { left: [-1, 0], right: [1, 0] }[me.focus] || [0, 0];
  const k = 1 - Math.exp(-10 * dt);
  me.lookX = mix(me.lookX, lx, k);
  me.lookY = mix(me.lookY, ly, k);
}

function updateWatcher(w, dt) {
  const k = 1 - Math.exp(-6 * dt);
  // They lean in when it trembles.
  w.x = mix(w.x, mix(w.toX, me.x, strain * 0.04), k);
  w.y = mix(w.y, w.toY + strain * H * 0.12, k);
  w.r = mix(w.r, w.toR * (1 + strain * 0.05), k);
  w.shown = mix(w.shown, w.mark, 1 - Math.exp(-16 * dt));
  w.blinkIn -= dt;
  if (w.blinkIn < -0.12) w.blinkIn = 1.5 + Math.random() * 3;
  w.lid = mix(w.lid, w.blinkIn < 0 ? 1 : 0.12, 1 - Math.exp(-(w.blinkIn < 0 ? 30 : 9) * dt));
  w.brow = mix(w.brow, strain > 0.3 || me.lag > 0.45 ? 1 : 0, k); // puzzled when it slips
  const dx = me.x - w.x;
  const dy = wallY - R - w.y;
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
  wallY = H * 0.52;
  beltY = H * 0.8;
  screenView.resize(W, H);
  // Positions depend on the size, so a rotated phone starts over.
  if (me && (Math.abs(W - oldW) > 2 || Math.abs(H - oldH) > 60)) reset();
}

function draw() {
  screenView.begin();
  drawBelt();
  weights.forEach(drawWeight);
  if (!me.letGo) drawLegs();
  drawBody();
  // The wall: all that anyone up there ever sees over.
  ctx.fillStyle = "#000";
  ctx.fillRect(0, wallY, W, PIXEL_SIZE * 2);
  for (let x = PIXEL_SIZE * 2; x < W; x += PIXEL_SIZE * 8) ctx.fillRect(x, wallY + PIXEL_SIZE * 3, PIXEL_SIZE * 4, PIXEL_SIZE);
  drops.forEach((d) => ctx.fillRect(d.x, d.y, 3, 5));
  watchers.forEach(drawWatcher);
  if (!started || (idleFor > 3 && playTime < LEVEL.seconds)) drawHint();
  screenView.end();
}

function drawBody() {
  const upY = wallY - R * 0.62;
  const downY = beltY - R;
  const breathing = me.letGo && me.drop === 1 ? Math.sin(me.breath) * 0.09 * (0.35 + me.tired) : 0;
  const squash = me.squash * (1 + breathing);
  drawCreature(ctx, {
    ...me,
    r: R,
    // Above the wall it doesn't move at all, whatever the legs are doing, unless they ease off.
    x: me.x + Math.sin(clock * 47) * strain * R * 0.11,
    angle: Math.sin(clock * 39) * strain * 0.05,
    y: mix(upY, downY, me.drop * me.drop) + (me.drop === 1 ? R * (1 - squash) : 0),
    squash,
    face: me.face === "calm" || me.faceFor > 0 || me.blinkIn >= 0 ? me.face : "blink",
  });
}

// Long, frantic, and out of sight.
function drawLegs() {
  const hipY = wallY + R * 0.1;
  const stride = R * (0.45 + Math.min(1, effort / LEVEL.effort[1]) * 0.65);
  ctx.strokeStyle = ctx.fillStyle = "#000";
  ctx.lineWidth = Math.max(PIXEL_SIZE * 2, R * 0.17);
  [0, Math.PI].forEach((offset) => {
    const a = me.step + offset;
    const side = offset ? 0.24 : -0.24;
    const hipX = me.x + side * R;
    const footX = me.x + side * R * 0.5 + Math.cos(a) * stride;
    const footY = beltY - R * 0.12 - Math.max(0, -Math.sin(a)) * R * 0.75;
    const kneeX = (hipX + footX) / 2 + R * 0.38;
    const kneeY = (hipY + footY) / 2 - Math.max(0, -Math.sin(a)) * R * 0.2;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(footX + R * 0.12, footY, R * 0.27, R * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawBelt() {
  const thick = R * 0.42;
  const left = W * 0.07;
  const right = W * 0.93;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.roundRect(left, beltY, right - left, thick, thick / 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  const gap = PIXEL_SIZE * 10;
  for (let x = left + thick / 2 + gap - (belt.offset % gap); x < right - thick / 2; x += gap) {
    ctx.fillRect(x, beltY + PIXEL_SIZE, PIXEL_SIZE * 3, PIXEL_SIZE);
  }
  const turn = belt.offset / (thick * 0.4);
  [left + thick, W / 2, right - thick].forEach((x) => {
    ctx.beginPath();
    ctx.arc(x, beltY + thick * 0.62, thick * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.fillRect(x - Math.cos(turn) * thick * 0.14 - 1, beltY + thick * 0.62 - Math.sin(turn) * thick * 0.14 - 1, PIXEL_SIZE, PIXEL_SIZE);
    ctx.fillStyle = "#fff";
  });
  ctx.fillStyle = "#000";
}

function drawWeight(w) {
  const bump = w.free ? 0 : Math.abs(Math.sin(belt.offset / 17 + w.size)) * 3;
  const y = beltY - w.size / 2 - bump;
  ctx.fillStyle = ctx.strokeStyle = "#000";
  if (!w.free) {
    ctx.lineWidth = PIXEL_SIZE;
    ctx.beginPath();
    ctx.moveTo(me.x - R * 0.4, wallY + R * 0.2);
    ctx.lineTo(w.x, y - w.size * 0.5);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(w.x - w.size * 0.36, y - w.size * 0.5);
  ctx.lineTo(w.x + w.size * 0.36, y - w.size * 0.5);
  ctx.lineTo(w.x + w.size * 0.56, y + w.size * 0.5);
  ctx.lineTo(w.x - w.size * 0.56, y + w.size * 0.5);
  ctx.fill();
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

// A thumb rubbing back and forth, until the player's own takes over.
function drawHint() {
  const x = W / 2 + Math.sin(clock * 4) * W * 0.16;
  const y = H * 0.93;
  ctx.fillStyle = "#000";
  for (let d = -0.16; d <= 0.161; d += 0.04) ctx.fillRect(W / 2 + d * W, y, PIXEL_SIZE, PIXEL_SIZE);
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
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

function rub(amount) {
  rubbed += amount;
}

function begin() {
  sound.unlock();
  started = true;
}

board.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  begin();
  board.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  rub(TAP_WORTH);
  if (ended && me.faceFor <= 0) sound.tone(440, 0.1, 0.04, 523);
});
board.addEventListener("pointermove", (e) => {
  const from = fingers.get(e.pointerId);
  if (!from) return;
  rub(Math.hypot(e.clientX - from.x, e.clientY - from.y) / W);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
["pointerup", "pointercancel"].forEach((type) => board.addEventListener(type, (e) => fingers.delete(e.pointerId)));
board.addEventListener("contextmenu", (e) => e.preventDefault());

// Keyboard: left and right, or Space, are steps.
document.addEventListener("keydown", (e) => {
  if (e.repeat || e.target.closest?.("button, a")) return;
  if (!["ArrowLeft", "ArrowRight", " "].includes(e.key)) return;
  e.preventDefault();
  begin();
  rub(TAP_WORTH);
});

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
