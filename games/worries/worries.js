"use strict";

// Plays one level. The player picks a worry that is "theirs", then for half a minute taps the
// everyday worries that can be fixed and flicks away the ones that can't. Theirs keeps coming
// back: closer, larger, in fewer words. All words and numbers come from LEVEL (levels/*.js).

const RULES = LEVEL.rules;
const FLICK_SPEED = 0.3; // px per ms at release that counts as a flick
const SWIPE_TIME = 450; // ms; a touch this short that travels SWIPE_LENGTH is a flick too,
const SWIPE_LENGTH = 28; // px, even if the finger had slowed by the time it lifted
const LEAVE_SPEED = 420; // px per second, slowest a flicked worry flies off
const SWELL = 1.6; // how much larger the heaviest worry gets
const HOLD_AFTER = 0.25; // seconds of touch before it counts as holding on
const CLEAR_TIME = 4; // seconds the player gets to let go of the last worry themselves

const lcd = document.querySelector(".screen");
const board = document.getElementById("board");
const overlay = document.getElementById("overlay");
const whisperEl = document.getElementById("whisper");
const fixedEl = document.getElementById("fixed");
const mindEl = document.getElementById("mind");
const soundBtn = document.getElementById("sound");
const pauseBtn = document.getElementById("pause");

let state = "title"; // title, choosing, playing, paused, ending, over
let worries = []; // on screen now; x and y are the middle of each one
let deck = [];
let returning = []; // everyday worries on their way back: { item, at }
let mine; // the player's own: { item, visits, worry on screen or null, returnAt, from }
let time, spawnIn, lane, fixed, heaviness, night, endAge, whisperLeft;
let soundOn = load("worries.sound") !== "off";

// ---------- round ----------

function choose() {
  unlockAudio();
  clearBoard();
  state = "choosing";
  pauseBtn.textContent = "";
  showOverlay([["line", LEVEL.choose]]);
  LEVEL.yours.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice";
    btn.textContent = item.text;
    btn.addEventListener("click", () => startRound(item));
    overlay.append(btn);
  });
}

function clearBoard() {
  worries.forEach((w) => w.el.remove());
  worries = [];
  lcd.classList.remove("ended", "holding");
  time = fixed = heaviness = endAge = 0;
  night = 0;
  whisper("");
  updateHud();
}

function startRound(item) {
  unlockAudio();
  mine = { item, visits: 0, worry: null, returnAt: RULES.yoursArrives, from: null };
  returning = [];
  deck = buildDeck();
  spawnIn = 0.3;
  lane = Math.random() < 0.5 ? 0 : 1;
  play();
}

function play() {
  state = "playing";
  pauseBtn.textContent = "Pause";
  showOverlay(null);
}

function pause() {
  if (state !== "playing") return;
  worries.forEach((w) => drop(w));
  state = "paused";
  pauseBtn.textContent = "Resume";
  showOverlay([["big", "Paused"], ["small", "Tap to go on"]]);
}

// Unfixable worries spread evenly through the fixable ones. Starts with one to fix.
function buildDeck() {
  const list = shuffle(LEVEL.canFix).map((item) => ({ ...item, fixable: true }));
  const cant = shuffle(LEVEL.cantFix).map((item) => ({ ...item, fixable: false }));
  const gap = (list.length + cant.length) / cant.length;
  cant.forEach((item, i) => list.splice(Math.round(1 + i * gap + Math.random()), 0, item));
  return list;
}

// ---------- worries ----------

function addWorry(item, text, classes = "") {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `worry ${classes}`;
  el.textContent = text;
  board.insertBefore(el, overlay);
  const w = {
    item, el,
    width: el.offsetWidth,
    height: el.offsetHeight,
    x: 0, y: 0,
    size: 1,
    weight: 0,
    age: Math.random() * 6,
    mode: "drift", // drift, held, leaving, fixed
  };
  listen(w);
  worries.push(w);
  return w;
}

