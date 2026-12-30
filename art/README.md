# Art slots

Drop a finished picture here and the game uses it. No code change is needed.

- **Name:** the card's id from `src/data/cards.json`, for example `turnip-brute.png`.
- **Format:** `.png`, `.webp`, `.jpg` or `.avif`.
- **Shape:** square, at least 512 × 512. The game crops to a square and carves the edge itself, so leave no border or text in the picture.
- **Where it shows:** the creature's token on the board, its card in the hand, and the large card shown when it is played.

Keep the exact prompt beside each picture as `<card-id>.prompt.txt`, so the style can be repeated.

The first three slots to fill, per `docs/art-style.md`:

| File | Card |
| --- | --- |
| `turnip-brute.png` | Turnip Brute |
| `heron-magistrate.png` | Heron Magistrate |
| `moth-witch.png` | Moth Witch |

Until a file exists, the card shows its placeholder icon from `public/icons/`.
