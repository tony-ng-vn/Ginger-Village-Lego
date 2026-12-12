# Zero-login Pair Links instead of user accounts

[ADR 0007](0007-builder-keys.md) replaces seat selection for new browser houses.

**Builders** create and return to a **Plot** through a private **Pair Link** with a chosen nickname rather than signing up for an account. Visitors land directly in the snowy **Village** and can start a **House** or join a partner in seconds from any desktop or mobile browser.

## Considered Options

- **Email or OAuth accounts**: gives returning users a persistent dashboard of **Plots** across devices, but adds signup friction that discourages casual friends and family from joining a holiday invite.

## Consequences

- Possession of the **Pair Link** acts as the access key for editing the **Plot** and viewing its private **Surprises**, so the experience must make saving or copying the link effortless and clear.
- Identity per **Plot** is scoped to the two **Builder** slots rather than a global user profile.
