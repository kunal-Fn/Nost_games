"use strict";

// Put the right shape in the hole. It fits, every time, and the eyes watching mark it wrong
// anyway. The creature shrinks a little and keeps looking back at them. In the last round the
// hole is its own outline. Words and rules come from LEVEL (level.js); the screen, sounds and
// creature from ../shared/lcd.js.

const GRAVITY = 1700;

const board = document.getElementById("board");
const screenView = createScreen(document.getElementById("game"));
const { ctx } = screenView;
const openingEl = document.getElementById("opening");
const closingEls = [...document.querySelectorAll(".closing")];
const linksEl = document.getElementById("links");
const linkEl = document.getElementById("link");
const againBtn = document.getElementById("again");
const sound = createSound(document.getElementById("sound"), "stillright.sound");

let W, H, R, groundY, trayY; // sizes; R is the creature's full radius
let me; // the creature
let watchers, panel, items, keepsakes, sparks;
let clock, script, round, open, ended;
let finger = null; // { x, y, item, startX, startY, moved }

// ---------- the story, step by step ----------

function reset() {
  me = {
    x: W * 0.24, y: 0, vy: 0, size: 1, sizeTo: 1,
    squash: 1, squashV: 0, angle: 0,
    lookX: 0, lookY: 0, focus: "hole",
    face: null, faceFor: 0, blinkIn: 2, idle: 0,
    flight: null, inHole: false,
  };
  me.y = standY();
  watchers = [];
  items = [];
  keepsakes = [];
  sparks = [];
  panel = null;
  clock = 0;
  round = null;
  open = ended = false;
  finger = null;
  show(openingEl, true);
  closingEls.forEach((el) => show(el, false));
  show(linksEl, false);
  againBtn.textContent = "";
  script = story();
}

function* story() {
  for (const [i, next] of LEVEL.rounds.entries()) {
    round = next;
    yield* setUp(i);
    yield* untilPlaced(i);
    yield* celebrate();
    if (i === 0) {
      show(openingEl, false);
      yield* wait(0.5);
    }
    yield* gather(next.eyes);
    // The first and last times are given room; in between it's quicker, because it's familiar.
    yield* judge(i === 0 || next.hole === "self" ? 1 : 0.7);
    if (next.hole !== "self") {
      keepsakes.push({ type: next.hole });
      panel.goTo = W * 1.4;
      yield* wait(0.35);
    }
  }
  yield* ending();
}

function* setUp(i) {
  const self = round.hole === "self";
  const size = self ? R * 3.1 : Math.min(W * 0.4, H * 0.24);
  panel = { x: i ? W * 1.4 : W * 0.67, goTo: W * 0.67, size, filled: false, shake: 0 };
  const n = round.tray.length;
  items = round.tray.map((type, k) => ({
    type,
    homeX: (W * (k + 1)) / (n + 1),
    x: (W * (k + 1)) / (n + 1),
    y: H + 60 + k * 30,
    size: Math.min(W * 0.17, H * 0.1),
    angle: 0,
    mode: "tray",
  }));
  me.focus = "hole";
  yield* wait(i ? 0.45 : 0.1);
  open = true;
}

function* untilPlaced(i) {
  const began = clock;
  let glance = 1.6;
  while (!panel.filled) {
    const waited = clock - began;
    // The more often it's been marked wrong, the more it checks on them while it works.
    glance -= 1 / 60;
    if (glance < 0) {
      const checking = me.focus === "hole" && watchers.length;
      me.focus = checking ? "eyes" : "hole";
      glance = checking ? 0.3 + i * 0.25 : 1.1;
    }
    if (round.hole === "self") {
      // It recognises itself, and bounces until it's allowed in. In the end it just goes.
      if (onGround() && me.idle > 1.1) hop(300);
      if (waited > 11 && open && !me.flight) goIn();
    }
    yield;
  }
  open = false;
}

function* celebrate() {
  panel.shake = 1;
  sound.tone(523, 0.12, 0.1);
  sound.tone(784, 0.25, 0.1, 784, 0.1);
  burst(panel.x, groundY - panel.size / 2);
  if (me.inHole) {
    me.face = "happy";
    me.faceFor = 1.5;
    yield* wait(1.3);
  } else {
    hop(480);
    me.face = "happy";
    me.faceFor = 0.9;
    yield* wait(0.85);
  }
  me.focus = "eyes"; // did you see?
}

