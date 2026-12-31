const VERSION = "EdgeHope CBB Market Lab v0.1";
const ODDS_URL = "https://api.the-odds-api.com/v4/sports/basketball_ncaab/odds";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data, null, 2), { status, headers: corsHeaders });
}

function median(values: number[]) {
  const rows = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!rows.length) return null;
  const mid = Math.floor(rows.length / 2);
  return rows.length % 2 ? rows[mid] : (rows[mid - 1] + rows[mid]) / 2;
}

function spreadMarket(bookmaker: any) {
  return (bookmaker?.markets || []).find((m: any) => m?.key === "spreads") || null;
}

function outcomeFor(bookmaker: any, team: string) {
  const market = spreadMarket(bookmaker);
  return (market?.outcomes || []).find((o: any) => String(o?.name || "") === team) || null;
}

function validQuote(o: any) {
  return o && typeof o.point === "number" && Number.isFinite(o.point) &&
    typeof o.price === "number" && Number.isFinite(o.price) && Math.abs(o.price) >= 100;
}
function normalizeBookmakerTitle(v: unknown) {
  return String(v ?? "").trim() || "Unknown book";
}

function americanImpliedPct(price: number | null) {
  if (!Number.isFinite(Number(price)) || Number(price) === 0) return null;
  const p = Number(price);
  const probability = p < 0 ? (-p) / ((-p) + 100) : 100 / (p + 100);
  return Number((probability * 100).toFixed(2));
}

function sameLinePriceContext(betmgmLine: number, betmgmPrice: number, rows: { line: number; price: number }[]) {
  const peers = (rows || []).filter((row) =>
    Number.isFinite(Number(row?.line)) &&
    Number.isFinite(Number(row?.price)) &&
    Math.abs(Number(row.line) - Number(betmgmLine)) < 0.01
  );
  const peerImplied = peers
    .map((row) => americanImpliedPct(Number(row.price)))
    .filter((v): v is number => Number.isFinite(Number(v)))
    .sort((a, b) => a - b);
  const mgmImplied = americanImpliedPct(betmgmPrice);
  if (!peerImplied.length || mgmImplied === null) {
    return {
      comparable: false,
      sameLineBookCount: peers.length,
      betmgmImpliedPct: mgmImplied,
      medianSameLineImpliedPct: null,
      pricePremiumPct: null,
      signal: "NO_SAME_LINE_SAMPLE",
    };
  }
  const mid = Math.floor(peerImplied.length / 2);
  const peerMedian = peerImplied.length % 2
    ? peerImplied[mid]
    : (peerImplied[mid - 1] + peerImplied[mid]) / 2;
  const premium = Number((mgmImplied - peerMedian).toFixed(2));
  return {
    comparable: true,
    sameLineBookCount: peers.length,
    betmgmImpliedPct: mgmImplied,
    medianSameLineImpliedPct: Number(peerMedian.toFixed(2)),
    pricePremiumPct: premium,
    signal: premium >= 1 ? "BETMGM_MORE_EXPENSIVE" : premium <= -1 ? "BETMGM_CHEAPER" : "SIMILAR_PRICE",
  };
}

