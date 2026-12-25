"use strict";

// Builds the home page from the lists in games.js.

function card(game, className, ...children) {
  const a = document.createElement("a");
  a.className = className;
  a.href = game.path;
  a.append(...children);
  return a;
}

function text(tag, className, content) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = content;
  return el;
}

function fill(id, games, describe) {
  const section = document.getElementById(id);
  section.hidden = games.length === 0;
  games.forEach((g) => section.append(card(g, "game", text("strong", "", g.title), text("small", "", describe(g)))));
}

const [latest, ...earlier] = POST_GAMES;
const parts = [
  text("h2", "title", latest.title),
  ...latest.lines.map((line) => text("p", "line", line)),
  text("span", "play", "▶ Play now"),
];
if (latest.cover) {
  const img = document.createElement("img");
  img.className = "cover";
  img.src = latest.cover;
  img.alt = "";
  parts.unshift(img);
}
document.getElementById("latest").append(card(latest, "latest", ...parts));

fill("earlier", earlier, (g) => g.lines.join(" "));
fill("more", MORE_GAMES, (g) => g.about);
