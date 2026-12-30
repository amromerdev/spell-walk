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

Save each image with its exact prompt beside it: `art/turnip-brute.png` and `art/turnip-brute.prompt.txt`.
