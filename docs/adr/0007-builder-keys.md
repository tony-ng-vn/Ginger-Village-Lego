# A separate key for each builder

This replaces the seat selection part of [the original invitation rule](0002-zero-login-pair-links.md) for new browser houses.

An invitation opens the empty second seat.
The first guest to join owns that seat.
Once both players have joined, the invitation alone can only show who joined.
A player who shared an invitation with the wrong person before the second seat filled should create a fresh house.

## How a device returns

The game requests personal seats when creating a house.
The server issues a random 192-bit key in a one-year HttpOnly cookie scoped to that house's API path.
HTTPS cookies use Secure and the browser sends them with SameSite=Lax.
A guest receives a key before claiming a seat, so a lost claim reply can be recovered with a room read.
Only a digest joins the room save, including the seat change in the same conditional write as the claim.
A protected room has its own ID prefix, so missing credentials cannot silently enable the old access rules.
The hosted room also keeps device digests in private object metadata to check conditional reads without downloading the full save.
The socket server binds the seat on upgrade and checks it again before accepting a new hello.

The cover keeps one local bookmark after both players have joined a protected room.
It contains the filled invitation path and plan, never a builder key or a nickname.
Signing out removes the bookmark for that room and revokes this device at the server.
The server keeps the bricks, the replay and both names.

## Moving to another browser

Use **My builder key** to make a one-use link before clearing cookies or changing devices.
The token is in the URL fragment.
The game removes it from the address bar and waits for **Use my key** to avoid transferring a seat on a link preview.
Creating another link invalidates the previous unused one.
Only the first successful redemption works, even if two devices try at once.
Each seat keeps the four most recent devices.
A lost device with a valid key still has access until it signs out or its key leaves this list.

## Tradeoffs

An email or passkey account could help recover from losing every device and link.
The current game avoids a registration step and does not collect an email address.
It cannot recover a seat from a nickname alone.
Older clients and older houses used shared access with no verifiable owner.
They keep their existing invitation rules so the first person to revisit a house cannot lock the other out.
Use **Change builder** to clear a mistaken choice on an older invitation.
