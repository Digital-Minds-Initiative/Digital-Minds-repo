# 0038. Quests

- Status: Proposed
- Date: 2026-12-11
- Extends: 0004 (points ledger), 0033 (custom stickers), 0037 (notifications)

## Context

Officers wanted to point the club at something — fifty points this month, five activities before the end of the term — and reward whoever gets there.

## Decision

`Quest` (club, title ≤ 80, `metric`, `target` 1–100000, `startsOn`/`endsOn` as Riyadh dates, optional reward sticker, `archivedAt`) and `QuestCompletion` (quest, membership, `completedAt`, unique per pair), owned by the `quests` module.

- **Who**: the club's officers and full admins set and archive them (403 `club_management_required` for a lead who can see the club, 404 outside). Every active member of the club takes part. At most 30 live quests per club (409 `quest_limit_reached`); an archived club takes none (409 `club_archived`). A reward must be a built-in awardable sticker or a live custom sticker of the club (422 `reward_sticker_unavailable`).
- **Measure**: derived from the ledger, never stored. `POINTS_EARNED` is the sum of active, positive amounts whose **work date** is inside the window; `ACTIVITY_COUNT` is how many such records. Negative and cancelled records count for nothing.
- **Reaching it**: evaluated after points are written (single and bulk, positive amounts only) and when a member opens their quests (a quest set after their points is recorded then). Reaching it is recorded once (`createManyAndReturn … skipDuplicates`), then the reward sticker is given in the name of the quest's author and the member is notified. It is **final**: cancelling points later does not undo it, like a sticker. Only quests still running (`startsOn ≤ today ≤ endsOn`) are completed.
- **Reward**: given through the cards module (`awardQuestSticker`), with `questRewardMemberScope`, an id-based scope like the card-link ones, because no actor stands behind the call; the officer chose the reward when making the quest. A custom sticker that has since closed, sold out or been archived is skipped; a member who already holds it keeps it. Its cap is respected under the usual row lock. No point rewards: points stay the record of work done.
- **Evaluation never fails the caller**: it runs after the points write, logs errors without personal data and swallows them.
- Club delete removes a club's quests (a club with no memberships has no completions); the person delete clears what their memberships reached.

## Consequences

- `points` calls `quests`, which calls `cards`, which reads `points`: a cycle among module index files, harmless because every use is inside a function. If it ever matters, the points write can publish an event instead.
