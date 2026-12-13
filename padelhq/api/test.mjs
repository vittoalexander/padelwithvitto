/* Checks for the score adapters and the API. Run with:  node --test padelhq/api/test.mjs
   No internet needed: the provider answers below are small hand-made copies of the real formats. */
import test from "node:test";
import assert from "node:assert/strict";
import { getLive, getSchedule, getStreams, validate, validateSchedule, validateStreams, scoringRef, sourceUrl, pbpiPageData, pbpiSlugFromList, demo, todayJakarta } from "../providers.js";
import worker from "./worker.js";

// ---------- hand-made provider answers ----------
const player = (first, last) => ({ name: first + " " + last, firstName: first, lastName: last, handle: "private-handle", country: "indonesia" });
const side = (a, b, id) => ({ players: [a, b], teamType: "doubleMen", bye: false, alternativeText: null, teamId: id });
const PBPI_LIVE = {
  now: [
    { matchId: 1, court: "Centre", round: "semifinals", draw: "mainDraw", level: "open", category: "doubleMen",
      home: side(player("Andi", "Saputra"), player("BUDI", "HARTONO"), 10), away: side(player("Citra", "R."), player("Dewi", "Lestari"), 11),
      sets: [], live: { sets: [{ home: 7, away: 6, homeTieBreak: 7, awayTieBreak: 4 }, { home: 2, away: 3 }], home: "40", away: "30", server: "away" },
      startTime: "2026-11-19T02:00:00.000Z", winner: null, featured: true, featuredNote: "Live on YouTube" },
    // A match that is on court but only gets its set scores typed in, with no point-by-point data.
    { matchId: 4, court: "Court 4", round: "groupStage", level: "open", category: "doubleWomen",
      home: side(player("Ika", "Wulan"), player("Jeni", "Ayu"), 14), away: side(player("Kiki", "Sari"), player("Lia", "Dewi"), 15),
      sets: [{ home: 3, away: 1 }], live: { sets: [], home: null, away: null, server: null }, winner: null }
  ],
  recent: [{ matchId: 2, court: "Court 2", round: "roundOf16", level: "youthU16", category: "doubleWomen",
    home: side(player("Eka", "Putri"), player("Fina", "Sari"), 12), away: side(player("Gita", "Ayu"), player("Hana", "Dewi"), 13),
    sets: [{ home: 6, away: 2 }, { home: 6, away: 4 }], live: null, winner: "home" }],
  next: [{ matchId: 3, court: "Centre", round: "final", level: "open", category: "doubleMen",
    home: { players: [], bye: false, alternativeText: "Winner SF1" }, away: { players: [], bye: false, alternativeText: null },
    sets: [], live: null, startTime: null, notBefore: "2026-11-19T07:00:00.000Z", winner: null }]
};
const oop = (matchId, order, court, courtId, venue, status, extra) => Object.assign({
  id: 100 + matchId, matchId, matchOrder: order, court, courtId, courtVenue: venue, venue, matchStatus: status, live: null, featured: false, featuredNote: null,
  level: "open", type: "doubleMen", isStarting: order === 1, startTime: order === 1 ? "2026-11-19T01:00:00.000Z" : null, notBefore: null, round: "roundOf32",
  home: side(player("Home", "One" + matchId), player("Home", "Two" + matchId), matchId * 2), away: side(player("Away", "One" + matchId), player("Away", "Two" + matchId), matchId * 2 + 1),
  scoreSets: []
}, extra);
const set = (h, a, ht, at) => ({ teamHomeScore: h, teamOpponentScore: a, tieBreakTeamHomeScore: ht == null ? null : ht, tieBreakTeamOpponentScore: at == null ? null : at });
const PBPI_DAYS = { message: "Order of Play detail", data: { dateOption: [
  { label: "20/11/2026", value: "2026-11-20T00:00:00.000Z" }, { label: "19/11/2026", value: "2026-11-19T00:00:00.000Z" }] } };
const PBPI_OOP = { message: "ok", data: { orderOfPlay: [
  oop(13, 3, "Court 10", 3, "Monster Padel", "scheduled", {}),
  oop(12, 2, "Court 2", 2, "Monster Padel", "ongoing", { live: { sets: [{ home: 4, away: 4 }], home: "15", away: "0", server: "home" } }),
  oop(11, 1, "Court 2", 2, "Monster Padel", "completed", { scoreSets: [set(6, 7, 5, 7), set(6, 2), set(8, 10)] }),   // third "set" is a match tie-break
  oop(14, 1, "Court 10", 3, "Monster Padel", "completed", { scoreSets: [] }),                                           // walkover: no score, no winner
  oop(15, 2, "Court 10", 3, "Monster Padel", "scheduled", { notBefore: "2026-11-19T06:00:00.000Z", type: "doubleWomen" })
] } };

