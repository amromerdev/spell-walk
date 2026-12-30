# Art slots

Drop a finished picture here and the game uses it. No code change is needed.

- **Name:** the card's id from `src/data/cards.json`, for example `turnip-brute.png`.
- **Format:** `.png`, `.webp`, `.jpg` or `.avif`.
- **Shape:** square, at least 512 × 512. The game crops to a square and carves the edge itself, so leave no border or text in the picture.
- **Where it shows:** the card in the hand, the large card shown when it is played, and the piece on the board, in an arched frame.
- **Better on the board:** add `<card-id>-standee.png` too, the same creature with a transparent background and its feet on the bottom edge. It then stands on the ground as a cut-out, like the placeholders do.

Keep the exact prompt beside each picture as `<card-id>.prompt.txt`, so the style can be repeated.

The first three slots to fill, per `docs/art-style.md`:

| File | Card |
| --- | --- |
| `turnip-brute.png` | Turnip Brute |
| `heron-magistrate.png` | Heron Magistrate |
| `moth-witch.png` | Moth Witch |

Until a file exists, the card shows its placeholder icon from `public/icons/`, and the board shows a cut-out made from that icon in `public/standees/`. If you change an icon, run `python3 scripts/cut-standees.py` to cut it again.
