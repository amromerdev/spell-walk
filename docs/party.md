# Party play

One TV screen, two to four phones. The TV shows the board to everyone; each phone shows one player's hand and controls.

## 1v1

The rules in [rules.md](rules.md), unchanged.

## 2v2

Marigold against Foxglove, two gardeners a side. The turn rules are the 1v1 rules. What changes is who shares what.

| | |
| --- | --- |
| Health | One total for the team, starting at 35 |
| Garden | Teammates share the same four lanes, creatures and buildings |
| Cards | Each player has their own 40-card starter deck and hand. Teammates cannot see each other's hand on screen, but may talk |
| Turn order | Teams alternate: first team's first player, second team's first, first team's second, second team's second, and round again |
| Opening | Everyone draws 5 cards. The very first turn has 1 action. The second player to move draws 1 extra |
| Actions and walks | 2 actions and 1 free walk on your own turn. They do not carry over to your teammate |
| Using creatures | On your turn you may walk or Spark any of your team's creatures, whoever planted them |
| Attacking | Every ready creature in the garden attacks at the end of either teammate's turn |
| Drowsy | A creature is drowsy for the rest of the turn it was planted, and ready on your teammate's turn |
| Home bonus | +1 attack on home terrain, as in 1v1 |
| Buildings | Work at the start of either teammate's turn |
| Empty deck | Counted for each player. The damage comes off the team's health |

Over 3,000 bot matches the first team won 48.2%, and a match took about 26 turns, or 6 to 7 each. See [balance-2v2.md](balance-2v2.md).

## Rooms

- The TV shows a four-character code and a QR code. Codes have no vowels and no look-alike characters.
- Any empty seat can be given to the bot, so three people can play 2v2.
- **A phone refreshes or sleeps:** it reconnects by itself and gets its seat and hand back.
- **Someone leaves for good:** the TV offers to let the bot play for them. They can still come back, or someone else can take the seat over from the bot.
- **The TV refreshes:** it gets the same room back.
- **The server stops:** its rooms are gone. Nothing is saved to disk.

## How it works

1. A phone sends an intent, such as "play card 2 in lane 3", with the number of the last step it has seen.
2. The server checks the seat, the step number and the engine's list of legal moves. If anything is wrong it changes nothing and sends that phone the current board.
3. Otherwise it applies the move and sends every screen the step: animation cues, and the board they should end on.
4. Each screen plays the cues and checks that it has arrived at that board.

Hidden cards are removed on the server, separately for each screen. The TV is told how many cards a player holds and never which.

This is built for a home network. The connection is not encrypted, and anyone on the same Wi-Fi with the code can join. To play over the internet it would need hosting behind HTTPS; set `PUBLIC_URL` to the address phones should use.

## Sound

The TV plays everything and phones start muted, so four phones do not talk over each other. The TV has separate Effects, Music and Mute buttons. Browsers keep a page silent until someone clicks or taps it, so a refreshed TV asks for one click.
