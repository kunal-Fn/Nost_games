// Level 1: Can't Fix It.
// A level is only words and rules; ../worries.js plays whatever is in LEVEL. For a new level,
// copy this file, change the values and point the level's <script> tag in index.html at it.
// Opening and closing lines: The Emotion & Axiom (YouTube).

const LEVEL = {
  title: "Can't Fix It",
  opening: "If it can be fixed, fix it. If it can't, worrying won't.",
  howTo: "Tap what you can fix. Flick away what you can't.",
  choose: "Which one is yours?",
  // First line: alone on an empty screen. Second: once the player's own worry has drifted back.
  closing: ["It was out of your hands.", "It never left your mind."],

  rules: {
    seconds: 30, // then the screen clears, which takes a few seconds more
    newWorryEvery: 1.45, // seconds between everyday worries
    crossingTime: 7, // seconds an everyday worry takes to drift past
    comeBackChance: 0.35, // for everyday worries that can't be fixed
    comeBackAfter: [1.5, 3], // seconds, shortest to longest
    yoursArrives: 2.5, // seconds into the round
    yoursReturnsAfter: [3, 2.4, 1.9, 1.5], // seconds; it comes back sooner each time
    yoursSize: [1, 1.2, 1.45, 1.7], // and larger
    lingerWeight: 0.1, // weight your worry gains per second just by staying
    holdWeight: 0.7, // weight added per second of holding on
    maxWeight: 3,
  },

  // The player picks one. back: what it says each time it returns, in fewer words.
  yours: [
    { text: "What they think of me", back: ["They were laughing...", "Were they?", "At me?"] },
    { text: "That message left on read", back: ["They've seen it...", "Too much?", "Why?"] },
    { text: "What I said back then", back: ["Everyone went quiet...", "Did they?", "Why that?"] },
  ],

  // Said quietly after letting your worry go. Then nothing, once the list runs out.
  lettingGo: ["There. Gone.", "Gone again."],

  // Said one after another while your worry is held.
  holding: [
    "Go over it once more.",
    "What if you'd said it differently?",
    "There must be something.",
    "Once more, to be sure.",
  ],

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
    { text: "Light left on", done: "Off" },
    { text: "Lost keys", done: "Found" },
    { text: "Wet laundry", done: "Hung up" },
    { text: "Button loose", done: "Sewn on" },
  ],

  // back: what it says when it returns.
  cantFix: [
    { text: "Rain on Sunday", back: "But what if it rains?" },
    { text: "Monday is coming", back: "It's nearly Monday" },
    { text: "The train running late", back: "Still not here" },
    { text: "That awkward wave", back: "It wasn't for me" },
    { text: "My team losing", back: "We had it at half-time" },
    { text: "She only replied 'ok'", back: "'ok' with a full stop" },
  ],
};
