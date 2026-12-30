# Art style guide

**In one line:** a lino-printed gardening almanac, read by lantern light.

Spell Walk looks like nothing on television. Do not name a show, studio, game or living artist in a prompt, and do not use their images as references.

## The look

| Part | Rule |
| --- | --- |
| Technique | Lino print: carved shapes, slightly uneven ink, visible gouge marks in the shadows |
| Outline | None. Shapes are separated by a thin gap of unprinted paper |
| Colour | Four inks per card: night, cream, lantern, and one terrain colour |
| Light | One warm lantern from the lower left. The far side falls into night |
| Camera | Eye level with the creature, three-quarter view, whole body visible |
| Framing | Square. The creature fills about 70% of the height, with clear space around it |
| Background | Flat night colour with one or two simple plant shapes. No scenery |
| Mood | Dignified creatures who take a silly job very seriously |

## Colours

| Ink | Hex | Use |
| --- | --- | --- |
| Night | `#10201F` | Background, deepest shadow |
| Cream | `#F6EEDA` | Paper, highlights |
| Lantern | `#FFD45E` | The one light source, eyes |
| Compost | `#D39A66` | Compost creatures |
| Glasshouse | `#86DBE6` | Glasshouse creatures |
| Bramble | `#E093CF` | Bramble creatures |
| Pond | `#86B0F5` | Pond creatures |

## Creature design

- Start with a real plant or animal, true to its anatomy. Add one human object that shows its job: a sash, a lantern, a ledger.
- Eyes are small lantern-yellow almonds. No dot eyes, no noodle limbs, no big grins.
- It must be recognisable as a black silhouette at 60 pixels, because that is its size on a phone.

## Prompt template

> Square lino print illustration of [CREATURE], [POSE], carrying [OBJECT]. Carved relief-print texture, visible gouge marks, no outlines, shapes separated by thin gaps of cream paper. Four flat inks only: near-black green #10201F, cream #F6EEDA, lantern yellow #FFD45E, [TERRAIN COLOUR]. One warm lantern light from lower left. Three-quarter view at eye level, whole body, plain dark background with one simple [PLANT] shape. No text, no border.

## First three tests

One each of round, tall and fine-boned, to stress the style before making more.

1. **Turnip Brute:** a huge knobbly turnip with root legs, braced to shove, wearing a frayed rope belt. Compost colour, dock leaf.
2. **Heron Magistrate:** a grey heron standing very straight, a wax-sealed scroll under one wing. Pond colour, bulrush.
3. **Moth Witch:** a furry moth with folded patterned wings, holding a tiny unlit lantern. Bramble colour, blackberry stem.

**Pass if** all three look printed by the same hand, and each can be named from its silhouette.

Save each image with its exact prompt beside it: `art/turnip-brute.png` and `art/turnip-brute.prompt.txt`. The game picks the picture up by its file name; see `art/README.md`.

## On the board

The screen is one print, not a set of app panels. The same rules as the creature art apply to every plot, card, token and button.

| Part | Rule |
| --- | --- |
| Edges | Hand-cut: edges wander by a pixel or two and corners are faceted. No perfect rectangles or circles |
| Paper gap | Printed shapes do not touch. A sliver of cream paper separates each plot, token and card from what is behind it |
| Ink texture | Short gouge marks in every printed area, and a light speckle where the ink did not take |
| Shadows | Hard, offset and flat, like a second block printed slightly out of line. No blur |
| Lantern | One lantern sits on the path between the gardens. Its glow falls off towards the edges and leans to the side whose turn it is |
| Lit and unlit | Bright ink means ready. A creature that cannot attack yet drops into shadow and carries a pond-blue drowsy badge, and its attack number is struck through |
| Glowing edge | A lantern-yellow paper gap means "you can act here". Plots that accept the selected card or creature also show the verb: Plant, Build, Walk, Cast, Spark |
| Numbers | Attack on lantern yellow, bottom left. Health on cream with a rosehip heart, bottom right. Always in the heavy slab face |
| Small icons | Flat single-colour glyphs from game-icons.net for terrain, costs and stats, so nothing blurs at phone size. They stay even after creature art arrives |

### The table

The board is a small stage: a wooden tray of printed earth, tilted away from you, at night.

| Part | Rule |
| --- | --- |
| Tilt | Gentle. The far row is about four fifths the size of the near row, so its numbers still read |
| Ground | One print per terrain, told apart by pattern as well as colour: ridges of earth, glazed tiles, looping canes, ripples and lily pads |
| Creatures | Cut-outs on a stand: cream card edge, bright body, dark carving, name on the foot. Never a card frame |
| Buildings | Smaller cut-outs, always compost brown, at the back left of the plot |
| Planks | Brown wood with brass rivets, wherever one thing ends and another begins |
| Tags | Drowsy in pond blue, Sparked in compost, damage taken in rosehip, tied on at the top right |
| Signs | Walk in cream and Spark in lantern yellow, at the front of the plot, and only when that move is legal now |
| Gardeners | Hats, shadow and two lantern-lit eyes. One portrait per seat. Marigold's frame is yellow, Foxglove's is pink |
| Switches | Brass rim. Yellow and glowing means on |

Two inks are added for the interface only:

| Ink | Hex | Use |
| --- | --- | --- |
| Rosehip | `#EE7785` | Harm: damage numbers, hearts, the flash when a gardener is hit |
| Dim cream | `#7D8D82` | Labels and anything that is not the player's to act on |

**Type:** Alfa Slab One for names, numbers and buttons. Zilla Slab for everything else.

**Motion:** quick and physical. Creatures drop onto their plot and squash; attackers pull back, lunge, and everything holds for a beat on impact. Nothing loops except the lantern's flicker and a drowsy badge's nod. All of it halves at 2x and stops for people who ask their device for reduced motion.