function nextEveryday() {
  const i = returning.findIndex((r) => r.at <= time);
  let w;
  if (i >= 0) {
    const [r] = returning.splice(i, 1);
    w = addWorry(r.item, r.item.back, "back-again");
  } else {
    if (!deck.length) deck = buildDeck();
    const item = deck.shift();
    w = addWorry(item, item.text);
  }
  const half = board.clientWidth / 2;
  const spare = Math.max(0, half - w.width - 12);
  w.x = lane * half + 6 + w.width / 2 + Math.random() * spare;
  w.y = -w.height / 2;
  lane = 1 - lane;
  place(w);
}

// The player's own worry. Each visit stops nearer the middle, larger, with fewer words.
function mineArrives() {
  const { item } = mine;
  const step = Math.min(mine.visits, RULES.yoursSize.length - 1);
  const text = mine.visits === 0 ? item.text : item.back[Math.min(mine.visits, item.back.length) - 1];
  const w = addWorry(item, text, "mine");
  const nearness = step / (RULES.yoursSize.length - 1);
  const side = Math.random() < 0.5 ? -1 : 1;
  w.isMine = true;
  w.size = RULES.yoursSize[step];
  // Far enough from the edge that it still fits once it has swollen.
  const reach = Math.min(board.clientWidth / 2, (w.width * w.size * SWELL) / 2 + 4);
  w.targetX = clamp(board.clientWidth * (0.5 + side * 0.2 * (1 - nearness)), reach, board.clientWidth - reach);
  w.targetY = board.clientHeight * (0.3 + 0.18 * nearness);
  // It comes back from wherever it was sent.
  w.x = mine.from ? mine.from.x : w.targetX;
  w.y = mine.from ? mine.from.y : -w.height;
  mine.visits++;
  mine.worry = w;
  mine.returnAt = null;
  place(w);
  tone(mine.visits > 1 ? 165 : 196, 0.9, 0.12);
}

function fix(w) {
  if (w.mode === "fixed") return;
  w.mode = "fixed";
  w.fixedFor = 0;
  w.el.textContent = `✓ ${w.item.done}`;
  w.el.classList.add("fixed");
  fixed++;
  tone(392, 0.25, 0.07);
  setTimeout(() => tone(523, 0.35, 0.07), 90);
  updateHud();
}

function grab(w) {
  w.mode = "held";
  w.heldFor = 0;
  w.beatIn = HOLD_AFTER;
  w.whisperIn = 0.7;
  w.el.classList.add("held");
}

// Let go without a flick: it just stays, as heavy as it has become.
function drop(w) {
  if (w.mode !== "held") return;
  w.mode = "drift";
  w.el.classList.remove("held");
  lcd.classList.remove("holding");
}

function flick(w, vx, vy) {
  drop(w);
  const speed = Math.hypot(vx, vy) || 1;
  const scale = Math.max(LEAVE_SPEED, Math.min(1100, speed * 1000)) / speed;
  w.mode = "leaving";
  w.el.classList.add("leaving"); // taps go through to whatever is under it
  w.vx = vx * scale;
  w.vy = vy * scale;
  tone(247, 0.5, 0.09, 165);
}

function left(w) {
  w.gone = true;
  if (w.item.fixable) return;
  if (w.isMine) {
    mine.worry = null;
    mine.from = {
      x: clamp(w.x, -w.width, board.clientWidth + w.width),
      y: clamp(w.y, -w.height * 1.5, board.clientHeight + w.height * 1.5),
    };
    const waits = RULES.yoursReturnsAfter;
    mine.returnAt = time + waits[Math.min(mine.visits, waits.length) - 1];
    if (time < RULES.seconds) whisper(LEVEL.lettingGo[mine.visits - 1] || "", 1.6);
  } else if (Math.random() < RULES.comeBackChance && !w.el.classList.contains("back-again")) {
    const [soon, late] = RULES.comeBackAfter;
    returning.push({ item: w.item, at: time + soon + Math.random() * (late - soon) });
  }
}

