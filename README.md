# The Peg Game

A TV-friendly New Year's Eve peg game tournament manager. It runs as a static site with no build step or server. Tournament data is saved in the current browser on the current device.

## Run it

Open `index.html` in a modern browser and add between 2 and 16 players. Each name appears as a ball in the pot. Draw two balls to reveal a matchup, enter its score, then draw the next pair. First-round losers appear in the Second Chance pot and fill open bracket places one matchup at a time.

Use **Full Screen** before casting to a TV. **TV Scoreboard** hides the registration controls and shows the bracket larger. Match scores and tournament state remain saved when the tab is closed.

## Publish with GitHub Pages

Publish these files from the root of the `main` branch using GitHub Pages. GitHub Pages provides the site URL after deployment.

## Notes

- Data uses browser `localStorage`; it does not sync across devices or browsers.
- Use **Reset Tournament** to clear the current tournament from this browser.
- Each first-round loser can be drawn once into an open Round of 16 place.
