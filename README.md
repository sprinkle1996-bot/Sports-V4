# Sports V4

Live scores, standings and news for every league you follow. No ads.

V4 is a new app, not an edit of [V3](https://github.com/sprinkle1996-bot/Sports-V3).
It uses the same public data (ESPN, plus the existing news Worker) and nothing
else from it. Apple Sports is the reference for the look: scores you can read at
a glance on the teams' own colors. The app has no color of its own. It takes
your first team's, or the league's when you pick one, as a glow at the top of a
dark or light page. Every game is its own tile, and a live one is lit from each
side by the team on that side.

## Put it on your phone

1. In this repository: **Settings > Pages > Deploy from a branch > `main` / root > Save**.
2. Open `https://sprinkle1996-bot.github.io/Sports-V4/` in Safari.
3. **Share > Add to Home Screen**.

Pins and league order from V3 come across on the first open, because both
apps share that address. V3 itself isn't touched.

## What's in it

- **League tabs**, carried over from V3: My teams, Live, All, then each league, in
  a row that stays put as you scroll. The choice is shared, so moving between
  Scores, Standings and News keeps you on the same league. Hold a league and drag
  to reorder; Settings can reset it.
- **Scores**: *My teams* has today's games plus each team's record and next game.
  *All* has your teams, a shelf of the closest live games, then every league. A
  league tab can narrow to Live, Final or, for college, the Top 25. Swipe the day
  row, or tap the calendar for any date. The day turns over at 4 a.m., so West
  Coast games stay up past midnight.
- **Where to watch**: a block across the top of every live or upcoming score names
  the service and opens it. ESPN links open the exact game; the others open the
  service, since they publish no address per game that the app could look up. TV
  channels open in YouTube TV, or in the network's own app (Settings). `js/watch.js`
  holds the list.
- **Post game threads**: a finished score keeps that block and gains a link to
  Reddit's thread about that exact game. Reddit refuses apps that aren't signed in,
  so, as in V3, `js/threads.js` finds the thread in Arctic Shift, a public archive.
  If it isn't sure of one, the link searches Reddit instead.
- **Odds**: spread, money line and total on upcoming and live games. ESPN has a
  line that moves during play for football and basketball; where it only has the
  pregame one (the NHL, for instance), a live game shows none, not an old one.
- **Live field**, on every game page. Drag the slider, or press play, to run the
  game back. The left-hand team always attacks to the right.

  | Sport | What it shows |
  | --- | --- |
  | Football | Ball, line to gain, each play of the drive; every drive once it's over |
  | Basketball | Every shot on a full court, with the latest one's arc |
  | Hockey | Shots, goals and where the puck was last played |
  | Soccer | Shots, goals and the latest action, plus both lineups in formation |
  | Baseball | Runners, count, the pitches of the at-bat, where the ball was hit |
  | Cricket | Runs by area of the field, the batters, this over ball by ball |
  | Golf | All 18 holes, which are playing hard, where the leaders are |
  | Formula 1 | The real circuit with cars in running order (gaps aren't to scale) |

- **Game page**: line score, win probability you can drag through, plays, box
  score, team stats, recap and clips. Refreshes every 8 seconds when live.
- **Game recap**, at the top of Clips once a game is final. It plays the game's
  clips in the order they happened with the score between them, draws any score
  that has no clip on the live field, and ends on the result. If ESPN has only
  a highlight reel, it uses that. It rebuilds as late clips arrive. Clips stream
  from ESPN; no video is copied.
- **Highlights beyond ESPN.** Baseball clips, recaps and condensed games come from
  MLB's own feed and play in the app. No ad-free video of the Premier League or
  most NFL games is offered in the US, so those games link to the exact
  official video on YouTube (NBC Sports', the NFL's and so on), found through the
  news Worker's YouTube search when you open Clips. They are links, never
  embedded players, so the no-ads rule still holds inside the app.
- **iPhone Duo.** Closed, or open on its side, the tabs sit in the column under the
  clock and the page takes the full height. Open and upright it shows two columns.
  This needs the Home Screen app: in a Safari tab, Safari keeps that column for
  its own buttons and a page can't draw there, so the app shows a tip instead.
- **Standings**: just your teams' tables, or a league's conference and division tables, Top 25 polls, playoff brackets.
- **News**: your teams or any league, read inside the app.
- Team pages, rosters and player pages, from search or any team name.
- **Settings**: hide scores, dark or light look, odds on or off, and
  which leagues show in what order.
- On an unfolded phone, tablet or computer, the list and the game sit side by side.

## How "no ads" is enforced

1. **The browser blocks them.** The security policy in `index.html` lets only
   this site's own scripts run, forbids frames, and limits data to ESPN, MLB,
   the news Worker and the Reddit archive. An ad network has no way to load.
2. **No ad-carrying embeds.** No YouTube, X or Reddit, only links out, and no
   sportsbook names, logos or links beside the odds.
   Clips are ESPN's video files in a plain player.
3. **News is filtered.** Betting promos are dropped, including lines inside a
   story. Reporting about gambling, such as a suspension, is kept.
4. **Stories are rebuilt as plain text**, with links removed. Stories that can't
   be read in full here aren't listed.
5. **Sponsors come off event names.** "Vrbo Fiesta Bowl" is the Fiesta Bowl.

A few names are only a sponsor (ReliaQuest Bowl, some arenas) and stay as they are.
Clips can still show whatever was filmed at the stadium.

## Working on it

No build step and no dependencies.

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # Node 20 or newer
```

| File | What it does |
| --- | --- |
| `js/leagues.js` | Leagues, news feeds, standings columns |
| `js/clean.js` | Everything that removes advertising |
| `js/api.js` | Fetches data and flattens it |
| `js/store.js` | Preferences, kept in this browser only |
| `js/draw.js` | Every field, court, rink and chart |
| `js/views/live.js` | Turns a sport's data into its live field |
| `js/highlights.js` | MLB's clips, and links to official highlights elsewhere |
| `js/views/recap.js` | Puts the game recap together and plays it |
| `js/tracks.js` | Formula 1 circuit outlines |
| `js/views/` | One file per page |
| `sw.js` | Instant and offline opening. Scores are never cached by it |

Pushing to `main` is all a release takes; there are no version numbers to bump.
If you add a file under `js/`, add it to the list in `sw.js` (a test checks this).

Numbers are set in [Barlow](https://github.com/jpt/barlow), under the SIL Open Font
License (`fonts/OFL.txt`); text uses the device's own font. Circuit outlines come from
[bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT License. Scores and stories belong to their publishers.
