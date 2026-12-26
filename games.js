// What the home page shows.

// Games made for the Shorts, newest first. The first one gets the top of the page; the rest
// move down to "From the Shorts" by themselves. For a new week, add a game above the others.
// cover is optional: a small two-colour picture, shown enlarged.
const POST_GAMES = [
  {
    title: "Still Right",
    lines: ["Being judged wrong doesn't make you wrong."],
    path: "games/still-right/",
    cover: "games/still-right/cover.png",
  },
  {
    title: "Can't Fix It",
    lines: ["It was out of your hands.", "It never left your mind."],
    path: "games/worries/",
    cover: "games/worries/cover.png",
  },
];

const MORE_GAMES = [
  { title: "Snake", about: "The classic phone game", path: "games/snake/" },
  { title: "Brick Breaker", about: "Paddle, ball and a wall of bricks", path: "games/bricks/" },
  { title: "Star Patrol", about: "Guard the planet from raiders", path: "games/star-patrol/" },
];
