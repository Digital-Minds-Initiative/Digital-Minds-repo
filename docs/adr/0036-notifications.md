# 0036. In-app notifications

- Status: Proposed
- Date: 2026-12-11
- Extends: 0004 (points ledger), 0033 (custom stickers)

## Context

A member only found out about points or a sticker by opening the card. Email for every point would be noise, and push needs a service worker, keys and consent.

## Decision

A `Notification` row per person (`userId`, `kind`, `params`, `createdAt`, `readAt`), owned by the `notifications` module. `kind` is one of `POINTS_ADDED`, `POINTS_DEDUCTED`, `POINTS_CANCELLED`, `STICKER_AWARDED`, `QUEST_COMPLETED`; `params` is text and numbers only (the club's name, an amount, a reason, a sticker). The words live in the client's messages, so they can be translated.

- Other modules write through `notifyMemberships`, **after** their own write has succeeded. It is best effort: a failure is logged (count, never a name) and never reaches the caller. A removed membership or a deleted account is not notified.
- Who is told: the member a point record was written for (single add and bulk — once, by the request that wrote it, a replay writes nothing new), the member whose record was cancelled (only by the request that did the cancelling, not by its idempotent repeats), the member given a sticker. Edits to a record are not announced.
- `GET /me/notifications` and `POST /me/notifications/read` read and mark only the caller's own (`ownNotificationsScope`), whatever roles they hold; ids that are not theirs change nothing. Opening the bell marks everything read.
- The person delete (ADR 0026) removes a person's notifications.
- Not built: email digests, preferences and web push. They need consent and a delivery channel; this keeps the data they would use.
