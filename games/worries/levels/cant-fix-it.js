// Level 1: Can't Fix It.
// A level is only words and rules; ../worries.js plays whatever is in LEVEL. For a new level,
// copy this file, change the values and point the level's <script> tag in index.html at it.
// Opening and closing lines: The Emotion & Axiom (YouTube).

const LEVEL = {
  title: "Can't Fix It",
  opening: "If it can be fixed, fix it. If it can't, worrying won't.",
  // First line: alone on an empty screen. Second: once the worry has come back and settled.
  closing: ["It was out of your hands.", "It never left your mind."],
  // Shown quietly a moment after the last line.
  link: { text: "Watch the Short", url: "https://www.youtube.com/shorts/aiwFjncjToA" },

  rules: {
    seconds: 20, // of play, counted from the first touch
    slipsAfter: 3, // seconds it can be held before it squirts out of the hand
    awayFor: [1.2, 0.4], // seconds it stays gone after a gentle throw, and after a hard one
    bounce: 0.66, // how much speed it keeps when it lands
  },
};