// More eyes come to look. They aren't unkind, only watching.
function* gather(count) {
  const places = { 1: [0.5], 2: [0.29, 0.71], 3: [0.19, 0.5, 0.81] }[count];
  while (watchers.length < count) {
    const k = watchers.length;
    watchers.push({
      x: W * 0.5, y: -H * 0.12, lid: 1, lidTo: 0, brow: 0, browTo: 0,
      r: 0,
      lookX: 0, lookY: 0.5, focus: "panel", mark: 0, markTo: 0,
      blinkIn: 1 + Math.random() * 2, poked: 0, wander: Math.random() * 9,
    });
    watchers[k].x = W * places[k];
    sound.tone(330 + k * 40, 0.12, 0.05, 392 + k * 40);
  }
  watchers.forEach((w, k) => {
    w.toX = W * places[k];
    w.toY = H * [0.125, 0.115, 0.13][k];
    w.focus = "panel";
    // Large when there's only one pair, smaller to make room for more.
    w.toR = Math.min(W * 0.064, H * 0.042) * [1, 0.88, 0.95][k] * { 1: 1.5, 2: 1.25, 3: 1 }[count];
  });
  yield* wait(0.65);
}

function* judge(pace) {
  // They look, they lean in, they aren't sure.
  watchers.forEach((w) => {
    w.lidTo = 0.42;
    w.browTo = 1;
  });
  sound.tone(294, 0.18, 0.05, 330);
  yield* wait(0.75 * pace);
  for (const [k, w] of watchers.entries()) {
    w.markTo = 1;
    w.lidTo = 0.15;
    w.browTo = 0;
    sound.tone(196, 0.16, 0.09, 175);
    sound.tone(165, 0.22, 0.09, 147, 0.13);
    if (k === 0) deflate();
    yield* wait(0.32 * pace);
  }
  yield* wait(0.45 * pace);
  me.focus = "hole"; // looks at what it did, which is still right
  yield* wait(0.6 * pace);
  me.focus = "eyes";
  yield* wait(0.55 * pace);
  if (!me.inHole) plead();
  yield* wait(0.75 * pace);
  watchers.forEach((w) => {
    w.markTo = 0;
    w.focus = "around";
  });
}

function deflate() {
  me.sizeTo = Math.max(0.45, (me.inHole ? 0.62 : me.sizeTo) * LEVEL.shrink);
  me.face = "sad";
  me.faceFor = 1.6;
  me.squash = 0.75;
  sound.tone(520, 0.4, 0.05, 230, 0.1);
}

// Jumps up at the eyes: look, it fits. They do look.
function plead() {
  if (!onGround()) return;
  hop(560);
  watchers.forEach((w) => {
    w.focus = "me";
    w.focusFor = 0.9;
  });
}

function* ending() {
  round = null;
  yield* wait(0.5);
  for (const w of watchers) {
    w.lidTo = 1;
    w.toY = -H * 0.15;
    w.focus = "around";
    yield* wait(0.3);
  }
  yield* wait(0.8);
  me.focus = "eyes";
  me.inHole = false;
  me.flight = { fromX: me.x, fromY: me.y, toX: W * 0.5, toY: null, t: 0, time: 0.55, lift: H * 0.07 };
  yield* wait(0.65);
  panel.goTo = W * 1.5;
  items.forEach((it) => (it.mode = "leave"));
  yield* wait(0.5);
  watchers = [];

  // Every answer it gave comes back. All of them fit.
  const places = [0.13, 0.3, 0.7, 0.87];
  for (const [k, keep] of keepsakes.entries()) {
    keep.x = W * places[k];
    keep.y = -30;
    keep.vy = 0;
    keep.size = W * 0.12;
    keep.falling = true;
  }
  me.focus = "keepsakes";
  show(closingEls[0], true);
  yield* wait(2.6);
  me.focus = "eyes"; // nobody there now
  yield* wait(0.7);
  show(closingEls[1], true);
  sound.tone(330, 0.5, 0.06, 262);
  yield* wait(1.2);
  ended = true;
  againBtn.textContent = "Play again";
  yield* wait(1.4);
  show(linksEl, true);
  for (;;) {
    // Still hoping. Tap it, and it knows that you saw.
    if (me.focus === "eyes" && onGround() && me.idle > 3.2) hop(330);
    yield;
  }
}

