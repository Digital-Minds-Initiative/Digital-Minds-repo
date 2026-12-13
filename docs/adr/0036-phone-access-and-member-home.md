# 0036. Cards on the phone, and the member home

- Status: Proposed
- Date: 2026-12-11
- Extends: 0031 (wallet pass), 0032 (card link and stickers)

## Context

The card page already has «أضف إلى Apple Wallet» and «Google Wallet» buttons (ADR 0031), and the pass itself is built and signed end to end. What was missing was a way to use it on a phone without owning the signing material, and something worth opening the app for besides the card.

## Decision

### Apple first

- `pnpm wallet:apple csr` makes the private key and the certificate request (`.wallet/`, git-ignored). The person uploads the request in the Apple Developer portal (Pass Type IDs), downloads `pass.cer`, and `pnpm wallet:apple env <pass.cer>` converts it, downloads Apple's WWDR certificate and writes the five `WALLET_*` values into `.env.local`. It never prints a secret and refuses to overwrite an existing key.
- Without a paid Apple Developer account the button stays the way ADR 0031 left it (503, `wallet_not_configured`); nothing here weakens that.
- Live pass updates (`webServiceURL`, APNs) are **not** built: they need a public HTTPS origin, registration tables and a push certificate. A pass shows the points at the moment it was added; the card page stays the live view.

### Installable app and offline card

- `src/app/manifest.ts` makes the dashboard installable (iPhone: Share → Add to Home Screen). `appleWebApp` and `viewport` metadata give it the standalone look and safe areas.
- `public/sw.js` handles navigations only: when the network fails it answers with `public/offline.html`. It never caches pages or API answers, so nothing private lives in a cache. It is registered in production builds only.
- The offline page shows the card from a snapshot the app writes to `localStorage` (`dm-offline-card`): name, club, role, points, member code and the QR as SVG — what is already printed on the card. Signing out clears it. A snapshot is as old as the last visit and says so.

### The member home

`GET /me/home` answers, for each club the caller belongs to: points, level (100 points each), streak of weeks with points (Sunday to Saturday, Riyadh), the next goal (first points, next stamp, the thousand) and the last five transactions. Only the caller's own memberships and their own transactions are read (`ownMembershipsScope`, `ownPointTransactionsScope`); a lead's committee points are not theirs. The derivations are pure functions in `src/shared/lib/member-progress.ts`.

## Consequences

- A person with a paid Apple account can finish the pass in minutes; everyone else gets an installable app and a card that opens without a network.
- The offline snapshot is data on the person's own device that the app wrote there; logging out removes it, but a shared device that was not logged out still has it.
