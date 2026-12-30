// Perfectly Calm: the words and rules. perfectly-calm.js plays whatever is here.
// Lines: The Emotion & Axiom (YouTube).

const LEVEL = {
  title: "Perfectly Calm",
  opening: "Looking calm doesn't mean it's easy.",
  closing: ["You looked calm.", "It took all you had."],
  // Shown quietly after the last line. Hidden while url is empty.
  link: { text: "Watch the Short", url: "" },

  seconds: 27, // of running, counted from the first touch
  // How far the thumb has to rub each second to keep up, in screen widths: first, then at the end.
  effort: [0.5, 2.6],
  eyesAt: [3, 10, 18], // seconds at which another pair of eyes comes to watch
  weightsAt: [8, 15, 21], // seconds at which one more weight is added, out of sight
};
