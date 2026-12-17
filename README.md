# Clanker: Gadget Panic!

A retro 16-bit style action platformer set in a Japanese village, starring **Clanker**, a small original arcade robot in a samurai-style helmet: navy dome with a gold crest, cream face-guard with a neon cyan visor face, red scarf, gadget backpack and a katana on his back. The pixel art is cut from the concept sheets and bundled inside the game; the sound effects and chiptune music are generated in code. There are no separate image or audio files to keep track of.

## How to play it

1. Unzip the folder anywhere on your computer.
2. Double-click **index.html**. It opens in your web browser on the title screen.

You don't need to install anything or run a server. Keep all the files together in the same folder.
Use a current version of Chrome, Edge, Firefox or Safari.
Music and sound start after your first key press or click, because browsers block audio until then.

## Controls

| Action | Keys |
|---|---|
| Move | ← → or A / D |
| Jump | ↑, W, Space, Z or K (hold for a higher jump, tap for a short hop) |
| Slash (katana) | J or X (tap) |
| Charge Slash | Hold J or X, then let go |
| Pause | Esc or P |
| Sound on / off | M |
| Menus | Arrow keys + Enter / Space, or the mouse |
| Debug view | F3 |

**Touch screens:** on-screen buttons appear after your first tap: move, jump, SLASH (hold to charge) and pause.

## Combat

Combat is all about the katana and precise jumping. There is no shooting and no flying.

**Stomp:** land on a yokai's head to squash it in one go, Mario style, and bounce off it (hold Jump to bounce higher). Touching a yokai from the side or below still hurts. Landing on VENDO-TRON's lid bounces you off and does a small hit, at most once every 1.2 seconds.

