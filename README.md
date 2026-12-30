# Peg Cup

A small, TV-friendly New Year’s Eve peg game tournament manager. It runs as a static site with no build step or server. Tournament data is saved in the current browser on the current device.

## Run it

Open `index.html` in a modern browser. Add between 2 and 16 players, choose a wheel or pot draw, then lock in the randomized first round. Enter each match’s scores to advance its winner. Players who lose an actual first-round match can be redrawn once into the separate Second Chance bracket.

Use **Full Screen** before casting to a TV. **TV Scoreboard** hides the registration controls and shows the bracket larger. Match scores and tournament state remain saved when the tab is closed.

## Publish with GitHub Pages

The files in this folder can be published directly from a GitHub repository. Create a repository, add these files to its root, then open **Settings → Pages** and choose **Deploy from a branch**, branch `main`, folder `/ (root)`. GitHub Pages will provide the site URL after it deploys.

## Notes

- Data uses browser `localStorage`; it does not sync across devices or browsers.
- Use **Reset Tournament** to clear the current tournament from this browser.
- The second-chance bracket is an independent losers bracket and does not feed back into the main bracket.
