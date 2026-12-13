# 0039. Club insights

- Status: Proposed
- Date: 2026-12-11
- Extends: 0020 (members list), 0004 (points ledger)

## Context

Officers asked "how is my club doing?" and got a members table and a points ledger to work it out from.

## Decision

`GET /clubs/:clubId/insights`, read-only, for the club's officers and full admins (403 `club_management_required` for a lead who can see the club, 404 outside it), in the `insights` module. It answers: points and active members for each of the last 8 Sunday-to-Saturday weeks (Riyadh), per live committee points, active members and size, the number of active members, how many joined in the last 30 days, and how many — with up to 20 named, longest quiet first — have had no points for 30 days (people who joined inside the window are not counted as quiet).

Every figure is read through the actor's own scopes (`membersScope`, `committeesScope`, `committeeMembershipsScope`, `pointTransactionsScope`) with the club filter on top, so it can only be what the officer already sees elsewhere. Only active, positive point records count; amounts and names are all it shows, never contact data.

## Consequences

- Nothing is stored; the numbers are as fresh as the ledger. For a very large club the aggregation is done in memory over eight weeks of records; revisit with SQL aggregation if a club passes tens of thousands of records in that window.
- A PDF or emailed report is not built.
