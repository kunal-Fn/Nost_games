// Level 1: Can't Fix It.
// A level is only words and rules; ../worries.js plays whatever is in LEVEL. For a new level,
// copy this file, change the values and point the level's <script> tag in index.html at it.
// Opening and closing lines: The Emotion & Axiom (YouTube).

const LEVEL = {
  title: "Can't Fix It",
  opening: "If it can be fixed, fix it. If it can't, worrying won't.",
  howTo: "Tap what you can fix. Let the rest pass.",
  closing: ["It was out of your hands.", "It never left your mind."], // shown one after the other

  rules: {
    seconds: 30,
    newWorryEvery: 1.55, // seconds between worries
    crossingTime: 7.5, // seconds a worry takes to drift past
    comeBackChance: 0.6, // the first one let go always comes back
    comeBackAfter: [1, 3], // seconds, shortest to longest
    tapWeight: 0.25, // weight added by touching one you can't fix
    holdWeight: 1, // weight added per second of holding it
    maxWeight: 3,
  },

  // done: what it says once fixed.
  canFix: [
    { text: "Phone at 4%", done: "Plugged in" },
    { text: "Shoelace undone", done: "Tied" },
    { text: "Alarm not set", done: "Set for 7" },
    { text: "Out of milk", done: "On the list" },
    { text: "Email to answer", done: "Sent" },
    { text: "Dripping tap", done: "Turned off" },
    { text: "Messy desk", done: "Tidied" },
    { text: "Thirsty plant", done: "Watered" },
    { text: "Bill due today", done: "Paid" },
    { text: "Lunch to pack", done: "Packed" },
  ],

  // back: what it says when it returns.
  cantFix: [
    { text: "Rain on Sunday", back: "But what if it rains?" },
    { text: "Monday is coming", back: "It's nearly Monday" },
    { text: "What I said in 2014", back: "Why did I say that?" },
    { text: "What they think of me", back: "They were laughing..." },
    { text: "The train running late", back: "Still not here" },
    { text: "That awkward wave", back: "It wasn't for me" },
    { text: "My team losing", back: "We had it at half-time" },
    { text: "She only replied 'ok'", back: "'ok' with a full stop" },
  ],
};
