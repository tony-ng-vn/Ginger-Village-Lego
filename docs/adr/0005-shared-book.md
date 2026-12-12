# Build one house from a shared instruction book

[ADR 0006](0006-small-bricks.md) changes the page count and pieces for new houses.
The original instructions below still apply to houses started with the first book.

The clearing is the front door.
A new builder starts with a name and gets a link to share with one partner.
The public gallery stays at `/village`.
The old `/demo` address opens the clearing.

This replaces the solo switcher in [ADR 0003](0003-balanced-asymmetric-kits.md) and the original specification.
The switcher let one visitor see the whole house, which made demonstrations easy.
It also taught visitors that they could finish on their own.
The game now needs two builder slots on every page.
We keep the private link recovery rules from [ADR 0002](0002-zero-login-pair-links.md).
The server checks which slot may place each piece.
It cannot tell how many people control the browsers.

## Why the page turns together

The original stage rule let one person place seven walls and decorations before their partner placed anything.
The new book groups the same 44 targets into 21 steps.
One builder sets the rug while the other puts in the fireplace.
Each has 22 pieces in total.
The window trim page gives the first builder a wreath as well.
The grove gives the second builder two pines.
Both builders hang lights on the last page.

Either person may go first.
Stopping after a page means more waiting if someone leaves, but it keeps the pair on the same part of the house.
A timer would require both people to stay connected and penalize the slower builder.
A saved page lets either person put down their piece and come back later.

## How a page survives a refresh

The client and server both call `getBuildStep` on the saved placements.
They look for the earliest incomplete page of the current stage and pick the first missing target for each slot.
A new page number in storage would need separate updates whenever someone took back a brick.
Using target IDs also keeps houses built in the old order playable.
Previously placed lights stay in place on those houses.

The client shows a rendering of one piece from the existing 3D catalog.
It turns the piece to the right angle for placement.
Picking it up reveals the spot on the board.
On four pages the pieces have different shapes and the game shows both open spots.
The second option disappears once either person places a piece.
A miss leaves the piece in hand and gives the builder a clue.
More choices on every page would turn identical pieces into guesses.
The server checks the page, slot, brick, position and orientation.
The second light completes a new house even if the builders place their strands at different times.
The house stays private unless someone chooses to display it in the village.
Roads and lot placement are outside this version.
