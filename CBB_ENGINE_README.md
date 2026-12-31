# EdgeHope 1.2.0 beta.4 — full CBB slate and coverage audit

- Main board joins the current independent slate and the market feed, retaining unmatched schedule rows, complete market comparisons and limited market rows. Both team names and tip must match uniquely in both directions. Ambiguous rows remain separate and never combine a market price with an unverified projection.
- Today (Eastern) is the default date filter; Tomorrow and All upcoming plus team/alias search are available. Coverage counts describe the entire upcoming union, not the filtered screen or every game on BetMGM. Stale independent snapshots cannot create current model-only rows. Already-started games are excluded from the pregame slate.
- Added explicit aliases for VCU, Little Rock, Morehead State, UT Martin, SIU Edwardsville and St. Bonaventure. All nine screenshot games resolved from the published December 30 snapshot; no exhaustive alias coverage claimed.
- A backward-compatible opt-in `coverage=1&hours=72` market request returns supplemental coverageRows and provider-window counts, while the old request still returns the prior comparison-only response. Retain events missing BetMGM, valid spreads/prices, or peer consensus; show only real available quotes read-only and no fabricated point or price. Market-only missing rows without precise provider evidence show “reason unknown.” Older endpoints without the supplemental data still work with the independent union. No additional odds API requests per refresh.
- Supabase function source: `supabase/functions/edgehope-cbb/index.ts`. Deployment retains its existing JWT setting. No schema or secret changes. Model math, daily workflow and personal ledger unchanged.
- 47 automated tests passed, including coverage union, filters, alias guards, real app DOM stub and mocked edge endpoint. Full browser validation remains pending.

---

# EdgeHope 1.2.0 beta.3 — automatic prospective tracking

## Activate
Merge the Beta 3 PR, then run **EdgeHope CBB daily ratings** from main once. Refresh the CBB model and look for Automatic forecast tracker. Beta 2 snapshots remain compatible, but the automatic tracker waits for the first successful Beta 3 job. No new secret, Supabase change or subscription.

## What is measured
- The scheduled 10:15 UTC run reuses the existing season game results and box-score requests. No additional provider requests are needed for research tracking.
- Each game ID gets one immutable forecast, at least 30 minutes and at most 36 hours before its scheduled tip. The 30-minute buffer protects against workflow delays. The capture timestamp is assigned after computation. No retroactive captures or import of previously saved manual receipts. Some games will be missed if the workflow fails or the provider posts schedules too late.
- Grade on a subsequent run only when a uniquely identified same-season game has a verified final, matching team names, venue flag and tip within 90 minutes of the frozen tip (and at least 30 minutes after capture). Missing data stays unresolved. Nonfinal contradictory, postponed/rescheduled, duplicate or invalid results are held for review and excluded from accuracy. Corrected results retain the original forecast and former derived evaluation.
- Metrics: absolute margin error, absolute total error, straight-up winner accuracy (ties in predicted margin excluded), grade sample count and separate model-mode breakdown in the summary JSON. These are **not** ATS, win probabilities, or returns.
- Publish derived model receipts and derived grading errors only, not raw final-score pairs, box scores, API keys, sportsbook records, or user bets. Public season archives are on the existing data branch as research-YYYY.json; the prior season's file remains in that branch. The user can open the full JSON via the tracker. No dependence on an open browser.
- The updater loads the existing season archive before computing, refuses an invalid archive or an unexpected missing current-season archive, and publishes ratings and archive in one non-force Git push. A failed run leaves the prior publication intact. The daily workflow serializes runs. Browser-based manual receipts remain separate and unchanged.

## Validation
41 automated model, integration, updater and UI-stub checks passed, including first-forecast preservation, pregame cutoff, duplicate/missing games, correction history, and no extra data requests. Real GitHub Actions activation and real-browser testing still pending; no prospective performance is claimed yet. Model parameters and existing accuracy methodology unchanged.

---

# EdgeHope 1.2.0 beta.2 — CBB matchup linkage and WHY

