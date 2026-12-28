# Nost Games

Nostalgic games that run in the browser. Play: https://nostgames.com/

Each game lives in its own folder under `games/`
and is plain HTML, CSS and JavaScript, so it runs by opening its `index.html`.

| Game | Folder | Controls |
| --- | --- | --- |
| Snake | `games/snake/` | Arrows / WASD / 2 4 6 8, Space or 5 to pause, swipe on phones |
| Brick Breaker | `games/bricks/` | Arrows / A D / 4 6, 2 or Up to launch, Space or 5 to pause, drag on phones |
| Star Patrol | `games/star-patrol/` | Arrows / A D / 4 6, 2, Up or Space for a star burst, P or Enter to pause, drag and double tap on phones |
| Can't Fix It | `games/worries/` | Throw, poke or grab the worry; arrows throw and Space pokes. Words and rules are in `levels/` |
| Still Right | `games/still-right/` | Tap or drag the shape that fits; 1 2 3 pick a shape, Space taps the creature. Words and rules are in `level.js` |

## Install on a phone

The site is a PWA. Android (Chrome): menu → Install app. iPhone (Safari): Share → Add to Home Screen.
It opens full-screen and works offline after the first visit.

The home page is built from `games.js`: add a new post game above the others and it takes the top
spot, while the rest move down to "From the Shorts".

When adding a game, list its files in `FILES` in `sw.js` and bump `CACHE` (e.g. `nost-games-v8`)
so installed copies pick it up offline.