const aPlayer = (n) => ({ id: n, displayName: n, instagram: "@secret", jerseySize: "L", userId: "u-" + n });
const aMatch = (id, status, extra) => Object.assign({ id, status, stage: "group_a", court: "Court 1", isPlayable: true, pointsHome: 0, pointsAway: 0, gamesHome: 0, gamesAway: 0, setsHome: 0, setsAway: 0, tbPointsHome: 0, tbPointsAway: 0, inTiebreak: false, goldenDeciding: false, servingTeam: null, winnerSide: null, scheduledAt: null, completedAt: null, updatedAt: "2026-11-21 03:00:00" }, extra);
const ALFRED_MATCHES = [
  { match: aMatch("m1", "in_progress", { pointsHome: 3, pointsAway: 3, gamesHome: 4, gamesAway: 2, setsHome: 1, setsAway: 0, servingTeam: "home" }),
    category: { name: "Silver Open" }, homeTeam: { name: "x", isBye: false }, awayTeam: { name: "y", isBye: false },
    homePlayers: [aPlayer("rudi"), aPlayer("Sari")], awayPlayers: [aPlayer("Tono"), aPlayer("Umar")], rules: { deuceMode: "no-ad" },
    matchSets: [{ setIndex: 1, gamesHome: 6, gamesAway: 3, tbPointsHome: null, tbPointsAway: null, winnerSide: "home" }] },
  { match: aMatch("m2", "completed", { winnerSide: "away", completedAt: "2026-11-21 02:10:00.5", gamesHome: 2, gamesAway: 6, setsAway: 1 }),
    category: { name: "Silver Open" }, homeTeam: { name: "A / B", isBye: false }, awayTeam: { name: "C / D", isBye: false }, homePlayers: [], awayPlayers: [], rules: {},
    matchSets: [{ setIndex: 1, gamesHome: 2, gamesAway: 6, winnerSide: "away" }] },
  { match: aMatch("m3", "scheduled", {}), category: { name: "Silver Open" }, homeTeam: { name: "E / F", isBye: false }, awayTeam: { name: "", isBye: true }, homePlayers: [], awayPlayers: [], matchSets: [] },
  { match: aMatch("m4", "in_progress", { pointsHome: 4, pointsAway: 3, gamesHome: 1, gamesAway: 1, servingTeam: "away" }),
    category: { name: "Bronze Open" }, homeTeam: { name: "G / H", isBye: false }, awayTeam: { name: "I / J", isBye: false }, homePlayers: [], awayPlayers: [], rules: { deuceMode: "advantage" }, matchSets: [] },
  { match: aMatch("m5", "in_progress", { inTiebreak: true, tbPointsHome: 5, tbPointsAway: 6, gamesHome: 6, gamesAway: 6 }),
    category: { name: "Bronze Open" }, homeTeam: { name: "K / L", isBye: false }, awayTeam: { name: "M / N", isBye: false }, homePlayers: [], awayPlayers: [], rules: {}, matchSets: [] }
];
function fakeFetch(calls) {
  return async (url) => {
    url = String(url); calls.push(url);
    const ok = (body) => new Response(JSON.stringify(body), { status: 200 });
    if (url.includes("pbpi.or.id/api/tournament-live?tournamentId=46")) return ok(PBPI_LIVE);
    if (url.includes("pbpi.or.id/api/order-of-play-date-options/46")) return ok(PBPI_DAYS);
    if (url.includes("pbpi.or.id/api/order-of-play-date-options/47")) return ok({ data: { dateOption: [] } });
    if (url.includes("pbpi.or.id/api/order-of-play/46/")) return ok(PBPI_OOP);
    if (url.includes("tournamentPublic.getBySlug")) return ok([{ result: { data: { json: { id: "t-1", name: "Test Cup" } } } }]);
    if (url.includes("tournament.getMatchesByTournamentId")) return ok([{ result: { data: { json: ALFRED_MATCHES } } }]);
    if (url === "https://www.pbpi.or.id/en/tournaments") return new Response(PBPI_LIST_PAGE, { status: 200 });
    if (url === "https://www.pbpi.or.id/en/tournaments/test-open-2026") return new Response(PBPI_TOURNAMENT_PAGE, { status: 200 });
    if (url.includes("pbpi.or.id/api/tournament-live?tournamentId=77")) return ok(PBPI_LIVE);
    return new Response("nope", { status: 404 });
  };
}