**Katana** (Clanker's only weapon, always ready): tap Slash for a quick cut in front of Clanker, while standing, running or jumping. Jump and slash to reach yokai up high. One swing hits everything in its arc.

**Charge Slash:** hold Slash and Clanker raises his blade and starts to charge.
- After about half a second he glows **cyan**: let go for a long charge slash (2 damage).
- After about 1.25 seconds he glows **gold**: let go for a **Spin Slash** all the way round him (4 damage).
- Sparks gather round the raised blade while you charge, and the HUD shows a charge meter.

**Parrying:** the blade cuts the kitsune's spirit flames, the umbrella's raindrops and VENDO-TRON's cans and bottles out of the air.

**Power-ups (Super Mario style):** the katana can be upgraded in two steps.
- **Fire Orb** (glowing orange flame): the katana catches fire: **FIRE KATANA**. Every swing also flings a **flame wave** forward about 6 tiles (288 px). A charged slash sends a bigger wave about 8 tiles that goes through enemies, and a Spin Slash sends one each way. Flame waves burn wooden crates and do double damage to the paper-umbrella Karakasa. You find three in Stage 1-1 and one in the boss arena.
- **Ice Orb** (glowing blue flame): it only works once you have the Fire Katana. Until then it looks faint, says "FIRE?", and can't be taken. Grab it and you have the **ICE KATANA**: the waves fly the same way but **freeze** yokai for 3 seconds. A frozen yokai can't move or attack and is safe to touch, and the next hit **shatters** it. You find three in Stage 1-1, each a little after a Fire Orb. **Heat (boss fights only):** each fire wave uses heat (a small orange bar under FIRE KATANA, one notch per wave; a charged wave uses more). It refills slowly by itself, and faster when your blade hits the boss. With no heat left the katana just slashes and puffs smoke ("TOO HOT!"). **Boss fights have no ice** (it was too strong there): if you walk into a boss arena with the Ice Katana, it turns back into the Fire Katana.
- At most 2 waves can be on screen. Waves also knock enemy projectiles out of the air.
- **Getting hit** while powered up takes away one level instead of a heart: Ice → Fire → normal katana. Losing a life takes all of it away.
- The wave distance and speed are in `CONFIG.fire`, and the freeze time is in `CONFIG.ice`, both at the top of `game.js`.

**Breaking things:** the katana breaks crates and vending machines. A normal slash counts as 1 hit, a charge slash as 2 and a spin slash as 4 (set in `CONFIG.breakables`).
- **Wooden crates** break after **2 hits**. They crack and shake as you hit them, and fire waves burn them at once. Crates come back after about 7 seconds, so you can never block your own way.
- **Vending machines** break after **4 hits**. They burst open in a shower of cans and bottles (+500 points) and stay broken until the stage restarts.

The enemies are **yokai**. The slime, kitsune and kamikaze come from the Aoki Forest enemy sheet, with their own idle, move, attack and defeat animations:

| Yokai | Hits to defeat | Behaviour |
|---|---|---|
| **Forest Slime** | 1 | A wobbly teal slime. Oozes back and forth, then wobbles and leaps at you when you get close |
| **Karakasa** | 2 | A red paper-umbrella spirit with one big eye on its handle. Floats and sways unpredictably, then rains three drops down from above |
| **Kitsune Spirit** | 2 | A white fox spirit with a blue flame. Floats about, always watching you, and throws spirit flames straight at you |
| **Forest Kamikaze** | 3 (or one Spin Slash, or a stomp) | A little straw-hat swordsman. Walks its patch, crouches with its blade up, then dashes forward in a slash. It stops at edges, so it never falls into canals |

A yellow **!** appears over a yokai just before it attacks.

**Hazards:**
- **Loose roof tiles** that fall on a rhythm. A shadow on the ground warns you first.

### Boss: VENDO-TRON

VENDO-TRON is a giant Japanese vending machine that fights you on a sunny shopping street.

- **Its attacks:**
  - It walks toward you, but never shoves you against a wall.
  - It fires volleys of cans and bottles, which you can slash out of the air. The last throw of each volley is a **power orb** (harmless): a **Fire orb**, thrown only while you don't have the Fire Katana. Catch it in the air or pick it up where it lands (one orb at a time).
  - It opens its dispenser ("OPEN!") and releases forest slimes. The open flap is a weak point.
  - It charges across the arena and gets dizzy when it hits the wall.
  - Below half health it also leaps and sends shockwaves along the ground. It also launches cases of drinks that land as temporary obstacles: watch for their shadows. They pop after a few seconds, and it smashes them if it runs into them.
- **Defeat:** it jams, spits out its whole stock, shows OUT OF ORDER and topples over.
- **Where to hit it:**
  - Every slash counts, body included (it has 24 health).
  - Its **head** (jump and slash) and its **open dispenser mouth** are weak points: hits there do double damage ("CRITICAL!").
  - While it's **dizzy**, every hit does double damage too.
  - Its big arms hurt to touch, so there is no safe spot right beside it.
  - After each hit it reels for a moment (0.3 s) and slashes in that time bounce off, so mashing the button doesn't help much.

### Boss: the BAMBOO SPIRIT (World 2)

An old yokai of the grove: straw hat, green robes, long white beard, a dark mask and a bamboo staff. He floats down from the canopy and fights with the power of bamboo (30 hits of health). The arena is the clearing with three bamboo stumps, plus two Fire crates.

- **Bamboo Shot:** he aims his staff and fires sharpened bamboo at Clanker. Jump, duck under it or cut it with the katana.
- **Spinning Leaves:** he spins and rings of leaves fly out in every direction. Each ring is turned a little, so look for the gap; the katana cuts leaves too.
- **Bamboo Pillars:** a blinking "!" marks the ground, then a bamboo pillar bursts up (it hurts and throws you up). The pillar then stands for about 2 seconds as a platform before it crumbles.
- **Phases:** CALM, then **AWAKENED** below 2/3 health (faster, 2 shots, 2 rings, 3 pillars) and **FURY** below 1/3 (a fan of 3 shots, 3 rings, 4 pillars, attacks chain into each other and his jump landings send shockwaves). The two gold marks on his health bar show where the phases change.
- **Fire burns him:** fire waves do double damage.
- **Leaf shield:** hit him with 3 fire waves in a row and he raises a whirl of leaves that blocks fire waves for 3 to 4.5 seconds (longer in later phases). The katana blade still goes through it, and hitting him with the blade resets the count.
- In boss arenas the Fire crates come back 5 seconds after you break them, with a new orb inside (unless that orb is still lying on the floor).
- Every hit counts, even on his body; projectiles fly through stumps, so you must dodge or cut them.

### Boss: MECHA KAPPA (World 3)

A grumpy kappa captain on a red-and-white fishing boat fitted with cannons, a torpedo launcher and mechanical wheels. The arena (Kappa Bay) has docks on both sides joined by a permanent wooden dock bridge over the water, and two mooring posts (walk past them, or hold on beside one against the whirlpool). Mecha Kappa sails in the bay in front of the bridge: touching him still hurts, so cross while he is up on a dock, while he has **dived** under the bay, or bounce over his head.

- **Dive:** "DIVE!" — he sinks under the bay; only his shadow and bubbles show. Tall columns of water burst up under Clanker, anywhere in the arena: out of the bay, through the bridge or up through the quays (a ring of foam, or cracks in the cobbles, warn first: step aside). 2 columns, then 3 in the later phases. He can't be hit or touched while under, then he surfaces somewhere else. He has 32 hits of health. **The kappa himself (head and body above the deck) takes double damage**; the boat takes normal damage.

- **Cannon:** cannonballs lobbed at Clanker that burst where they land (2, then 3, then a fan of 3). The katana cuts them out of the air.
- **Torpedo:** skims along at ankle height: jump it (or cut it).
- **Sea mines** (from phase 2): bob on the water, blink faster, then explode.
- **Water spiral** (from phase 2): a whirlpool in the middle of the bay pulls Clanker towards it. Stand at a **mooring post** to hold on.
- **Jump** (from phase 2): he leaps onto the dock Clanker isn't on (a shadow shows where); the landing sends splash waves along the ground. He fires once from the dock, then jumps back into the bay.
- **Phases:** CAPTAIN, then DAMAGED below 2/3 (scorched, patched with planks) and OVERHEAT below 1/3 (cannons glow orange, everything faster, attacks chain together).
- Two Fire crates refill during the fight, and the heat bar applies.
- **There is a secret** in this fight. (Spoiler, for the curious: stand close to him, face him and press DOWN. Clanker bows, ぺこり! If he isn't in the middle of an attack, he bows back, his hat flies off, the water spills out of the dish on his head (あっ!) and he is stunned for 2 seconds: every hit does double damage. Then the hat comes back and he fumes (ムッ!). It works once per encounter, losing a life does not bring it back, and if he is attacking the bow just fails and you can try again. Clanker can't be hurt while bowing.)


## Secrets without gadgets

There are no gadgets or flying any more: everything is reached by running, jumping and timing.
- **The high wooden deck** near the apartments: a long jump off its end grabs a coin and a paper crane.
- **The three low crawlspaces** (under low wooden decks) are just tall enough for Clanker to squeeze under.
- **The park coins** need a full jump, and **the canal coins** a well-timed jump from the sliding platform.

## Treasure

| Item | Where | Points |
|---|---|---|
| **5 yen coins** (brass, with a see-through hole and a small ¥ above it; their size is `CONFIG.coinScale`) | All over the level | 100 each, and they build combos |
| **50 yen coins** (gold with a dotted rim, a see-through hole and a small ¥ below it) | Rarer: high up and in hidden spots (12 of the 58 coins in Stage 1-1) | 500 each |
| **Omamori** (protective charms) | One inside each of the 3 secret areas | 1,500 |
| **Tsuru** (paper cranes) | The hardest optional spots: a long jump off the high wooden deck, a crawlspace, high above the hover platforms and the apartment roof, plus one in the boss arena | 2,000 |

Secret areas give an extra 1,000 points the first time you find them.

**Combos:** collect coins or defeat enemies in quick succession. 5 in a row doubles the points, 10 triples them and 20 quadruples them.

**Extra lives:** you get one every 10,000 points.

**Stage-clear bonuses:** time left, hearts left, and 5,000 points for collecting every yen coin.

You have 3 lives with 3 hearts each:
- **A hit or a canal fall** costs one heart. After a canal fall, Clanker respawns on safe ground nearby.
- **Losing all your hearts** costs a life, and you restart at the last checkpoint lantern.

## Clanker's animations

All characters are 16-bit pixel art (see "The art" below). Clanker has: idle (breathing, katana sheathed on his back), run, jump, fall, landing, slashing (standing, running and in the air), charging with his blade raised, the Spin Slash, taking damage, defeat and victory. The animations only change how he is drawn; his hitbox, movement and jumping are unchanged.

## The world

**World 1, Sakura Village**, a village on the edge of Tokyo, is fully playable:
- **Stage 1-1:**
  - dirt lanes, rice paddies, a scarecrow, haystacks, wooden fences and persimmon trees
  - white kura storehouses with walkable roofs
  - canals, and a park with a shrine, torii gate, banners and bamboo
  - one little shopping lane hung with paper lanterns, and rooftop routes
- **Stage 1-B:** the boss fight against VENDO-TRON.
- The stage ends at a red gate with a swinging **ゴール** banner (Japanese for "goal").

**World 2, Bamboo Forest**, unlocks when you beat VENDO-TRON:
- **Stage 2-1** (200 tiles, two checkpoints) runs through four sections:
  1. **Forest Entrance:** the last sakura of the village, a signpost (竹林, "bamboo forest"), a mossy torii, a brook. Easy, with a few enemies.
  2. **Deep Bamboo Grove:** dense bamboo and light shafts, bamboo-spike pits, a high **canopy route** on wooden decks (50 yen coins and an Ice crate up there), and a **hollow log** hiding an omamori.
  3. **Waterfall Crossing:** a wooden bridge, a bamboo raft over the river, mossy stepping stones, and a rope lift up beside the great waterfall. **Behind the falls** is a hidden cave with an omamori.
  4. **Ancient Shrine:** stone stairs, mossy torii and stone lanterns, an abandoned temple with a walkable roof and a crawlspace under its floor (the third omamori), loose roof tiles, a jizo statue, and the second checkpoint before the shrine gate.
- **Stage 2-B:** the Bamboo Spirit.
- Bamboo-spike pits work like the canals: falling in costs a heart.
- **Orbs in crates:** in World 2 the Fire and Ice orbs are **inside wooden crates**, like Mario's ? blocks. A crate with an orb glows orange (fire) or blue (ice) through its slats; break it and the orb pops out. The crate comes back empty.
- World 2 has its own music: a koto-like tune in a traditional Japanese scale.
- The scenery is painted ahead of time by the scripts in the design workspace and stored in `assets16/print/` (`bb_*` files); the boss frames are the `kt_*` files.

**World 3, Harbor Town**, unlocks when you beat the Bamboo Spirit:

- **Stage 3-1** runs from the harbour gate to the lighthouse: the **Fish Market** (a wooden fishing-village street built from World 1's shops: awnings to stand on, vending machines, slippery puddles, a couple of barrels to slash), **the Piers** (open sea: falling in costs a heart; **buoys sink** while you stand on them; a secret walkway hides under the raised boardwalk), the **Fishing Fleet** (boats bob on the swell; a **net** is a trampoline), the **Cargo Ship** (gangway, containers, a crane hook to ride, then the dark hold where **barrels roll at you**) and the **Lighthouse Pier** (spray and a blinking "!" warn of a **crashing wave**: stand on a sea wall). Checkpoints at tiles 87 and 161; the goal gate is at the lighthouse.
- **Barrels:** slash a market barrel and it rolls away, bowling over any yokai in its path.
- **New yokai:** **Kani Guard** (a crab that flashes a "!", swipes a water wave, then pants for a second with its claws down: hit it then for double damage. Now and then it raises its claws and blocks a slash from the front; fire, ice, stomps and hits from behind always land), **Umibozu Mini** (a small sea spirit that rises from the water, throws a water orb and sinks again), **Kasa-Tako** (a floating octopus in a straw hat; its ink bombs slow Clanker for 2 seconds), **Bake-Tarou** (looks like an ordinary barrel... until you get close: then it rolls at you and gets dizzy when it hits something, taking double damage) and **Suna-Ami** (a fisherman spirit that throws a net: it doesn't hurt, but holds Clanker for a second; mash the buttons to break free). The stage ends with a climb up the rocky cliffs to the lighthouse plateau, jumping from ledge to ledge. (Skilled players can skip the lantern terrace: a full-speed, full-height jump from the very edge of the pine terrace reaches the shrine hill directly. Miss it and you land safely on the lantern terrace.) In the background the giant octopus monk **Tako-Nyūdō** rises out of the sea near the lighthouse.
- **Stage 3-B:** Mecha Kappa.
- 3 omamori: under the boardwalk, at the top of the trampoline net's bounce, and behind a fake container in the cargo hold.
- World 3 has its own music: a bright sea-shanty tune in the Japanese "yo" scale.
- Harbor Town code is in `harbor.js`; its art is the `hb_*`, `en3_*` and `mk_*` files.

### The art: straight from the concept sheet

The look comes from the concept sheet (`Clanker_Gadget_Panic_Pixel_Art_Sheet`). Clanker's poses, the umbrella yokai, VENDO-TRON, the yen coins, the omamori, the ground, stone pillars, crates and bricks, the lanterns, the 東京 banner, the sakura tree, the title logo and the whole backdrop (Fuji, Tokyo Tower, the neon city, temples and the castle) are cut straight out of it. Those cut-outs are in `assets16/print/`.
- The slime, kitsune and kamikaze frames, their defeat poses, the kitsune's flame and the slash effect come from the Aoki Forest enemy sheet.
- Clanker, the umbrella and VENDO-TRON have a single pose each, so the game animates them by moving them. Clanker's katana is drawn in code.
- The backdrop slides slowly across once over the length of a stage.
- Buildings, poles, fences, planks and the small props are still the 16-bit pixel art (`assets16/`). They keep their exact footprints, so walkable roofs, awnings, vending machines and the goal gate are where they always were.
- Garden walls behind the path are green hedges, and every block on the path is a wooden crate you can stand on.

`assets16.js` bundles all the images into one file, so the game runs when you double-click `index.html`.

World Select also shows **Bamboo Forest**, **Harbor Town**, **Mountain Shrine** and **Cloud Castle**. They're locked and marked "coming soon".

## Files

| File | What's inside |
|---|---|
| `index.html` | The page |
| `style.css` | Centred 16:9 layout that scales to any window |
| `game.js` | Engine and gameplay: config, input, pixel-art toolkit, sprites and scenery, terrain, parallax backgrounds, levels, particles, collectibles, shots, hazards, player, camera, HUD, gadgets, and the game loop |
| `audio.js` | Sound effects and the music sequencer, with every track written as note patterns |
| `enemies.js` | The four yokai, their projectiles, VENDO-TRON and the Bamboo Spirit |
| `harbor.js` | World 3: the harbour background, buoys, barrels, waves, the five sea yokai and Mecha Kappa |
| `screens.js` | Saves, settings, high scores, the world list, mouse and touch input, and every menu and result screen |
| `assets16/` | The 16-bit sprite sheets (PNG, transparent) and their frame maps (JSON). See `assets16/ASSETS.md` |
| `assets16.js` | The same sheets bundled for the game |

The numbers for game feel and the katana are all in `CONFIG` at the top of `game.js`. The level layout is in `LEVELS`, where 1 tile is 48 pixels.

**SNES TV FILTER** (in Options, off by default): scanlines, a faint glow, darker corners and rounded screen edges, like playing on an old TV. It's a single light overlay, so it doesn't slow the game down. Your choice is remembered.

Progress, settings and high scores are saved in the browser. To clear them, use **Options → Reset progress**.

## Known limitations

- Worlds 1 to 3 are playable. Worlds 4 and 5 need their own levels, enemies, bosses and music.
- Saves are per browser, so private browsing starts fresh.
- Fullscreen depends on the browser allowing it.
- The game is tuned mainly for keyboard play. The touch controls work but are less precise.