function addWeight(w, amount) {
  const before = w.weight;
  w.weight = Math.min(RULES.maxWeight, before + amount);
  heaviness += w.weight - before;
}

function place(w) {
  const grow = w.size * (1 + (w.weight / RULES.maxWeight) * (SWELL - 1));
  // Never wider than the screen, however heavy.
  const scale = Math.min(grow, (board.clientWidth - 8) / w.width);
  let x = w.x;
  if (w.mode === "drift") x += Math.sin(w.age * 1.2) * 4;
  if (w.mode === "drift" && !w.isMine) {
    const reach = (w.width * scale) / 2 + 2;
    x = clamp(x, reach, board.clientWidth - reach);
  }
  // A heavy one trembles a little while it's held.
  if (w.mode === "held" && w.heldFor > HOLD_AFTER) x += Math.sin(w.age * 40) * w.weight * 0.5;
  w.el.style.transform = `translate(${x - w.width / 2}px, ${w.y - w.height / 2}px) scale(${scale})`;
}

// ---------- loop ----------

function update(dt) {
  if (state === "ending" || state === "over") updateEnding(dt);
  if (state !== "playing") return;

  time += dt;
  const clearing = time >= RULES.seconds;
  if (!clearing) {
    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawnIn += RULES.newWorryEvery;
      nextEveryday();
    }
    if (!mine.worry && time >= mine.returnAt) mineArrives();
  } else if (mine.worry && mine.worry.mode === "drift" && time > RULES.seconds + CLEAR_TIME) {
    flick(mine.worry, 0, -0.1); // still here: this once, it goes by itself
  }

  const speed = (board.clientHeight / RULES.crossingTime) * (clearing ? 2.2 : 1);
  worries.forEach((w) => {
    w.age += dt;
    if (w.mode === "fixed") {
      w.fixedFor += dt;
      w.y -= 30 * dt;
      if (w.fixedFor > 0.8) w.gone = true;
    } else if (w.mode === "leaving") {
      move(w, dt);
      if (isOff(w)) left(w);
    } else if (w.mode === "held") {
      hold(w, dt);
    } else if (w.isMine) {
      approach(w, w.targetX, w.targetY, dt, 1.6);
      addWeight(w, RULES.lingerWeight * dt);
    } else {
      w.y += (speed / (1 + w.weight * 0.7)) * dt; // heavy ones take longer to leave
      if (w.y > board.clientHeight + w.height * 1.2) left(w);
    }
    place(w);
  });
  sweep();

  whisperLeft -= dt;
  if (whisperLeft <= 0) whisper("");

  // The light goes as the round does, and faster the more is held on to.
  setNight(Math.min(0.42, (time / RULES.seconds) * 0.28 + heaviness * 0.03), dt);
  updateHud();
  if (clearing && !worries.length) beginEnding();
}

function hold(w, dt) {
  w.heldFor += dt;
  if (w.heldFor < HOLD_AFTER) return;
  addWeight(w, RULES.holdWeight * dt);
  if (w.isMine) lcd.classList.add("holding"); // everything else fades from view
  w.beatIn -= dt;
  if (w.beatIn <= 0) {
    w.beatIn = 0.95 - w.weight * 0.13;
    tone(131, 0.16, 0.16);
  }
  if (!w.isMine) return;
  w.whisperIn -= dt;
  if (w.whisperIn <= 0) {
    w.whisperIn = 1.7;
    mine.said = (mine.said ?? -1) + 1;
    whisper(LEVEL.holding[mine.said % LEVEL.holding.length], 1.7);
  }
}

function move(w, dt) {
  w.x += w.vx * dt;
  w.y += w.vy * dt;
}

function approach(w, x, y, dt, rate) {
  const k = 1 - Math.exp(-rate * dt);
  w.x += (x - w.x) * k;
  w.y += (y - w.y) * k;
}