// PBPI pages carry their data as JSON inside a script string, with the quotes escaped. Build the same.
const asPage = (obj) => '<html><script>self.__next_f.push([1,"x:' + JSON.stringify(obj).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"])</script></html>';
const staff = { id: 1, email: "desk@venue.example", phoneNumber: "0811111", role: "admin" };
const PBPI_TOURNAMENT_PAGE = asPage({ expectLive: false, streams: [
  { id: "a", date: "2026-12-12T12:00:00.000Z", court: { id: 8, name: "VIP 1", venues: { name: "Club", email: "club@venue.example" }, createdBy: staff },
    label: null, url: "https://youtube.com/live/AAAAAAAAAAA?feature=share", videoId: "AAAAAAAAAAA", courtName: "VIP 1" },
  { id: "b", date: "2026-12-12T17:30:00.000Z", court: { name: "Court [2]" }, url: null, videoId: "BBBBBBBBBBB", courtName: "Court [2]", note: "has a \"quote\"" },  // after midnight in Jakarta
  { id: "c", date: "2026-12-12T12:00:00.000Z", court: { name: "Court 3" }, url: "javascript:alert(1)", videoId: null, courtName: "Court 3" }      // not a web link: dropped
], tournamentId: 77 });
const PBPI_LIST_PAGE = asPage({ items: [
  { id: 76, title: "Other Cup", slug: "other-cup-2026", city: "Jakarta" },
  { id: 77, title: "Test \"Open\" 2026", slug: "test-open-2026", city: "Bali" }] });

// ---------- adapters ----------
test("PBPI live: live, finished and next matches come out in the common shape", async () => {
  const d = await getLive("pbpi", "46", fakeFetch([]));
  assert.equal(d.providerName, "PBPI");
  const m = d.live[0];
  assert.equal(m.status, "live");
  assert.equal(m.round, "Semifinals");
  assert.equal(m.category, "Open · Men's doubles");
  assert.deepEqual(m.teams[0].names, ["A. Saputra", "B. Hartono"]);          // ALL CAPS family name repaired
  assert.deepEqual(m.teams[0].full, ["Andi Saputra", "Budi Hartono"]);        // full names kept for the player search
  assert.deepEqual(m.teams[1].names, ["Citra R.", "D. Lestari"]);            // initial-only family name left as written
  assert.deepEqual(m.teams[0].sets, [7, 2]);
  assert.deepEqual(m.teams[0].tb, [7, null]);
  assert.equal(m.teams[0].points, "40");
  assert.equal(m.teams[1].serving, true);
  assert.equal(m.featured, true);
  assert.equal(m.note, "Live on YouTube");
  assert.equal(d.recent[0].category, "Youth U16 · Women's doubles");
  assert.equal(d.recent[0].round, "Round of 16");
  assert.equal(d.recent[0].teams[0].winner, true);
  assert.deepEqual(d.next[0].teams[0].names, ["Winner SF1"]);
  assert.deepEqual(d.next[0].teams[1].names, ["To be decided"]);
  assert.equal(d.next[0].timeLabel, "Not before");
  assert.equal(d.next[0].time, "2026-11-19T07:00:00.000Z");
});

test("PBPI live: a match on court without point-by-point scoring shows set scores and no points", async () => {
  const d = await getLive("pbpi", "46", fakeFetch([]));
  const m = d.live[1];
  assert.equal(m.status, "live");
  assert.deepEqual(m.teams[0].sets, [3]);
  assert.equal(m.teams[0].points, null);
  assert.equal(m.teams[1].points, null);
  assert.equal(m.teams[0].serving, false);
});

