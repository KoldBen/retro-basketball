# Retro Basketball

A retro pixel-art basketball game: arcade 5-on-5 action on the court plus a full
franchise career. Teams are based on the 30 NBA cities (names and colors); every
player is fictional.

**Play it online: https://koldben.github.io/retro-basketball/**

## How to play

Double-click `index.html` (any modern browser: Chrome, Edge, Firefox, Safari).
No install, no internet needed. Progress saves automatically in the browser.
Use **SETTINGS > BACKUP SAVE** to download a backup file of your career (and
**RESTORE SAVE** to load one), handy before clearing browser data or to move a
career to another computer.

New to the game? Choose **TUTORIAL** on the title screen: 4 short lessons
(shooting, driving, passing, defense) that take about a minute.

**3-POINT CONTEST** (title screen): 25 balls on 5 racks around the arc in 40
seconds. The last ball on each rack is a money ball worth 2, and you pick one
money rack where every ball is worth 2. Shoot with your own team or the league's
best shooters and chase your personal best.

**CLUTCH TIME** (title screen): 8 end-of-game challenges on the real engine
(down 2 with 10 seconds left, get a stop, steal it back, a miracle comeback...)
with your career roster against your rival. Earn up to 3 stars on each.

## Controls

Just move and two buttons:

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | WASD / arrows | Left stick | Left side of screen (virtual stick) |
| Shoot (defense: jump to block) | Space | A | SHOOT |
| Pass (defense: steal, or switch player from far away) | E | X or B | PASS (or tap a teammate on the right side) |
| Pause | Esc / P | Start | II button |

Hold SHOOT and let go at the top of the jump for a perfect shot; a quick tap just
shoots. Near the rim, SHOOT lays it up or dunks. Sprinting and crossovers are
automatic: keep running one way to sprint, cut hard next to a defender to cross
him over. Pass to a teammate cutting to the rim for an alley-oop.

Passing is automatic once the ball leaves your hands: the teammate runs to meet
it on his own, so aim at him and press PASS. Press SHOOT while the pass is on
its way and he shoots as soon as he catches it.

**Game speed**: SETTINGS (or OPTIONS in the pause menu) > GAME SPEED. NORMAL is
the default, SLOW gives you even more time to react, and FAST is the original
arcade pace. The clocks slow down too, so scores come out the same at every speed.

On a keyboard everything sits under your left hand (WASD, E, Space); J and K
also still shoot and pass. Phones and tablets (iPad included) play in landscape
with a floating thumb stick on the left half of the screen and big SHOOT and
PASS buttons on the right.

**Game plan**: before a game (GAME PLAN on the game day screen) or from the pause
menu, set your offense (Balanced, Run & Gun, Pound Inside, Slow It Down) and
defense (Balanced, Pressure, Pack the Paint). Opponents play to their rosters,
and the game day screen tells you their style. Trailing late? Swipe at the ball
to foul and stop the clock.

## Career mode

* Pick any of the 30 teams, season length (12-82 games) and quarter length.
* Play every game on the court or simulate it. Win to earn coach credits (CC).
* Spend CC on player training, coaching staff and facilities.
* Manage morale, chemistry, fans and the owner's expectations (miss them and you get fired).
* Press conferences, rivalries, trade offers, injuries, records and milestones.
* Legends retire: Hall of Famers, and franchise greats get their numbers hung in the rafters.
* All-Star Weekend: the 3-point contest (you take the shots for your players) and East vs West.
* Playoffs, awards, the draft lottery and draft, re-signing and free agency.
* 31 achievements in the Trophy Room carry across careers.

## Files

* `index.html`: the game
* `js/`: all code. Graphics, fonts, music and sound effects are generated in code.
* `tools/serve.py`: optional local web server (`python tools/serve.py`, then open
  http://localhost:8765). It tells the browser never to keep old copies, so a
  refresh always loads the newest version of the game.
* `tools/`: developer tests (Node.js): `simtest.js` (season sim),
  `matchtest.js` (real-time engine balance), `uitest.js` (all screens; add
  `--layout` to flag overlapping or off-screen text), `tuttest.js` (tutorial
  lessons), `bottest.js` (a bot plays full games), `fuzztest.js` (random
  button mashing through every mode), `inputtest.js` (one press = one action
  at 60/120/144/240 Hz), `careerfuzz.js` (presses random buttons on every
  screen through whole seasons), `contesttest.js` (3-point contest rounds),
  `clutchtest.js` (clutch challenges), `passtest.js` (a scripted player aims
  passes the way a person does and counts how many are caught)