function* wait(seconds) {
  const until = clock + seconds;
  while (clock < until) yield;
}

// ---------- what the player does ----------

function drop(item, viaCreature) {
  open = false;
  item.mode = "fly";
  item.t = 0;
  item.fromX = item.x;
  item.fromY = item.y;
  item.leg = viaCreature ? 0 : 1;
  if (viaCreature) hop(430);
  sound.tone(440, 0.1, 0.06, 620);
}

// Arrives at the hole: fits with a clunk, or bounces off.
function arrive(item) {
  if (item.type === round.hole) {
    item.mode = "in";
    panel.filled = true;
    sound.tone(150, 0.08, 0.14);
    return;
  }
  item.mode = "back";
  item.t = 0;
  item.fromX = item.x;
  item.fromY = item.y;
  panel.shake = 0.6;
  me.face = "ouch";
  me.faceFor = 0.35;
  sound.tone(210, 0.1, 0.12, 120);
  open = true;
}

function goIn() {
  open = false;
  me.flight = { fromX: me.x, fromY: me.y, toX: panel.x, toY: groundY - panel.size / 2, t: 0, time: 0.5, lift: H * 0.12, intoHole: true };
  me.face = "wide";
  me.faceFor = 0.5;
  sound.tone(440, 0.4, 0.07, 880);
}

function tapCreature() {
  if (round && round.hole === "self" && open) {
    goIn();
    return;
  }
  squeak();
  if (ended) {
    // The player sees it, and that helps. A little.
    me.focus = "you";
    me.focusFor = 1.7;
    me.sizeTo = Math.min(0.8, me.sizeTo + 0.05);
    me.face = "happy";
    me.faceFor = 1.6;
    hop(260);
  } else if (watchers.length) plead();
  else hop(380);
}

function pokeWatcher(w) {
  w.poked = 0.45;
  sound.tone(300, 0.09, 0.09, 480);
  sound.tone(480, 0.12, 0.08, 280, 0.09);
}

function squeak() {
  sound.tone(700, 0.08, 0.09, 1250);
  sound.tone(1250, 0.1, 0.09, 650, 0.08);
}

function hop(speed) {
  if (me.flight || me.inHole) return;
  me.vy = -speed;
  me.y -= 1;
  me.squash = 1.2;
  me.idle = 0;
}

function burst(x, y) {
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    sparks.push({ x: x + Math.cos(a) * panel.size * 0.6, y: y + Math.sin(a) * panel.size * 0.6, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, life: 0.35 });
  }
}

// ---------- simulation ----------

const standY = () => groundY - R * me.size;
const onGround = () => !me.flight && !me.inHole && me.y >= standY() - 0.5;

function update(dt) {
  clock += dt;
  script.next();
  updateCreature(dt);
  watchers.forEach((w) => updateWatcher(w, dt));
  items.forEach((it) => updateItem(it, dt));
  if (panel) {
    panel.x = mix(panel.x, panel.goTo, 1 - Math.exp(-9 * dt));
    panel.shake = Math.max(0, panel.shake - dt * 3);
    if (panel.filled) items.forEach((it) => it.mode === "in" && ((it.x = panel.x), (it.y = groundY - panel.size / 2)));
    if (me.inHole) [me.x, me.y] = [panel.x, groundY - panel.size / 2];
  }
  keepsakes.forEach((k) => {
    if (!k.falling) return;
    k.vy += GRAVITY * 0.8 * dt;
    k.y += k.vy * dt;
    const floor = groundY - k.size / 2;
    if (k.y >= floor) {
      k.y = floor;
      if (k.vy > 120) sound.tone(200 + k.x * 0.4, 0.07, 0.07);
      k.vy *= -0.4;
      if (Math.abs(k.vy) < 40) k.falling = false;
    }
  });
  sparks.forEach((s) => {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
  });
  sparks = sparks.filter((s) => s.life > 0);
}

