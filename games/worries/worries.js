"use strict";

// Plays one level: worries drift down the screen, tap the ones that can be fixed and let the
// rest pass. All words and numbers come from LEVEL (levels/*.js).

const RULES = LEVEL.rules;

const board = document.getElementById("board");
const overlay = document.getElementById("overlay");
const timeEl = document.getElementById("time");
const fixedEl = document.getElementById("fixed");
const mindEl = document.getElementById("mind");
const soundBtn = document.getElementById("sound");
const pauseBtn = document.getElementById("pause");

let state = "title"; // title, playing, paused, ending, over
let worries = []; // on screen now
let deck = [];
let returning = []; // let go, on their way back: { item, at }
let met = new Set(); // unfixable worries seen this round
let time, spawnIn, lane, fixed, letGo, cameBack, heaviness;
let endTimers = [];
let soundOn = load("worries.sound") !== "off";

// ---------- round ----------

function newRound() {
  endTimers.forEach(clearTimeout);
  worries.forEach((w) => w.el.remove());
  worries = [];
  returning = [];
  met = new Set();
  deck = buildDeck();
  time = 0;
  spawnIn = 0.3;
  lane = Math.random() < 0.5 ? 0 : 1;
  fixed = letGo = cameBack = heaviness = 0;
  board.classList.remove("ended");
  updateHud();
}

// Alternates in shuffled pairs, so there are never more than two of a kind in a row.
// Starts with one that can be fixed, to teach the tap.
function buildDeck() {
  const can = shuffle(LEVEL.canFix).map((item) => ({ ...item, fixable: true }));
  const cant = shuffle(LEVEL.cantFix).map((item) => ({ ...item, fixable: false }));
  const list = [];
  while (can.length || cant.length) {
    const pair = [can.shift(), cant.shift()].filter(Boolean);
    if (list.length && Math.random() < 0.5) pair.reverse();
    list.push(...pair);
  }
  return list;
}

function start() {
  unlockAudio();
  if (state === "playing" || state === "ending") return;
  if (state !== "paused") newRound();
  state = "playing";
  pauseBtn.textContent = "Pause";
  showOverlay(null);
}

function pause() {
  if (state !== "playing") return;
  worries.forEach((w) => release(w));
  state = "paused";
  pauseBtn.textContent = "Resume";
  showOverlay([["big", "Paused"], ["", "Tap to go on"]]);
}

function end() {
  state = "ending"; // taps are ignored until the last line has been read
  pauseBtn.textContent = "";
  worries.forEach((w) => w.el.remove());
  worries = [];
  board.classList.add("ended");
  beep(330, 0.2);

  // Every line takes its place now and is revealed in turn, so the text never jumps.
  showOverlay([
    ...LEVEL.closing.map((text) => ["line wait", text]),
    ["small wait", `Fixed ${fixed} · Let go ${letGo} · Came back ${cameBack}`],
    ["small wait", "Tap to play again"],
  ]);
  haunt();
  const lines = [...overlay.children];
  const reveal = (el) => el.classList.remove("wait");
  reveal(lines[0]);
  LEVEL.closing.slice(1).forEach((_, i) => {
    endTimers.push(setTimeout(() => {
      reveal(lines[i + 1]);
      beep(220, 0.35);
    }, 2000 * (i + 1)));
  });
  endTimers.push(setTimeout(() => {
    state = "over";
    pauseBtn.textContent = "Again";
    lines.forEach(reveal);
  }, 2000 * (LEVEL.closing.length - 1) + 1800));
}

// The worries that couldn't be fixed gather around the closing line, wherever they fit.
function haunt() {
  const text = [...overlay.children].map((el) => [el.offsetTop, el.offsetTop + el.offsetHeight]);
  const textTop = Math.min(...text.map((r) => r[0]));
  const textBottom = Math.max(...text.map((r) => r[1]));
  const free = [[8, 8], [textBottom + 14, textBottom + 14]]; // next free y for each lane, above and below
  shuffle([...met]).forEach((item) => {
    const w = addWorry(item, true, 0);
    const spots = [[0, 0], [1, 1], [0, 1], [1, 0]];
    const spot = spots.find(([part, side]) =>
      free[part][side] + w.height < (part === 0 ? textTop - 8 : board.clientHeight - 6)
    );
    if (!spot) {
      w.el.remove();
      worries.pop();
      return;
    }
    const [part, side] = spot;
    w.x = (side * board.clientWidth) / 2 + 8;
    w.y = free[part][side];
    free[part][side] += w.height + 10;
    w.el.disabled = true;
    w.el.classList.add("ghost");
    place(w);
  });
}

// ---------- worries ----------