test("PBPI order of play: courts, order, statuses, winners and day choice", async () => {
  const calls = [];
  const d = await getSchedule("pbpi", "46", "2026-11-19", fakeFetch(calls));
  assert.deepEqual(d.days.map((x) => x.date), ["2026-11-19", "2026-11-20"]);          // sorted, even if the provider lists them out of order
  assert.equal(d.date, "2026-11-19");
  assert.ok(calls.some((u) => u.includes("order-of-play/46/2026-11-19T00%3A00%3A00.000Z")));
  assert.deepEqual(d.courts.map((c) => c.name), ["Court 2", "Court 10"]);              // Court 2 before Court 10 (number order, not alphabet)
  assert.equal(d.courts[0].venue, "Monster Padel");
  const [c2, c10] = d.courts;
  assert.deepEqual(c2.matches.map((m) => m.order), [1, 2]);
  const done = c2.matches[0], live = c2.matches[1];
  assert.equal(done.status, "done");
  assert.deepEqual(done.teams[0].sets, [6, 6, 8]);
  assert.deepEqual(done.teams[1].sets, [7, 2, 10]);
  assert.deepEqual(done.teams[0].tb, [5, null, null]);
  assert.equal(done.teams[1].winner, true);                                             // two sets to one, worked out from the scores
  assert.equal(done.teams[0].winner, false);
  assert.equal(done.court, "");                                                         // the court is the group heading
  assert.equal(live.status, "live");
  assert.equal(live.teams[0].points, "15");
  assert.equal(live.teams[0].serving, true);
  assert.equal(live.timeLabel, "Followed by");
  assert.deepEqual(c10.matches.map((m) => m.status), ["done", "next", "next"]);
  assert.equal(c10.matches[0].teams[0].winner || c10.matches[0].teams[1].winner, false);  // walkover with no score: no winner claimed
  assert.equal(c10.matches[1].timeLabel, "Not before");
  assert.equal(c10.matches[1].category, "Open · Women's doubles");
  assert.equal(c10.matches[2].timeLabel, "Followed by");
});

test("PBPI order of play: picks a sensible day when none is asked for, and copes with nothing published", async () => {
  const realNow = Date.now;
  try {
    Date.now = () => Date.parse("2026-11-20T05:00:00Z");
    assert.equal((await getSchedule("pbpi", "46", "", fakeFetch([]))).date, "2026-11-20");      // today
    Date.now = () => Date.parse("2026-11-17T05:00:00Z");
    assert.equal((await getSchedule("pbpi", "46", "", fakeFetch([]))).date, "2026-11-19");      // before the event: first day
    Date.now = () => Date.parse("2026-11-25T05:00:00Z");
    assert.equal((await getSchedule("pbpi", "46", "", fakeFetch([]))).date, "2026-11-20");      // after the event: last day
    assert.equal((await getSchedule("pbpi", "46", "2026-01-01", fakeFetch([]))).date, "2026-11-20"); // a day with no play falls back
  } finally { Date.now = realNow; }
  const empty = await getSchedule("pbpi", "47", "", fakeFetch([]));
  assert.deepEqual(empty.days, []);
  assert.equal(empty.date, null);
  assert.deepEqual(empty.courts, []);
});

test("Jakarta date is used for 'today' (late evening UTC is already tomorrow in Indonesia)", () => {
  assert.equal(todayJakarta(Date.parse("2026-11-18T16:59:00Z")), "2026-11-18");
  assert.equal(todayJakarta(Date.parse("2026-11-18T17:00:00Z")), "2026-11-19");
});

test("Alfred: scores are read correctly and sign-up details never leave the adapter", async () => {
  const d = await getLive("alfred", "test-cup", fakeFetch([]));
  const m = d.live.find((x) => x.id === "alfred-m1");
  assert.deepEqual(m.teams[0].names, ["Rudi", "Sari"]);
  assert.deepEqual(m.teams[0].sets, [6, 4]);          // finished set plus the set in progress
  assert.deepEqual(m.teams[1].sets, [3, 2]);
  assert.equal(m.teams[0].points, "40");              // 3-3 with golden point shows 40-40
  assert.equal(m.teams[1].points, "40");
  assert.equal(m.teams[0].serving, true);
  const adv = d.live.find((x) => x.id === "alfred-m4");
  assert.equal(adv.teams[0].points, "AD");            // 4-3 with advantage scoring
  assert.equal(adv.teams[1].points, "40");
  assert.equal(adv.teams[1].serving, true);
  const tb = d.live.find((x) => x.id === "alfred-m5");
  assert.deepEqual([tb.teams[0].points, tb.teams[1].points], ["5", "6"]);   // tie-break points are plain numbers
  assert.equal(d.recent[0].teams[1].winner, true);
  assert.deepEqual(d.recent[0].teams[0].names, ["A", "B"]);
  assert.equal(d.recent[0].time, null);               // no clock times from Alfred: its time zone is not stated
  assert.equal(d.next.length, 0);                     // a bye is not a match
  const text = JSON.stringify(d);
  for (const secret of ["@secret", "jerseySize", "userId", "u-rudi"]) assert.ok(!text.includes(secret), secret + " leaked");
});