function updateCreature(dt) {
  me.size = mix(me.size, me.sizeTo, 1 - Math.exp(-7 * dt));
  me.squashV += ((1 - me.squash) * 420 - me.squashV * 11) * dt;
  me.squash = clamp(me.squash + me.squashV * dt, 0.5, 1.5);
  me.faceFor -= dt;
  if (me.faceFor <= 0) me.face = null;
  me.blinkIn -= dt;
  if (me.blinkIn < -0.12) me.blinkIn = 1.5 + Math.random() * 2.5;
  if (me.focusFor > 0) {
    me.focusFor -= dt;
    if (me.focusFor <= 0) me.focus = "eyes";
  }

  if (me.flight) {
    const f = me.flight;
    f.t = Math.min(1, f.t + dt / f.time);
    const toY = f.toY ?? standY();
    me.x = mix(f.fromX, f.toX, f.t);
    me.y = mix(f.fromY, toY, f.t) - Math.sin(f.t * Math.PI) * f.lift;
    if (f.intoHole) me.sizeTo = 1; // full size again: this one is its own shape
    if (f.t === 1) {
      me.flight = null;
      me.vy = 0;
      me.squash = 0.8;
      if (f.intoHole) {
        me.inHole = true;
        panel.filled = true;
        sound.tone(150, 0.08, 0.14);
      }
    }
  } else if (!me.inHole) {
    me.vy += GRAVITY * dt;
    me.y += me.vy * dt;
    if (me.y >= standY()) {
      me.y = standY();
      if (me.vy > 200) {
        me.squash = 0.72;
        sound.tone(170, 0.05, 0.05);
      }
      me.vy = 0;
      me.idle += dt;
    }
  }

  const target = {
    hole: panel && [panel.x, groundY - panel.size / 2],
    eyes: [W / 2, H * 0.08],
    keepsakes: [W * (0.5 + Math.sin(clock * 2.2) * 0.5), groundY],
  }[me.focus];
  const held = finger && finger.item;
  const [lx, ly] = me.focus === "you" ? [0, 0] : held ? toward(me, held.x, held.y) : target ? toward(me, ...target) : [0, 0];
  const k = 1 - Math.exp(-12 * dt);
  me.lookX = mix(me.lookX, lx, k);
  me.lookY = mix(me.lookY, ly, k);
}

function updateWatcher(w, dt) {
  const k = 1 - Math.exp(-7 * dt);
  w.x = mix(w.x, w.toX, k);
  w.y = mix(w.y, w.toY, k);
  w.r = mix(w.r, w.toR, k);
  w.brow = mix(w.brow, w.browTo, k);
  w.mark = mix(w.mark, w.markTo, 1 - Math.exp(-18 * dt));
  w.poked = Math.max(0, w.poked - dt);
  w.blinkIn -= dt;
  if (w.blinkIn < -0.12) w.blinkIn = 1.5 + Math.random() * 3;
  const closed = w.poked > 0 || w.blinkIn < 0;
  w.lid = mix(w.lid, closed ? 1 : w.lidTo, 1 - Math.exp(-(closed ? 30 : 9) * dt));
  if (w.focusFor > 0) {
    w.focusFor -= dt;
    if (w.focusFor <= 0) w.focus = "around";
  }
  const held = finger && finger.item;
  let look = [Math.sin(clock * 0.9 + w.wander) * 0.8, 0.35 + Math.sin(clock * 0.6 + w.wander) * 0.4];
  if (held) look = toward(w, held.x, held.y);
  else if (w.focus === "panel" && panel) look = toward(w, panel.x, groundY - panel.size / 2);
  else if (w.focus === "me") look = toward(w, me.x, me.y);
  w.lookX = mix(w.lookX, look[0], k);
  w.lookY = mix(w.lookY, look[1], k);
}

