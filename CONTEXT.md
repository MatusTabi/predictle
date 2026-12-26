# Predictle

Friendly sports prediction competition within tournaments.

## Language

**Participant**: A signed-in user who has joined a tournament. Every participant
can manage that tournament's joining settings and invitations.

**Joining mode**: The tournament's rule for admitting new participants: open
joining or joining through an invitation.

**Open tournament**: A discoverable tournament that any signed-in user can join.

**Invite-only tournament**: A tournament hidden from nonparticipants unless they
hold a valid invitation; its existing participants retain access.

**Invitation**: A reusable, shareable invitation to join one tournament, valid for
one hour unless replaced or invalidated by a joining-mode change.
_Avoid_: Membership, access to predictions

**Reset invitation**: Replace the current invitation with a new one, immediately
invalidating the old link and starting a new one-hour validity period.

**Creator**: The user who creates a tournament and becomes its first participant,
without receiving exclusive management privileges.