test("Only known providers, well-formed ids and dates are accepted", () => {
  assert.equal(validate("pbpi", "46"), "");
  assert.equal(validate("alfred", "padel-gp500"), "");
  for (const [p, id] of [["pbpi", "46/../x"], ["pbpi", ""], ["pbpi", "1234567"], ["alfred", "https://evil.example"], ["alfred", "a b"], ["alfred", "-x"], ["incourta", "x"], ["nope", "1"], ["__proto__", "1"], ["constructor", "1"]]) {
    assert.notEqual(validate(p, id), "", p + ":" + id + " should be rejected");
  }
  assert.equal(validateSchedule("pbpi", "46", ""), "");
  assert.equal(validateSchedule("pbpi", "46", "2026-11-19"), "");
  assert.notEqual(validateSchedule("pbpi", "46", "19/11/2026"), "");
  assert.notEqual(validateSchedule("pbpi", "46", "2026-11-19T00:00"), "");
  assert.notEqual(validateSchedule("alfred", "padel-gp500", ""), "");      // Alfred has no order of play feed
});

test("Demo feed moves as time passes and always has a match in progress", () => {
  const a = demo(1700000000000), b = demo(1700000000000 + 60000);
  assert.ok(a.live.length >= 1 && b.live.length >= 1);
  assert.notEqual(JSON.stringify(a.live), JSON.stringify(b.live));
  for (let t = 0; t < 3600; t += 37) assert.ok(demo(1700000000000 + t * 1000).live.length >= 1, "no live demo match at +" + t + "s");
});

// ---------- the API ----------
const get = (path, origin) => worker.fetch(new Request("http://api.test" + path, origin ? { headers: { origin } } : {}), {}, {});

test("API: routes, bad input, and who may read it from a browser", async () => {
  assert.equal((await get("/v1/health")).status, 200);
  assert.equal((await get("/")).status, 200);
  assert.equal((await get("/v1/live?provider=pbpi&id=ab_c")).status, 400);
  assert.equal((await get("/v1/live?provider=incourta&id=x")).status, 400);
  assert.equal((await get("/v1/live")).status, 400);
  assert.equal((await get("/v1/schedule?provider=pbpi&id=46&date=tomorrow")).status, 400);
  assert.equal((await get("/v1/schedule?provider=alfred&id=some-cup")).status, 400);
  assert.equal((await get("/v1/elsewhere")).status, 404);
  assert.equal((await worker.fetch(new Request("http://api.test/v1/live", { method: "POST" }), {}, {})).status, 405);
  const providers = await (await get("/v1/providers")).json();
  assert.ok(providers.providers.some((p) => p.key === "pbpi" && p.live && p.schedule));
  const ok = await get("/v1/live?provider=demo&id=x", "https://vittoalexander.github.io");
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://vittoalexander.github.io");
  assert.ok(Array.isArray((await ok.json()).live));
  const other = await get("/v1/live?provider=demo&id=x", "https://someone-else.example");
  assert.equal(other.headers.get("access-control-allow-origin"), null);
  const pre = await worker.fetch(new Request("http://api.test/v1/live", { method: "OPTIONS", headers: { origin: "https://vittoalexander.github.io" } }), {}, {});
  assert.equal(pre.status, 204);
  const open = await worker.fetch(new Request("http://api.test/v1/health", { headers: { origin: "https://anything.example" } }), { ALLOWED_ORIGINS: "*" }, {});
  assert.equal(open.headers.get("access-control-allow-origin"), "*");
});

test("API: remembers an answer briefly, and serves the last good one if the provider goes down", async () => {
  const realFetch = globalThis.fetch; const calls = []; let down = false; const realNow = Date.now;
  globalThis.fetch = async (url) => { if (down) throw new Error("provider down"); return fakeFetch(calls)(url); };
  try {
    const live = () => get("/v1/live?provider=pbpi&id=46").then((r) => r.json().then((j) => [r.status, j]));
    const [s1, first] = await live();
    const [, second] = await live();
    assert.equal(s1, 200);
    assert.equal(calls.length, 1, "second request within a few seconds must not hit the provider again");
    assert.equal(second.cached, true);

    const sched = (date) => get("/v1/schedule?provider=pbpi&id=46" + (date ? "&date=" + date : "")).then((r) => r.json().then((j) => [r.status, j]));
    const before = calls.length;
    const [s2, day] = await sched("2026-11-19");
    assert.equal(s2, 200);
    assert.equal(day.courts.length, 2);
    await sched("2026-11-19");
    assert.equal(calls.length, before + 2, "an order of play costs two provider requests, and a repeat costs none");

    down = true; Date.now = () => realNow() + 60000;       // a minute later, provider is down
    const [s3, third] = await live();
    assert.equal(s3, 200);
    assert.equal(third.stale, true);
    assert.deepEqual(third.live, first.live);
    const [s5, staleDay] = await sched("2026-11-19");
    assert.equal(s5, 200);
    assert.equal(staleDay.stale, true);
    Date.now = () => realNow() + 3600000;                  // an hour later: too old to show
    const [s4] = await live();
    assert.equal(s4, 502);
  } finally { globalThis.fetch = realFetch; Date.now = realNow; }
});