function updateItem(it, dt) {
  const k = 1 - Math.exp(-11 * dt);
  if (it.mode === "tray") {
    it.x = mix(it.x, it.homeX, k);
    it.y = mix(it.y, trayY, k);
    it.angle = mix(it.angle, open ? Math.sin(clock * 3 + it.homeX) * 0.09 : 0, k);
  } else if (it.mode === "held" && finger) {
    // Kept above the finger, so it can be seen.
    it.x = mix(it.x, finger.x, 1 - Math.exp(-30 * dt));
    it.y = mix(it.y, finger.y - (finger.moved > 8 ? 26 : 0), 1 - Math.exp(-30 * dt));
  } else if (it.mode === "fly") {
    const holeY = groundY - panel.size / 2;
    const head = [me.x, groundY - R * me.size * 2 - it.size * 0.8];
    const [toX, toY] = it.leg === 0 ? head : [panel.x, holeY];
    it.t = Math.min(1, it.t + dt / (it.leg === 0 ? 0.3 : 0.24));
    it.x = mix(it.fromX, toX, it.t);
    it.y = mix(it.fromY, toY, it.t) - Math.sin(it.t * Math.PI) * H * 0.07;
    it.angle = it.leg === 0 ? it.t * 3 : (1 - it.t) * 3;
    if (it.t < 1) return;
    if (it.leg === 0) {
      // Headed on by the creature.
      [it.leg, it.t, it.fromX, it.fromY] = [1, 0, it.x, it.y];
      me.squash = 0.7;
      sound.tone(620, 0.06, 0.08, 760);
    } else {
      it.angle = 0;
      arrive(it);
    }
  } else if (it.mode === "back") {
    it.t = Math.min(1, it.t + dt / 0.45);
    it.x = mix(it.fromX, it.homeX, it.t);
    it.y = mix(it.fromY, trayY, it.t) - Math.sin(it.t * Math.PI) * H * 0.12;
    it.angle = it.t * -6.28;
    if (it.t === 1) it.mode = "tray";
  } else if (it.mode === "leave") it.y += 300 * dt;
}

function toward(from, x, y) {
  const d = Math.hypot(x - from.x, y - from.y) || 1;
  const near = Math.min(1, d / 30);
  return [((x - from.x) / d) * near, ((y - from.y) / d) * near];
}

// ---------- drawing ----------

function resize() {
  const [oldW, oldH] = [W, H];
  W = board.clientWidth;
  H = board.clientHeight;
  R = Math.min(W * 0.13, H * 0.085);
  groundY = H * 0.73;
  trayY = H * 0.865;
  screenView.resize(W, H);
  // Positions depend on the size, so a rotated phone starts the round over.
  if (me && (Math.abs(W - oldW) > 2 || Math.abs(H - oldH) > 60)) reset();
}

function draw() {
  screenView.begin();
  ctx.fillRect(0, groundY, W, PIXEL_SIZE);
  if (panel) drawPanel();
  sparks.forEach((s) => ctx.fillRect(s.x, s.y, 4, 4));
  keepsakes.forEach((k) => k.x !== undefined && drawShape(k.type, k.x, k.y, k.size, 0));
  drawCreature(ctx, {
    ...me,
    r: R * me.size,
    y: me.y + (onGround() ? R * me.size * (1 - me.squash) : 0),
    face: me.face || (me.blinkIn < 0 ? "blink" : me.focus === "eyes" ? "wide" : "open"),
  });
  watchers.forEach(drawWatcher);
  items.forEach((it) => it.mode !== "in" && drawShape(it.type, it.x, it.y, it.size, it.angle));
  screenView.end();
}

function drawPanel() {
  const { size } = panel;
  const x = panel.x + Math.sin(panel.shake * 25) * panel.shake * 4;
  const y = groundY - size / 2;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.roundRect(x - size / 2, y - size / 2, size, size, 8);
  ctx.fill();
  if (round && round.hole !== "self") {
    const hole = holeSize();
    ctx.fillStyle = "#fff";
    drawShape(round.hole, x, y, hole, 0, "#fff");
    // A perfect fit: only the join shows.
    if (panel.filled) drawShape(round.hole, x, y, hole - PIXEL_SIZE * 3, 0);
  } else drawCreature(ctx, { x, y: y + R * 0.1, r: R * 1.16, face: "none", color: "#fff" });
  ctx.fillStyle = "#000";
}

const holeSize = () => panel.size * 0.66;

function drawShape(type, x, y, size, angle, color = "#000") {
  const s = size / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  if (type === "circle") ctx.arc(0, 0, s, 0, Math.PI * 2);
  else if (type === "square") ctx.rect(-s * 0.9, -s * 0.9, s * 1.8, s * 1.8);
  else if (type === "triangle") {
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 1.05, s * 0.85);
    ctx.lineTo(-s * 1.05, s * 0.85);
  } else if (type === "star") {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const d = s * (i % 2 ? 0.5 : 1.12);
      ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d + s * 0.06);
    }
  } else {
    ctx.moveTo(0, s);
    ctx.bezierCurveTo(-s * 1.9, -s * 0.2, -s * 0.9, -s * 1.5, 0, -s * 0.45);
    ctx.bezierCurveTo(s * 0.9, -s * 1.5, s * 1.9, -s * 0.2, 0, s);
  }
  ctx.fill();
  ctx.restore();
}