function isOff(w) {
  const rx = w.width * w.size;
  const ry = w.height * w.size;
  return w.x < -rx || w.x > board.clientWidth + rx || w.y < -ry || w.y > board.clientHeight + ry;
}

function sweep() {
  worries = worries.filter((w) => {
    if (w.gone) w.el.remove();
    return !w.gone;
  });
}

// ---------- ending ----------

// Quiet, dark, empty: first line. Then the player's worry drifts back alone: second line.
function beginEnding() {
  state = "ending";
  endAge = 0;
  pauseBtn.textContent = "";
  whisper("");
  lcd.classList.remove("holding");
  lcd.classList.add("ended");
  showOverlay([["end-line first wait", LEVEL.closing[0]], ["end-line second wait", LEVEL.closing[1]]]);
  mine.worry = null;
}

function updateEnding(dt) {
  const before = endAge;
  endAge += dt;
  const passed = (t) => before < t && endAge >= t;
  setNight(1, dt);

  if (passed(1.4)) reveal(0);
  if (passed(4.6)) {
    const w = addWorry(mine.item, mine.item.text, "mine");
    w.isMine = true;
    w.size = 1.25;
    w.targetX = board.clientWidth / 2;
    w.targetY = board.clientHeight * 0.46;
    w.x = w.targetX;
    w.y = -w.height;
    tone(165, 2.5, 0.12);
  }
  if (passed(7.6)) {
    reveal(1);
    tone(131, 2.5, 0.12);
  }
  if (passed(11.5)) {
    state = "over";
    const again = document.createElement("button");
    again.type = "button";
    again.className = "again";
    again.textContent = "play again";
    again.addEventListener("click", choose);
    overlay.append(again);
  }

  worries.forEach((w) => {
    w.age += dt;
    // It can be held, dragged and thrown, but it always comes back to the middle.
    if (w.mode === "held") {
      w.heldFor += dt;
      w.beatIn -= dt;
      if (w.beatIn <= 0) {
        w.beatIn = 0.9;
        tone(131, 0.16, 0.14);
      }
    } else if (w.mode === "leaving") {
      move(w, dt);
      if (isOff(w)) {
        w.mode = "drift";
        w.el.classList.remove("leaving");
      }
    } else {
      approach(w, w.targetX, w.targetY, dt, 0.9);
    }
    place(w);
  });
}

function reveal(i) {
  overlay.children[i].classList.remove("wait");
}

// ---------- drawing ----------

// 0 is the normal lit screen, 1 is the backlight gone.
function setNight(target, dt) {
  night += (target - night) * (1 - Math.exp(-1.5 * dt));
  const mix = (a, b) => Math.round(a + (b - a) * night);
  const color = `rgb(${mix(199, 27)}, ${mix(240, 37)}, ${mix(216, 31)})`;
  lcd.style.setProperty("--sky", color);
}

