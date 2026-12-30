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