test("API: many visitors at the same moment share one provider request", async () => {
  const realFetch = globalThis.fetch; let hits = 0;
  globalThis.fetch = async (url) => { hits++; await new Promise((r) => setTimeout(r, 20)); return fakeFetch([])(url); };
  try {
    const all = await Promise.all(Array.from({ length: 25 }, () => get("/v1/schedule?provider=pbpi&id=46&date=2026-11-20")));
    assert.ok(all.every((r) => r.status === 200));
    assert.equal(hits, 2);
  } finally { globalThis.fetch = realFetch; }
});

test("SKOR league: standings from the leaderboard, unplayed 'ongoing' fixtures are not live, club initials kept", async () => {
  const { getLeague } = await import("../providers.js");
  const sq = (name, t, w, l, p, d) => ({ squad_name: name, battle_total: t, battle_win: w, battle_lose: l, battle_points: p, match_score_diff: d });
  const side = (club, a, b) => ({ p: [{ name: club }, { name: club }], l: [{ name: a }, { name: b }] });
  const match = (id, round, court, game, st, A, B, sets, sa, sb) => ({ id, round_number: round, court_name: court, game_name: game, status: st, team_a_score: sa, team_b_score: sb,
    team_a_participants: A.p, team_a_lineup: A.l, team_b_participants: B.p, team_b_lineup: B.l, sets: sets.map((s, i) => ({ set_number: i + 1, team_a: { score: s[0] }, team_b: { score: s[1] } })), total_count: 4 });
  const asc = side("ASC PADEL TEAM", "ANDI SAPUTRA", "budi"), exo = side("EXODIA", "Carlos Perez", "Revan");
  const f = async (url) => {
    const ok = (b) => new Response(JSON.stringify(b), { status: 200 });
    if (url.includes("/api/events/ipl")) return ok({ id: "ev1", name: "Indonesian Padel League" });
    if (url.includes("/api/games?event_id=ev1")) return ok([{ id: 2, name: "IPL - Women", is_visible: true }, { id: 1, name: "IPL - Men", is_visible: true }]);
    if (url.includes("/api/games/1/squad-battle-leaderboard")) return ok([sq("EXODIA", 6, 1, 5, 5, -9), sq("ASC PADEL TEAM", 8, 4, 4, 15, 3)]);
    if (url.includes("/api/games/2/squad-battle-leaderboard")) return ok([sq("ASC PADEL TEAM", 7, 3, 4, 9, 1)]);
    if (url.includes("/api/matches")) return ok([
      match(10, 1, "Tie 1", "IPL - Men", "finished", asc, exo, [[6, 3], [6, 4]], 2, 0),
      match(11, 2, "Tie 1", "IPL - Men", "ongoing", asc, exo, [], 0, 0),
      match(12, 2, "Tie 2", "IPL - Men", "ongoing", asc, exo, [[3, 2]], 0, 0),
      match(13, 1, "Women Double", "IPL - Women", "finished", asc, exo, [[4, 6]], 0, 1)]);
    return new Response("no", { status: 404 });
  };
  const d = await getLeague("skor", "ipl", f);
  assert.deepEqual(d.tables.map((t) => t.name), ["Men", "Women"]);
  assert.deepEqual(d.tables[0].rows[0], ["ASC Padel Team", 8, 4, 4, 15]);      // sorted by points, initials kept
  assert.equal(d.matchesPlayed, 2);
  assert.equal(d.matchesTotal, 4);
  assert.deepEqual(d.live.map((m) => m.id), ["skor-12"]);                    // only the scored one
  assert.equal(d.recent[0].round, "Round 1 · Tie 1");
  assert.deepEqual(d.recent[0].teams[0].full, ["Andi Saputra", "Budi"]);
  assert.equal(d.recent[0].teams[0].winner, true);
  assert.equal(d.recent.find((m) => m.category === "Women").teams[1].winner, true);
  assert.equal((await worker.fetch(new Request("http://api.test/v1/league?provider=skor&id=../x"), {}, {})).status, 400);
});

// ---------- the sheet's Matches tab (sheet.js) ----------
import { parseMatches, sheetLive, sheetSchedule, addStreams, parseScore, toYmd } from "../sheet.js";

