// Still Right: the words and rules. still-right.js plays whatever is here.
// Lines: The Emotion & Axiom (YouTube).

const LEVEL = {
  title: "Still Right",
  opening: "Being judged wrong doesn't make you wrong.",
  closing: ["You knew you were right.", "You still needed them to see it."],
  // Shown quietly after the last line.
  link: { text: "Watch the Short", url: "https://www.youtube.com/shorts/4SiIpx-jKsA" },

  // hole: the shape that fits. tray: what there is to pick from. eyes: pairs watching.
  // The last round's hole is the creature's own outline.
  rounds: [
    { hole: "circle", tray: ["square", "circle"], eyes: 1 },
    { hole: "triangle", tray: ["triangle", "circle", "square"], eyes: 1 },
    { hole: "star", tray: ["heart", "square", "star"], eyes: 2 },
    { hole: "heart", tray: ["star", "heart", "triangle"], eyes: 3 },
    { hole: "self", tray: ["circle", "star"], eyes: 3 },
  ],
  shrink: 0.86, // how much of its size it keeps each time it's marked wrong
};
