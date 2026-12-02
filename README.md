# melody-in-frame-01

[![make.fun · u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2?utm_source=github&utm_medium=readme&utm_campaign=u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![rank](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/7tomars/melody-in-frame-01/rank.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![reward](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/7tomars/melody-in-frame-01/reward.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2?utm_source=github&utm_medium=readme&utm_campaign=u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)

A small, dependency-free Node.js program that draws the holder's SYMPHONY
Prelude "Your Melody" section as a framed concert card and writes it to
`entry.png` (1024x1024). The eight notes — E4 · C4 · D4 · D4 · D4 · C4 · A5 · E5,
all eighth notes — are placed at their true pitch heights on a treble staff
with beamed stems, note-name labels, and the caption from the original card.
Below the staff sits the holder's Melody No. 851 (Prelude Pass, Rhapsody
No. 1, BNB Chain), derived from the holder's own address (Binance Agent ID
7tomars.ai) by SYMPHONY's public recipe. Everything is rendered from scratch:
a hand-written rasterizer with an embedded single-stroke vector font, and a
from-scratch PNG encoder (zlib + CRC32). No external packages.

## Run it

```sh
node main.ts
```

This writes `entry.png` into `$MAKEFUN_OUTPUT_DIR` (falling back to
`/output`).

---

Entered on make.fun for the "Melody in Frame" bounty.