const MATCHES_CSV = [
  '"Event","Date","Time","Court","Category","Round","Team 1","Team 2","Score","Status","YouTube"',
  '"Sirkuit Nasional Bali","21 Nov 2026","09:00","Court 1","Men\'s Open","Round of 16","Andi S. / Budi H.","Citra R. & Dewa L.","6-4 3-6 10-8","",""',
  '"Sirkuit Nasional Bali","21 Nov 2026","","Court 1","Men\'s Open","Round of 16","Eko P. / Fajar M.","Gilang A. / Hadi K.","4-2","Live",""',
  '"Sirkuit Nasional Bali","21/11/2026","Not before 14:00","Court 2","Women\'s Open","Round of 16","Ika W. / Jeni A.","Kiki S. / Lia D.","","","https://youtu.be/abc"',
  '"Sirkuit Nasional Bali","","","Court 1","","","","","","","https://www.youtube.com/watch?v=court1"',
  '"Sirkuit Nasional Bali","2026-11-22","10:00","Court 1","Men\'s Open","Quarter-final","Winner R16-1","","","",""',
  '"","21 Nov 2026","09:00","Court 1","","","A / B","C / D","","",""',
  '"Sirkuit Nasional Bali","21 Nov 2026","09:00","Court 3","","","A / B","C / D","","","javascript:alert(1)"'
].join("\n");

test("sheet: dates, scores and rows", () => {
  assert.equal(toYmd("21 Nov 2026"), "2026-11-21");
  assert.equal(toYmd("Sat 21 Nov 2026"), "2026-11-21");
  assert.equal(toYmd("21/11/2026"), "2026-11-21");
  assert.deepEqual(parseScore("6-4, 7-6(5) 10–8"), [[6, 4], [7, 6], [10, 8]]);
  const d = parseMatches(MATCHES_CSV);
  assert.deepEqual(Object.keys(d), ["sirkuit-nasional-bali"]);           // the row with no event is skipped
  const ev = d["sirkuit-nasional-bali"];
  assert.deepEqual(ev.days, ["2026-11-21", "2026-11-22"]);
  assert.equal(ev.matches.length, 5);
  assert.equal(ev.streams.length, 1);
  const [m1, m2, m3] = ev.matches;
  assert.equal(m1.status, "done");                                  // a score with no status counts as finished
  assert.equal(m1.teams[0].winner, true);
  assert.deepEqual(m1.teams[1].names, ["Citra R.", "Dewa L."]);
  assert.equal(m1.time, "2026-11-21T09:00:00+07:00");
  assert.equal(m2.status, "live");
  assert.equal(m2.timeLabel, "Followed by");
  assert.equal(m3.timeLabel, "Not before");
  assert.equal(m3.stream, "https://youtu.be/abc");
  assert.equal(ev.matches[4].stream, "");                           // only https links are kept
  assert.throws(() => parseMatches("a,b\n1,2"), /header/);
});

test("sheet: live board, order of play and court streams", () => {
  const ev = parseMatches(MATCHES_CSV)["sirkuit-nasional-bali"];
  const live = sheetLive(ev, "2026-11-21");
  assert.equal(live.manual, true);
  assert.equal(live.live.length, 1);
  assert.equal(live.recent.length, 1);
  assert.equal(live.next.length, 2);
  assert.equal(live.live[0].stream, "https://www.youtube.com/watch?v=court1");   // the court stream fills in
  assert.equal(live.next[0].stream, "https://youtu.be/abc");                    // a match's own link wins

  const s = sheetSchedule(ev, "", "2026-11-21");
  assert.equal(s.date, "2026-11-21");
  assert.deepEqual(s.courts.map((c) => c.name), ["Court 1", "Court 2", "Court 3"]);
  assert.equal(s.courts[0].stream, "https://www.youtube.com/watch?v=court1");
  assert.equal(s.courts[0].matches.length, 2);
  assert.equal(sheetSchedule(ev, "2026-11-22", "2026-11-21").courts[0].matches[0].round, "Quarter-final");
  assert.equal(sheetSchedule(ev, "", "2026-11-23").date, "2026-11-22");        // after the event: the last day

  const fromPbpi = [{ id: "pbpi-1", court: "Court 1", teams: [] }, { id: "pbpi-2", court: "Centre", teams: [] }];
  const withLinks = addStreams(ev, fromPbpi, "2026-11-21");
  assert.equal(withLinks[0].stream, "https://www.youtube.com/watch?v=court1");
  assert.equal(withLinks[1].stream, "");
});

