# EdgeHope 1.1.0 beta.4 — market integrity and CBB validation

## Monday briefing changes (December 14, 21, 28)
- HTTP 410 and explicitly wrapped Odds API 410 are remembered per endpoint in the browser. No repeat requests to a retired URL; a different URL is independent. Temporary errors remain recoverable.
- Bypass service-worker caching for all API traffic. CFB's five-minute browser cache is scoped to its configured endpoint, and a stale fallback is read-only. Board quotes require a verified provider observation no older than 15 minutes and are blocked within five minutes before kickoff. Demo cards are not recordable from the board.
- CBB, NFL and NBA market cards only record the sportsbook side actually returned by the feed. A manually edited quote is not included in prospective model/market validation.
- Each ledger row retains its first recorded snapshot in the existing JSON payload. Older rows are labeled migrated legacy baselines; their original pre-migration values cannot be reconstructed. Manual ticket corrections preserve the snapshot. This is application-level preservation, not a tamper-proof database audit system.
- Fresh matching market quote appears alongside original receipt, with independent timestamps. A missing/opposite-side/stale current quote is marked not verified rather than inferred. A later quote is not automatically a closing line or CLV.
- Non-CFB manual totals (Over/Under) and spread score correction with retained prior grades. CFB automated result corrections retain prior grade; existing automatic checker remains CFB-only. Use verified final scores.
- Eastern slate dates and kickoff buckets including DST and midnight. Local datetime form inputs retain device timezone.
- CBB prospective **market-only** validation tracker excludes historical/migrated, altered, late or stale receipts. Outcome counts are not independent-model accuracy.
- Deleted-player filtering helper plus regression fixture, not a live roster integration: no player feed or player-based prediction exists in the current backend.

## Deployment scope
Static frontend only: no Supabase schema or function deployments, no auth settings changes, no vendor subscription or odds-credit purchase. Current CBB edge function explicitly returns market-only data. Team ratings, genuine spread/totals forecasting, automated CBB grades, broader historical backtesting, player-feed integration, and measured feed-gap analysis remain follow-up work. No synthetic predictions or retroactively reconstructed receipts.

## Verification
Run `node --test tests/integrity.test.cjs tests/ui-wiring.test.cjs` and `node --check app.js && node --check sw.js`.
Browser smoke test available with Playwright and installed Chromium (`node tests/browser-smoke.cjs`); the workspace did not contain a working Chromium executable. Test with a real signed-in account and live provider before merging/publishing. Browser smoke uses mocked endpoints, not live credits.