function drawWatcher(w) {
  const { r } = w;
  if (r < PIXEL_SIZE * 2) return; // still growing in
  const openness = Math.max(0.1, 1 - w.lid);
  [-1, 1].forEach((side) => {
    const x = w.x + side * r * 1.12;
    const y = w.y + (w.poked > 0 ? Math.sin(w.poked * 40) * 2 : 0);
    ctx.fillStyle = ctx.strokeStyle = "#000";
    ctx.lineWidth = PIXEL_SIZE * 1.1;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * openness, 0, 0, Math.PI * 2);
    ctx.fill();
    if (openness > 0.25) {
      ctx.save();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.ellipse(x, y, r - PIXEL_SIZE * 1.1, Math.max(0, r * openness - PIXEL_SIZE * 1.1), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(x + w.lookX * r * 0.42, y + w.lookY * r * 0.42, r * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Brows go up in the middle: puzzled, not cross.
    const top = y - r * 1.35 - w.brow * r * (side < 0 ? 0.45 : 0.1);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.7, top + (side > 0 ? 0 : r * 0.3));
    ctx.lineTo(x + r * 0.7, top + (side > 0 ? r * 0.3 : 0));
    ctx.stroke();
  });
  if (w.mark > 0.05) {
    const m = r * 0.75 * w.mark;
    const y = w.y + r * 2.3;
    ctx.lineWidth = PIXEL_SIZE * 1.8;
    ctx.beginPath();
    ctx.moveTo(w.x - m, y - m);
    ctx.lineTo(w.x + m, y + m);
    ctx.moveTo(w.x + m, y - m);
    ctx.lineTo(w.x - m, y + m);
    ctx.stroke();
  }
}

function show(el, visible) {
  el.classList.toggle("quiet", !visible);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0, now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------- input ----------

function where(e) {
  const rect = board.getBoundingClientRect();
  return { x: e.clientX - rect.left - board.clientLeft, y: e.clientY - rect.top - board.clientTop };
}

board.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary) return;
  e.preventDefault();
  sound.unlock();
  const p = where(e);
  const near = (o, reach) => Math.hypot(p.x - o.x, p.y - o.y) < reach;
  const item = items.find((it) => it.mode === "tray" && near(it, Math.max(32, it.size * 0.85)));
  if (item && open) {
    board.setPointerCapture(e.pointerId);
    finger = { ...p, item, startX: p.x, startY: p.y, moved: 0 };
    item.mode = "held";
    sound.tone(560, 0.05, 0.05, 660);
    return;
  }
  if (!me.flight && near(me, Math.max(34, R * me.size * 1.5))) {
    tapCreature();
    return;
  }
  const w = watchers.find((o) => near(o, Math.max(34, o.r * 2.6)));
  if (w) pokeWatcher(w);
});

board.addEventListener("pointermove", (e) => {
  if (!finger || !e.isPrimary) return;
  Object.assign(finger, where(e));
  finger.moved = Math.max(finger.moved, Math.hypot(finger.x - finger.startX, finger.y - finger.startY));
});

function release(e, cancelled) {
  if (!finger || !e.isPrimary) return;
  const { item, moved } = finger;
  finger = null;
  if (item.mode !== "held") return;
  const overHole = Math.hypot(item.x - panel.x, item.y - (groundY - panel.size / 2)) < panel.size * 0.75;
  if (!cancelled && moved < 12) drop(item, true);
  else if (!cancelled && overHole) drop(item, false);
  else item.mode = "tray"; // held up to the eyes, or let go: back to its place
}
board.addEventListener("pointerup", (e) => release(e, false));
board.addEventListener("pointercancel", (e) => release(e, true));
board.addEventListener("contextmenu", (e) => e.preventDefault());

// Keyboard: 1, 2 and 3 pick a shape, Space taps the creature.
document.addEventListener("keydown", (e) => {
  if (e.repeat || e.target.closest?.("button, a")) return;
  const item = items[Number(e.key) - 1];
  if (item) {
    sound.unlock();
    if (open && item.mode === "tray") drop(item, true);
  } else if (e.key === " ") {
    e.preventDefault();
    sound.unlock();
    if (!me.flight) tapCreature();
  }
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