export default {
  fetch: async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

    try {
      const oddsApiKey = Deno.env.get("ODDS_API_KEY");
      if (!oddsApiKey) throw new Error("ODDS_API_KEY is not configured for EdgeHope CBB.");

      const requestUrl = new URL(req.url);
      const coverageMode = requestUrl.searchParams.get("coverage") === "1";
      const requestedHours = Number(requestUrl.searchParams.get("hours") || "36");
      const hours = Number.isFinite(requestedHours) ? Math.min(72, Math.max(6, requestedHours)) : 36;
      const cutoff = Date.now() + hours * 60 * 60 * 1000;

      const oddsRequest = `${ODDS_URL}?apiKey=${encodeURIComponent(oddsApiKey)}` +
        `&regions=us&markets=spreads&oddsFormat=american&dateFormat=iso`;

      const response = await fetch(oddsRequest, { headers: { Accept: "application/json" } });
      const body = await response.json().catch(() => []);
      if (!response.ok) {
        const message = body?.message || body?.error || `Odds API request failed (${response.status}).`;
        return json({ error: message }, response.status);
      }

      const events = Array.isArray(body) ? body : [];
      const games: any[] = [], coverageRows: any[] = [];
      let outsideWindow = 0, invalidEvent = 0;
      function excluded(event: any, away: string, home: string, reason: string, book: any) {
        if (!coverageMode) return;
        const quotes = [away, home].map(team => ({team, o: outcomeFor(book, team)})).filter(x => validQuote(x.o)).map(x => ({team:x.team,line:x.o.point,price:x.o.price}));
        coverageRows.push({id:String(event?.id || `${away}-${home}-${event?.commence_time}`),kickoff:event?.commence_time,away,home,coverageReason:reason,betmgmQuotes:quotes,betmgmLastUpdate:book?.last_update || null});
      }

      for (const event of events) {
        const kickoffMs = new Date(event?.commence_time).getTime();
        if (!Number.isFinite(kickoffMs)) { invalidEvent++; continue; }
        if (kickoffMs <= Date.now() - 10 * 60 * 1000 || kickoffMs > cutoff) { outsideWindow++; continue; }

        const away = String(event?.away_team || "").trim();
        const home = String(event?.home_team || "").trim();
        if (!away || !home) { invalidEvent++; continue; }

        const books = Array.isArray(event?.bookmakers) ? event.bookmakers : [];
        const betmgm = books.find((b: any) => String(b?.key || "").toLowerCase() === "betmgm");
        if (!betmgm) { excluded(event,away,home,"NO_BETMGM",null); continue; }

        const mgmAway = outcomeFor(betmgm, away);
        const mgmHome = outcomeFor(betmgm, home);
        if (!mgmAway || !mgmHome || !Number.isFinite(Number(mgmAway.point)) || !Number.isFinite(Number(mgmHome.point)) ||
          (coverageMode && (!validQuote(mgmAway) || !validQuote(mgmHome)))) { excluded(event,away,home,"INCOMPLETE_SPREAD",betmgm); continue; }

        const marketBooks = books.filter((b: any) => String(b?.key || "").toLowerCase() !== "betmgm");
        const awayRows = marketBooks.map((b: any) => {
          const o = outcomeFor(b, away);
          return o && Number.isFinite(Number(o.point)) && (!coverageMode || validQuote(o)) ? { book: normalizeBookmakerTitle(b.title), line: Number(o.point), price: Number(o.price) } : null;
        }).filter(Boolean) as { book: string; line: number; price: number }[];
        const homeRows = marketBooks.map((b: any) => {
          const o = outcomeFor(b, home);
          return o && Number.isFinite(Number(o.point)) && (!coverageMode || validQuote(o)) ? { book: normalizeBookmakerTitle(b.title), line: Number(o.point), price: Number(o.price) } : null;
        }).filter(Boolean) as { book: string; line: number; price: number }[];

        const awayConsensus = median(awayRows.map(x => x.line));
        const homeConsensus = median(homeRows.map(x => x.line));
        if (awayConsensus === null && homeConsensus === null) { excluded(event,away,home,"NO_CONSENSUS",betmgm); continue; }

        const awayValue = awayConsensus === null ? -999 : Number(mgmAway.point) - awayConsensus;
        const homeValue = homeConsensus === null ? -999 : Number(mgmHome.point) - homeConsensus;
        const recommendAway = awayValue >= homeValue;
        const recommendedTeam = recommendAway ? away : home;
        const betmgmLine = Number(recommendAway ? mgmAway.point : mgmHome.point);
        const betmgmPrice = Number(recommendAway ? mgmAway.price : mgmHome.price);
        const consensusLine = recommendAway ? awayConsensus : homeConsensus;
        const marketValue = Number((recommendAway ? awayValue : homeValue).toFixed(2));
        const consensusRows = recommendAway ? awayRows : homeRows;
        const priceContext = sameLinePriceContext(
          betmgmLine,
          Number.isFinite(betmgmPrice) ? betmgmPrice : -110,
          consensusRows,
        );

        games.push({
          id: String(event?.id || `${away}-${home}-${event?.commence_time}`),
          kickoff: event?.commence_time,
          away,
          home,
          recommendedTeam,
          betmgmLine,
          betmgmPrice: Number.isFinite(betmgmPrice) ? betmgmPrice : -110,
          consensusLine,
          consensusBookCount: consensusRows.length,
          marketValue,
          lineAdvantage: marketValue,
          priceContext,
          signal: marketValue >= 1 ? "BETMGM_VALUE" : marketValue >= 0.5 ? "WATCH" : "NEUTRAL",
          note: marketValue >= 1
            ? `BetMGM is ${marketValue.toFixed(1)} point(s) better than the median of ${consensusRows.length} other books for ${recommendedTeam}.`
            : marketValue >= 0.5
            ? `BetMGM is a half-point or more better than the broader market for ${recommendedTeam}.`
            : `BetMGM is close to the broader market for ${recommendedTeam}; no market-only edge is claimed.`,
          marketSample: consensusRows.slice(0, 12),
          betmgmLastUpdate: betmgm?.last_update || null,
        });
      }

      games.sort((a, b) => {
        if (b.marketValue !== a.marketValue) return b.marketValue - a.marketValue;
        return new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime();
      });

      return json({
        modelVersion: VERSION,
        generatedAt: new Date().toISOString(),
        sport: "CBB",
        sportsbook: "BetMGM",
        rules: {
          predictiveModel: false,
          purpose: "Line-shopping and market-consensus research",
          consensus: "Median spread from non-BetMGM U.S. books",
          valueThreshold: 1.0,
          watchThreshold: 0.5,
          horizonHours: hours,
        },
        oddsApiUsage: {
          remaining: response.headers.get("x-requests-remaining"),
          used: response.headers.get("x-requests-used"),
          lastRequestCost: response.headers.get("x-requests-last"),
        },
        games,
        ...(coverageMode ? {coverageRows,coverage:{version:1,received:events.length,compared:games.length,limited:coverageRows.length,outsideWindow,invalidEvent,horizonHours:hours}} : {}),
      });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : String(error), modelVersion: VERSION }, 500);
    }
  },
};
