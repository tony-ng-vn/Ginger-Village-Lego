# ADR 0008. Picture books

A page gives each person a part and shows a picture of the next two pieces in place.
The saved brick records where that person chose to put it.
We use the page and the builder to track progress, even when the part, color, orientation or position differs from the drawing.

## Which rooms use the book

The create request can specify a known `picturePlan`.
The server remembers the book before the first placement and gives the two builders separate keys.
A returning builder can open an empty room without a plan in the link.
Rooms created without this field keep their existing guided or solo rules.
Old alternative houses still map the original pieces through their stamped plan when they open.
A public picture house carries the plan name and its actual bricks.
The builders' private choices about finishing stay in the room.

## Which changes count

Both people can place a piece first.
A part fits if it stays inside the table, clears existing bricks and connects to the base or at least one stud.
A piece can also clip under a bridge.
The wreath, window sill and string of lights can attach to a vertical face.
An overhang can be any length as long as a stud or clip connects it.

When the builders check the house, compare the occupied starting cells to the illustrated parts for the pages they have played.
Swapping identical pieces or turning a symmetric brick around counts as a match.
The room never runs this check to decide if a brick may be placed.

## Going back and finishing

Resetting to a page removes that page and everything later for both builders.
We record each removal for returning devices and advance the edition, so a tap still in flight cannot replace a removed brick.
The room rejects a reset or a finish decision if the house changed after the builder opened the prompt.

After both people have laid at least one part, either can ask to finish.
Only the other builder can accept.
A new placement clears an outstanding request and both people can keep building.
The final page stays open for a check or a reset until the pair chooses to light the house.