function updateHud() {
  const bars = Math.min(5, Math.ceil(heaviness / 1.2));
  setText(fixedEl, `✓${fixed}`);
  setText(mindEl, `MIND ${"▮".repeat(bars)}${"▯".repeat(5 - bars)}`);
  if (night === 0) setNight(0, 0);
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function whisper(text, seconds = 0) {
  whisperLeft = seconds;
  if (text) setText(whisperEl, text);
  whisperEl.classList.toggle("quiet", !text);
}

// lines: [class, text] pairs.
function showOverlay(lines) {
  overlay.classList.toggle("hidden", !lines);
  overlay.replaceChildren(
    ...(lines || []).map(([cls, text]) => {
      const div = document.createElement("div");
      div.className = cls;
      div.textContent = text;
      return div;
    })
  );
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  update(dt);
  requestAnimationFrame(frame);
}

// ---------- sound and storage ----------

let audio = null;

function unlockAudio() {
  // Browsers only allow audio after a user gesture, so it's created on the first tap.
  if (!audio && window.AudioContext) audio = new AudioContext();
  if (audio && audio.state === "suspended") audio.resume();
}

// A soft note that swells and fades. Triangle waves keep low notes audible on phone speakers.
function tone(freq, seconds, volume, slideTo) {
  if (!soundOn || !audio) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, t + seconds);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.08, seconds / 4));
  gain.gain.linearRampToValueAtTime(0, t + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(t + seconds);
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

function listen(w) {
  const { el } = w;
  let trail = []; // recent finger positions, to tell a flick from letting go
  let offset = null;
  let began = null;
  const active = () => state === "playing" || state === "ending" || state === "over";

  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    unlockAudio();
    if (!active() || w.mode === "fixed" || w.mode === "held") return;
    if (w.item.fixable) {
      fix(w);
      return;
    }
    el.setPointerCapture(e.pointerId); // keep following if the finger outruns it
    offset = { x: w.x - e.clientX, y: w.y - e.clientY };
    began = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    trail = [began];
    grab(w);
  });
  el.addEventListener("pointermove", (e) => {
    if (w.mode !== "held" || !offset) return;
    w.x = e.clientX + offset.x;
    w.y = e.clientY + offset.y;
    trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    trail = trail.filter((p) => e.timeStamp - p.t < 100);
  });
  el.addEventListener("pointerup", (e) => {
    if (w.mode !== "held" || !offset) return;
    const speedFrom = (p) => {
      const ms = Math.max(8, e.timeStamp - p.t);
      return [(e.clientX - p.x) / ms, (e.clientY - p.y) / ms];
    };
    const length = Math.hypot(e.clientX - began.x, e.clientY - began.y);
    const swiped = e.timeStamp - began.t < SWIPE_TIME && length > SWIPE_LENGTH;
    const recent = trail.find((p) => e.timeStamp - p.t < 100);
    const [vx, vy] = swiped ? speedFrom(began) : recent ? speedFrom(recent) : [0, 0];
    offset = null;
    // A flick, or carrying it to the edge and leaving it there.
    const dx = w.x < 20 ? -1 : w.x > board.clientWidth - 20 ? 1 : 0;
    const dy = w.y < 10 ? -1 : w.y > board.clientHeight - 10 ? 1 : 0;
    if (swiped || Math.hypot(vx, vy) > FLICK_SPEED) flick(w, vx, vy);
    else if (dx || dy) flick(w, dx * 0.1, dy * 0.1);
    else drop(w);
  });
  el.addEventListener("pointercancel", () => {
    offset = null;
    drop(w);
  });

  // Keyboard: Enter or Space fixes or holds, left and right arrows flick.
  el.addEventListener("keydown", (e) => {
    if (!active() || w.mode === "fixed") return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (e.repeat) return;
      if (w.item.fixable) fix(w);
      else grab(w);
    } else if (!w.item.fixable && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      flick(w, e.key === "ArrowLeft" ? -0.5 : 0.5, 0);
    }
  });
  ["keyup", "blur"].forEach((type) => el.addEventListener(type, () => offset || drop(w)));
}

overlay.addEventListener("click", () => {
  if (state === "title") choose();
  else if (state === "paused") play();
});
board.addEventListener("contextmenu", (e) => e.preventDefault()); // long presses are part of the game
pauseBtn.addEventListener("click", () => {
  if (state === "playing") pause();
  else if (state === "title") choose();
  else if (state === "paused") play();
});
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  save("worries.sound", soundOn ? "on" : "off");
  updateSoundButton();
  unlockAudio();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});

// ---------- boot ----------

document.title = LEVEL.title;
updateSoundButton();
clearBoard();
pauseBtn.textContent = "Play";
showOverlay([["big", LEVEL.title], ["line", LEVEL.opening], ["small", LEVEL.howTo], ["small", "Tap to start"]]);
requestAnimationFrame(frame);
