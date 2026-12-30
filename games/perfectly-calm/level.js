// Perfectly Calm: the words, the timing and the kinds of feelings. perfectly-calm.js plays
// whatever is here, so a new week is a copy of this file with new values.
// Lines: The Emotion & Axiom (YouTube).

const LEVEL = {
  title: "Perfectly Calm",
  opening: "Looking calm doesn't mean it's easy.",
  closing: ["You looked calm.", "It took all you had."],
  // Shown quietly after the last line. Hidden while url is empty.
  link: { text: "Watch the Short", url: "" },

  // What pushes up from below the wall.
  // shape: "round", "tangle" or "drop".
  // way: how it's kept down. "tap" is one touch, "hold" is a touch that has to stay,
  //      "drag" has to be brought back in, because it slips out round the end of the wall.
  // size: across, in screen widths. most: how many different ones there are.
  kinds: {
    sigh: { shape: "round", way: "tap", size: 0.15, most: 3 },
    knot: { shape: "tangle", way: "hold", size: 0.2, most: 2 },
    tear: { shape: "drop", way: "drag", size: 0.135, most: 2 },
  },

  // When each one starts to rise, in seconds of play, and where (0 is left, 1 is right).
  // The first waits for the player, and the clock starts once it has been pressed down.
  arrivals: [
    [0, "sigh", 0.5],
    [1.4, "sigh", 0.33],
    [3.4, "sigh", 0.67],
    [5.4, "knot", 0.5],
    [8.4, "sigh", 0.34],
    [9.8, "tear", 0],
    [12.2, "knot", 0.63],
    [13.2, "sigh", 0.35],
    [14.8, "tear", 1],
    [16, "sigh", 0.5],
    [17.2, "knot", 0.37],
    [18.4, "sigh", 0.66],
    [19.4, "tear", 0],
    [20.4, "knot", 0.52],
    [21.6, "sigh", 0.33],
    [22.2, "sigh", 0.68],
    [23, "tear", 1],
    [23.6, "knot", 0.42],
    [24.4, "sigh", 0.62],
  ],

  // Each of these goes from its first value to its second over the round: the pushes grow.
  riseTime: [1.15, 0.75], // seconds from the bottom up to the wall
  pushTime: [2.6, 1.5], // seconds it pushes at the wall before it gets through
  holdTime: [0.7, 1.35], // seconds a "hold" one has to be held
  growth: [1, 1.3], // size

  eyesAt: [2.6, 10, 18], // seconds at which another pair of eyes comes to watch
};