- Verified explicit aliases for the ETSU/Mercer and Duke/Georgia Tech names in the December 30 sportsbook board and derived snapshot. No global St/State replacement. Require both teams, tip within 90 minutes, and a unique candidate as before. Unconfirmed schools retain the original exact/limited mascot-prefix matcher; wider alias coverage remains future work.
- WHY now places the independent projection, offense-vs-defense calculation, pace, approximate neutral margin, provisional home-court adjustment, ratings, timestamped matchup evidence and limitations ahead of the existing market analysis and quote evidence.
- Score-model training counts are now labeled separately from possession-model counts; the score fit excludes overtime. No algorithm, data schema, model version, existing API key, or receipt format changes. Existing derived snapshot remains compatible.
- 31 automated tests passed; the actual published December 30 snapshot matched both screenshot games using their exact displayed tip times. Extended browser smoke was written but could not launch on this machine (Chromium executable missing); real-browser verification after merge remains necessary.

--- 

# EdgeHope 1.2.0 beta.1 — CBB Independent v1.0

This release adds a real, independent research model, not a new confidence tier. It uses no sportsbook prices to fit its ratings.

## Activate the data
1. Request a free CollegeBasketballData API key at https://api.collegebasketballdata.com/getting-started (platform-specific CBBD key; quota shared with CFBD).
2. In the GitHub repository Settings → Secrets and variables → Actions → New repository secret, name the secret **CBBD_API_KEY**. Paste the key there only, never into app settings, source code, chat or a public file.
3. After this PR is validated and merged to main, open Actions → EdgeHope CBB daily ratings → Run workflow, using main.
4. The job runs tests, obtains current-season games and (where available) team box scores, and publishes only derived model forecasts to public branch `edgehope-cbb-data`. The web app fetches that derived snapshot. No Supabase function or schema changes.
5. A successful initial job is required. Open EdgeHope CBB → Refresh model. Check generation date, training sample, match coverage and historical replay. The schedule runs daily at 10:15 UTC during October–April; browser refresh never sends CBBD requests. If the workflow fails or snapshot exceeds 36 hours, projections are blocked, not invented.

The free tier documents 1,000 shared requests/month. Daily windows are bounded, split at the provider limit and capped at 32 requests per job. Actual consumption depends on season and data availability; check shared quotas. No paid subscription was purchased. No raw data or API key is committed. Source: CollegeBasketballData.com. Terms permit derived model outputs, not bulk raw responses.

## Model
- Score-only baseline, and opponent-adjusted possession model when both teams have at least five qualifying possession games.
- Fit only current-season final games with two conference-identified teams and known venue status, concluded before the as-of Eastern calendar date. Exclude overnight same-day outcomes to avoid leakage. Score fallback excludes overtime; possession model uses realized points per possession with regulation-normalized tempo.
- Weighted regularized additive offense/defense fit (65-day exponential aging, ridge 5 pseudo observations); schedule strength is the mean fitted opponent net rating. Shrink pace toward league pace. Home court adds a provisional 3 points to projected home-minus-away margin, zero on neutral court. Parameters are initial engineering choices, **not calibrated**.
- Forecast home/away scores, home spread (negative home margin), and total. No totals sportsbook feed, so no model-versus-market totals claim. Compare only the correctly identified listed BetMGM side with a fresh quote. No probability or STRONG/PLAYABLE tier.
- Match on both team names and scheduled tip, with ambiguity rejection. Unmatched names, incomplete venue data, unknown starting times or sparse history show no prediction. Review team coverage after the first real snapshot.
- Historical replay walks forward one Eastern day at a time; reports margin/total MAE and winner accuracy, not ATS. It uses corrected historical outcomes; not a guarantee of what was known prospectively. No model hyperparameter selection on these reported scores.
- Independent slate works without sportsbook quotes. Save a local, immutable pregame research receipt and enter or correct verified final scores manually. Audit history remains in export. These are separate from cloud wagers; no real bet is placed or simulated. Automatic CBB results and live player/injury adjustments are future work.

## Validate
`node --test tests/cbb-model.test.cjs tests/cbb-ui.test.cjs tests/integrity.test.cjs tests/ui-wiring.test.cjs` (29 passing checks in this build; fixture/model math and app UI wiring).
Full browser and authenticated provider testing are pending. No live predictions are claimed until the real data path succeeds. Existing Beta 4 ledger/auth unchanged.

For a local test with a legitimate key and Node 20+, set CBBD_API_KEY in the local process environment (not saved in a file or command history), then run `node scripts/update-cbb-ratings.cjs ratings.json`. Load the output privately with Import derived snapshot. Never distribute raw data.
