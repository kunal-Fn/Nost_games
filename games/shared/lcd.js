"use strict";

// Shared by the post games: a two-colour, low-resolution screen, soft sounds, and the little
// creature. Everything is drawn in screen px and seconds.

const PIXEL_SIZE = 2.5; // screen px per drawn pixel
const LCD_LIGHT = [199, 240, 216];
const LCD_DARK = [67, 82, 61];

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const mix = (a, b, k) => a + (b - a) * k;

// Call begin(), draw in "#000" (dark) and "#fff" (light), then end().
function createScreen(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return {
    ctx,
    resize(w, h) {
      canvas.width = Math.ceil(w / PIXEL_SIZE);
      canvas.height = Math.ceil(h / PIXEL_SIZE);
    },
    begin() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(1 / PIXEL_SIZE, 1 / PIXEL_SIZE);
      ctx.fillStyle = ctx.strokeStyle = "#000";
      ctx.lineCap = ctx.lineJoin = "round";
    },
    end() {
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { data } = image;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = data[i] > 127 ? LCD_LIGHT : LCD_DARK;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
      ctx.putImageData(image, 0, 0);
    },
  };
}

// c: x, y (its middle), r, angle, squash (height, 1 is round), lookX/lookY (-1 to 1), kick,
// face: "open", "wide", "blink", "happy", "ouch", "sad", "calm", "rest" or "none" (outline only, in c.color).
function drawCreature(ctx, c) {
  const { r } = c;
  const ellipse = (x, y, rx, ry) => {
    ctx.beginPath();
    ctx.ellipse(x * r, y * r, rx * r, ry * r, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const path = (...points) => {
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x * r, y * r));
    ctx.stroke();
  };
  const angle = c.angle || 0;
  const squash = c.squash || 1;
  const kick = c.kick || 0;

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(1 / Math.sqrt(squash), squash);
  ctx.rotate(angle);
  ctx.fillStyle = ctx.strokeStyle = c.color || "#000";

  // A scribble of hair, two feet and a round body.
  ctx.lineWidth = Math.max(PIXEL_SIZE, r * 0.09);
  [-0.5, -0.1, 0.3].forEach((a, i) => {
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * r * 0.8, -Math.cos(a) * r * 0.8);
    ctx.quadraticCurveTo(
      Math.sin(a) * r * 1.2, -r * 1.25,
      Math.sin(a) * r * 1.1 + (i - 0.6) * r * 0.2, -r * (1.2 + (i % 2) * 0.12)
    );
    ctx.stroke();
  });
  ellipse(-0.42, 0.88 + kick, 0.22, 0.13);
  ellipse(0.42, 0.88 - kick, 0.22, 0.13);
  ellipse(0, 0, 0.92, 0.92);

  if (c.face !== "none") {
    // Eyes follow the world, not its own spin.
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const px = (c.lookX * cos - c.lookY * sin) * 0.13;
    const py = (c.lookX * sin + c.lookY * cos) * 0.13;
    ctx.fillStyle = ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(PIXEL_SIZE * 0.9, r * 0.1);
    [-0.34, 0.34].forEach((x) => {
      if (c.face === "ouch") {
        const d = x < 0 ? 1 : -1;
        path([x - d * 0.16, -0.32], [x + d * 0.14, -0.16], [x - d * 0.16, 0]); // > <
      } else if (c.face === "happy") path([x - 0.2, -0.06], [x, -0.26], [x + 0.2, -0.06]); // ^ ^
      else if (c.face === "rest") path([x - 0.2, -0.16], [x - 0.08, -0.08], [x + 0.08, -0.08], [x + 0.2, -0.16]); // closed, soft
      else if (c.face === "blink") path([x - 0.2, -0.14], [x + 0.2, -0.14]);
      else if (c.face === "calm") {
        // Lids half down, looking straight ahead.
        ctx.beginPath();
        ctx.arc(x * r, -0.22 * r, r * 0.29, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.arc((x + px) * r, -0.22 * r, r * 0.14, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = "#fff";
      } else {
        const size = c.face === "wide" ? 0.34 : 0.3;
        ellipse(x, -0.16, size, size);
        ctx.fillStyle = "#000";
        ellipse(x + px, -0.16 + py, 0.15, 0.15);
        ctx.fillStyle = "#fff";
      }
    });
    if (c.face === "happy") path([-0.2, 0.36], [0, 0.48], [0.2, 0.36]);
    else if (c.face === "sad") path([-0.16, 0.48], [0, 0.4], [0.16, 0.48]);
    else if (c.face === "rest") ellipse(0, 0.38, 0.08, 0.06);
    else if (c.face === "calm") path([-0.16, 0.3], [0, 0.35], [0.16, 0.3]);
    else if (c.face === "wide") ellipse(0, 0.44, 0.1, 0.12);
    else path([-0.13, 0.42], [0.13, 0.42]);
  }
  ctx.restore();
}

// ---------- sound and storage ----------

// Storage throws in some previews and private modes; the games work without it.
const store = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Not saved; nothing else to do.
    }
  },
};

// Runs the "Sound: on" key and gives back the functions that make noise.
function createSound(button, key) {
  let audio = null;
  let on = store.get(key) !== "off";
  const label = () => (button.textContent = `Sound: ${on ? "on" : "off"}`);
  const sound = {
    // Browsers only allow audio after a user gesture, so call this on every touch.
    unlock() {
      if (!audio && window.AudioContext) audio = new AudioContext();
      if (audio && audio.state === "suspended") audio.resume();
    },
    tone(from, seconds, volume, to = from, delay = 0) {
      if (!on || !audio) return;
      const t = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.linearRampToValueAtTime(0, t + seconds);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + seconds);
    },
  };
  button.addEventListener("click", () => {
    on = !on;
    store.set(key, on ? "on" : "off");
    label();
    sound.unlock();
  });
  label();
  return sound;
}