test("Scoring ID: a pasted tournament page link works as well as the plain id", () => {
  assert.equal(scoringRef("pbpi", "46"), "46");
  assert.equal(scoringRef("pbpi", " https://www.pbpi.or.id/en/tournaments/Grand-Master-Bali-2026?tab=draws "), "grand-master-bali-2026");
  assert.equal(scoringRef("pbpi", "pbpi.or.id/id/tournaments/test-open-2026/"), "test-open-2026");
  assert.equal(scoringRef("pbpi", "https://www.pbpi.or.id/api/tournament-live?tournamentId=46"), "46");
  assert.equal(scoringRef("alfred", "https://www.alfredforpadel.com/tournament/padel-gp500/match"), "padel-gp500");
  assert.equal(scoringRef("alfred", "Padel-GP500"), "padel-gp500");
  assert.equal(scoringRef("pbpi", "https://evil.example/en/tournaments/x"), "https://evil.example/en/tournaments/x");   // other sites stay as typed, and fail the id check
  assert.notEqual(validate("pbpi", scoringRef("pbpi", "https://evil.example/en/tournaments/x")), "");
  assert.equal(validate("pbpi", "grand-master-bali-2026"), "");
  assert.notEqual(validate("pbpi", "1234567"), "");
  assert.equal(validateStreams("pbpi", "46"), "");
  assert.notEqual(validateStreams("alfred", "padel-gp500"), "");
});

test("Turna: link only, slug or any turna.id page link works as the Scoring ID", () => {
  assert.equal(scoringRef("turna", "https://turna.id/Viva-Padel-Cup-2026/bracket"), "viva-padel-cup-2026");
  assert.equal(scoringRef("turna", "turna.id/padeleunyi-vol-02-2026/schedule?x=1"), "padeleunyi-vol-02-2026");
  assert.equal(scoringRef("turna", "viva-padel-cup-2026"), "viva-padel-cup-2026");
  assert.equal(scoringRef("turna", "https://evil.example/viva"), "https://evil.example/viva");
  assert.equal(sourceUrl("turna", "viva-padel-cup-2026"), "https://turna.id/viva-padel-cup-2026/schedule");
  assert.equal(sourceUrl("turna", "https://evil.example/x"), "https://turna.id/tournaments");
  assert.notEqual(validate("turna", "viva-padel-cup-2026"), "");   // no score feed is read from Turna
});

test("PBPI page: tournament number and court streams, without anyone's contact details", () => {
  const d = pbpiPageData(PBPI_TOURNAMENT_PAGE);
  assert.equal(d.id, "77");
  assert.deepEqual(d.streams, [
    { date: "2026-12-12", court: "VIP 1", url: "https://youtube.com/live/AAAAAAAAAAA?feature=share" },
    { date: "2026-12-13", court: "Court [2]", url: "https://www.youtube.com/watch?v=BBBBBBBBBBB" }
  ]);
  assert.ok(!JSON.stringify(d).includes("@"));
  assert.deepEqual(pbpiPageData("<html>nothing here</html>"), { id: null, streams: [] });
  assert.equal(pbpiSlugFromList(PBPI_LIST_PAGE, 77), "test-open-2026");
  assert.equal(pbpiSlugFromList(PBPI_LIST_PAGE, 7), "");
});

test("PBPI streams and scores by number or by page link", async () => {
  const calls = [];
  const byNumber = await getStreams("pbpi", "77", fakeFetch(calls));
  assert.equal(byNumber.tournamentId, "77");
  assert.equal(byNumber.streams.length, 2);
  assert.equal(byNumber.sourceUrl, "https://www.pbpi.or.id/en/tournaments/test-open-2026");
  const live = await getLive("pbpi", "test-open-2026", fakeFetch(calls));
  assert.equal(live.live.length, 2);
  assert.ok(calls.some((u) => u.includes("tournament-live?tournamentId=77")));
  assert.equal(calls.filter((u) => u.endsWith("/tournaments/test-open-2026")).length, 1, "the page is read once, then remembered");
  await assert.rejects(getStreams("pbpi", "no-such-cup", fakeFetch([])));
  await assert.rejects(getLive("pbpi", "no-such-cup", fakeFetch([])));
  // A number whose page cannot be read still gets its scores.
  assert.equal((await getLive("pbpi", "46", fakeFetch([]))).live.length, 2);
});

test("API: stream route", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => fakeFetch([])(url);
  try {
    const r = await get("/v1/streams?provider=pbpi&id=77");
    assert.equal(r.status, 200);
    assert.equal((await r.json()).streams.length, 2);
    assert.equal((await get("/v1/streams?provider=alfred&id=padel-gp500")).status, 400);
    assert.equal((await get("/v1/streams?provider=pbpi&id=a/b")).status, 400);
  } finally { globalThis.fetch = realFetch; }
});