function addWorry(item, isBack, side) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = isBack ? "worry back-again" : "worry";
  el.textContent = isBack ? item.back : item.text;
  board.insertBefore(el, overlay);
  const w = {
    item, el, isBack,
    width: el.offsetWidth,
    height: el.offsetHeight,
    weight: 0,
    held: false,
    age: Math.random() * 6,
  };
  const half = board.clientWidth / 2;
  const spare = Math.max(0, half - w.width - 12);
  w.x = side * half + 6 + Math.random() * spare;
  w.y = -w.height;
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state !== "playing") return;
    el.setPointerCapture(e.pointerId); // still held if the finger slides off
    press(w);
  });
  ["pointerup", "pointercancel", "lostpointercapture", "blur"].forEach((type) =>
    el.addEventListener(type, () => release(w))
  );
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (!e.repeat && state === "playing") press(w);
  });
  el.addEventListener("keyup", () => release(w));
  worries.push(w);
  if (!item.fixable) met.add(item);
  place(w);
  return w;
}

function press(w) {
  unlockAudio();
  if (w.fixedFor !== undefined) return;
  if (w.item.fixable) {
    fixed++;
    w.fixedFor = 0;
    w.el.textContent = `✓ ${w.item.done}`;
    w.el.classList.add("fixed");
    beep(880, 0.06);
    setTimeout(() => beep(1175, 0.08), 70);
    updateHud();
    return;
  }
  w.held = true;
  w.el.classList.add("held");
  addWeight(w, RULES.tapWeight);
  beep(130, 0.12);
}

function release(w) {
  w.held = false;
  w.el.classList.remove("held");
}

function addWeight(w, amount) {
  const before = w.weight;
  w.weight = Math.min(RULES.maxWeight, w.weight + amount);
  heaviness += w.weight - before;
  if (Math.floor(w.weight * 2) > Math.floor(before * 2)) beep(130 - w.weight * 18, 0.1);
  updateHud();
}

function place(w) {
  const grow = 1 + (w.weight / RULES.maxWeight) * 0.9;
  const sway = w.held ? 0 : Math.sin(w.age * 1.3) * 4;
  // Keep the whole bubble on screen as it swells.
  const extra = (w.width * (grow - 1)) / 2;
  const min = extra + 2;
  const max = board.clientWidth - w.width - extra - 2;
  const x = max < min ? (board.clientWidth - w.width) / 2 : Math.max(min, Math.min(max, w.x + sway));
  w.el.style.transform = `translate(${x}px, ${w.y}px) scale(${grow})`;
  w.el.style.borderWidth = `${2 + w.weight}px`;
}

function letPass(w) {
  w.gone = true;
  if (w.item.fixable) return;
  letGo++;
  if (letGo > 1 && Math.random() >= RULES.comeBackChance) return;
  const [soon, late] = RULES.comeBackAfter;
  returning.push({ item: w.item, at: time + soon + Math.random() * (late - soon) });
}

function nextWorry() {
  const i = returning.findIndex((r) => r.at <= time);
  if (i >= 0) {
    const [r] = returning.splice(i, 1);
    cameBack++;
    beep(262, 0.08);
    addWorry(r.item, true, lane);
  } else {
    if (!deck.length) deck = buildDeck();
    addWorry(deck.shift(), false, lane);
  }
  lane = 1 - lane;
}

// ---------- loop ----------

function update(dt) {
  if (state === "ending" || state === "over") {
    worries.forEach((w) => {
      w.age += dt;
      place(w);
    });
    return;
  }
  if (state !== "playing") return;

  time += dt;
  spawnIn -= dt;
  if (spawnIn <= 0) {
    spawnIn += RULES.newWorryEvery;
    nextWorry();
  }

  const speed = board.clientHeight / RULES.crossingTime;
  worries.forEach((w) => {
    w.age += dt;
    if (w.fixedFor !== undefined) {
      w.fixedFor += dt;
      w.y -= 30 * dt;
      if (w.fixedFor > 0.8) w.gone = true;
    } else if (w.held) {
      addWeight(w, RULES.holdWeight * dt);
    } else {
      w.y += (speed / (1 + w.weight * 0.7)) * dt; // heavy ones take longer to leave
      if (w.y > board.clientHeight + w.weight * 10) letPass(w);
    }
    place(w);
  });
  worries = worries.filter((w) => {
    if (w.gone) w.el.remove();
    return !w.gone;
  });

  updateHud();
  if (time >= RULES.seconds) end();
}

function updateHud() {
  const bars = Math.min(5, Math.ceil(heaviness / 1.5));
  setText(timeEl, `${Math.max(0, Math.ceil(RULES.seconds - time))}s`);
  setText(fixedEl, `✓${fixed}`);
  setText(mindEl, `MIND ${"▮".repeat(bars)}${"▯".repeat(5 - bars)}`);
  // The screen dims as more is held on to.
  board.style.setProperty("--dim", (Math.min(1, heaviness / 8) * 0.3).toFixed(3));
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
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

overlay.addEventListener("click", start);
board.addEventListener("contextmenu", (e) => e.preventDefault()); // long presses are part of the game
pauseBtn.addEventListener("click", () => (state === "playing" ? pause() : start()));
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
newRound();
pauseBtn.textContent = "Play";
showOverlay([["big", LEVEL.title], ["line", LEVEL.opening], ["small", LEVEL.howTo], ["small", "Tap to start"]]);
requestAnimationFrame(frame);
