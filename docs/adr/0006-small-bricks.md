# Build with small pieces on a shared page

The first book let two builders cover the whole floor on page one.
That meant they never saw a row of floor bricks take shape.
New houses use 115 pages with one piece for each builder on every page.
This replaces the piece count in [ADR 0005](0005-shared-book.md) and the original specification.
The server still requires both slots before it accepts the next page.

| Pages | What the pair builds | Pieces |
| --- | --- | ---: |
| 1 to 19 | Parquet floor and room | 38 |
| 20 to 45 | Walls and windows | 52 |
| 46 to 107 | Rafters, roof and chimney | 124 |
| 108 to 115 | Garden and lights | 16 |

The floor uses two-stud bricks laid in alternating directions.
Each rafter rests on a wall before either builder adds the next layer.
Page 91 joins two half windows above the front door.
The two notes form a chord if the builders seat them close together.
There is no timing requirement.

This takes longer than placing panels, especially on the roof.
We kept the furniture and yard figures as single pieces so the pair can also put a recognizable object in place in one move.
The book offers two possible spots when the pieces can be told apart.
Showing both spots for identical parts would force a guess.

## How saves work

The game derives the page from the saved target IDs.
An original guided piece selects the old book and keeps the old stage totals.
An empty plot starts the new book.
The original display houses also use the old pieces.
A conversion would have to assign two builders credit for a floor they never assembled in small pieces.

## When to play the click

A dragged piece follows the camera ray through the finger position.
The game moves it toward the camera if it would pass under the board.
The player can also tap to pick up and tap to place.

The game waits for the server to accept the placement before seating the brick.
This means a slow connection can delay the click, but a rejected move never sounds successful.
The first frame of stud contact starts a [recording of real bricks](../brick-sounds.md).
The brick pauses against the studs and settles on the loudest click in that take.
The delay ranges from 28 to 67 milliseconds at normal speed.
Larger bricks play a little lower and slower, so the last part of the press takes a little longer too.
The same movement works in silence if the recording is unavailable.
Both the live event and the command reply can announce a placement.
The client uses the placement sequence number to play it once.
An intentional replay can play it again.
