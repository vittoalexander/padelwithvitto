/* PadelHQ score providers.
   One small "adapter" per scoring platform. Each adapter reads that platform's public match data
   and returns it in one common shape, so the page never needs to know which platform a tournament uses.

   This file runs in three places: the Cloudflare Worker (api/worker.js), Node (tests), and the browser.

   getLive(provider, id) returns
   {
     provider, providerName, sourceUrl, fetchedAt,
     live:   [match],   // on court now
     recent: [match],   // just finished, newest first
     next:   [match]    // coming up
   }
   getSchedule(provider, id, date) returns the full order of play for one day
   {
     provider, providerName, fetchedAt,
     days:   [{ date: "2026-11-19" }],          // days that have an order of play
     date:   "2026-11-19" | null,                // the day returned
     courts: [{ name, venue, matches: [match] }]
   }
   match = { id, status: "live"|"done"|"next", court, round, category, time, timeLabel, featured, note,
             teams: [ { names:[...], full:[...], sets:[...], tb:[...], points, serving, winner }, { ... } ] }
*/

export const PROVIDERS = {
  pbpi: {
    name: "PBPI",
    live: true,
    schedule: true,
    // The tournament number (46) or the last part of its page link (grand-master-sirkuit-indonesia-open-iv-bali-2026).
    idPattern: /^(\d{1,6}|(?=[a-z0-9-]*[a-z])[a-z0-9][a-z0-9-]{1,120})$/,
    idHelp: "PBPI tournament number or page link, e.g. 46",
    streams: true,
    home: "https://www.pbpi.or.id/en/tournaments"
  },
  alfred: {
    name: "Alfred for Padel",
    live: true,
    schedule: false,
    idPattern: /^[a-z0-9][a-z0-9-]{0,80}$/,
    idHelp: "the last part of the Alfred tournament link, e.g. padel-gp500",
    home: "https://www.alfredforpadel.com/",
    browserOk: true // Alfred allows other sites to read its data straight from the browser
  },
  skor: {
    name: "SKOR",
    live: false,
    league: true,
    leaguePattern: /^[a-z0-9][a-z0-9-]{0,40}$/,
    idHelp: "the SKOR event id from event.skorapp.id/matches?id=..., e.g. ipl",
    home: "https://event.skorapp.id/"
  },
  demo: { name: "Demo data", live: true, schedule: false, idPattern: /^[a-z0-9-]{1,20}$/, idHelp: "anything", home: "" },
  // Link-only providers: no adapter yet, the page sends people to the provider's own live page.
  incourta: { name: "Incourta", live: false, home: "https://incourta.com/events" },
  recourt: { name: "Recourt", live: false, home: "https://recourt.id/" },
  skorpad: { name: "SkorPad", live: false, home: "https://skorpad.com/" },
  padelscore: { name: "PadelScore.id", live: false, home: "https://padelscore.id/" },
  // Turna (turna.id): public schedule and bracket pages, but robots.txt disallows /api/, so link only until Turna gives access.
  turna: { name: "Turna", live: false, home: "https://turna.id/tournaments" }
};

const MAX_LIST = 12;
// A plain, honest client label. Set a contact address here if a provider asks for one.
const CLIENT = "Mozilla/5.0 (compatible; padel-score-reader/0.1)";
const IN_BROWSER = typeof window !== "undefined" && typeof document !== "undefined";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validate(provider, id) {
  const p = PROVIDERS[provider];
  if (!p || !p.live) return "Unknown or link-only provider";
  if (!p.idPattern.test(String(id || ""))) return "Bad id. Expected " + p.idHelp;
  return "";
}
export function validateSchedule(provider, id, date) {
  const bad = validate(provider, id);
  if (bad) return bad;
  if (!PROVIDERS[provider].schedule) return PROVIDERS[provider].name + " has no order of play feed";
  if (date && !DATE.test(date)) return "Bad date. Expected YYYY-MM-DD";
  return "";
}

export function validateStreams(provider, id) {
  const bad = validate(provider, id);
  if (bad) return bad;
  if (!PROVIDERS[provider].streams) return PROVIDERS[provider].name + " has no stream list";
  return "";
}

/** What people type in the sheet's "Scoring ID" column -> the id the adapters expect.
    Accepts the plain id or the tournament's page link, so nobody has to dig out a number:
      https://www.pbpi.or.id/en/tournaments/grand-master-sirkuit-indonesia-open-iv-bali-2026 -> grand-master-sirkuit-indonesia-open-iv-bali-2026
      https://www.alfredforpadel.com/tournament/padel-gp500/match                           -> padel-gp500 */
export function scoringRef(provider, raw) {
  const s = tidy(raw);
  if (provider === "turna") {
    const m = s.toLowerCase().match(/^(?:https?:\/\/)?(?:www\.)?turna\.id\/([a-z0-9][a-z0-9-]{1,120})(?:[\/?#]|$)/);
    return m ? m[1] : s.toLowerCase();
  }
  if (provider !== "pbpi" && provider !== "alfred") return s;
  if (!/^(https?:\/\/)?(www\.)?[a-z0-9.-]+\.[a-z]{2,}\//i.test(s)) return s.toLowerCase();
  let u;
  try { u = new URL(/^https?:/i.test(s) ? s : "https://" + s); } catch (e) { return s; }
  const host = u.hostname.toLowerCase(), parts = u.pathname.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  if (provider === "pbpi" && /(^|\.)pbpi\.or\.id$/.test(host)) {
    const q = u.searchParams.get("tournamentId");
    if (q && /^\d{1,6}$/.test(q)) return q;
    const i = parts.indexOf("tournaments");
    if (i >= 0 && parts[i + 1]) return parts[i + 1].toLowerCase();
  }
  if (provider === "alfred" && /(^|\.)alfredforpadel\.com$/.test(host)) {
    const i = parts.indexOf("tournament");
    if (i >= 0 && parts[i + 1]) return parts[i + 1].toLowerCase();
  }
  return s;
}

export function validateLeague(provider, id) {
  const p = PROVIDERS[provider];
  if (!p || !p.league) return "Unknown league provider";
  if (!p.leaguePattern.test(String(id || ""))) return "Bad id. Expected " + p.idHelp;
  return "";
}

export function sourceUrl(provider, id) {
  if (provider === "pbpi" && /[a-z]/.test(String(id))) return PBPI_SITE + "/" + id;
  if (provider === "alfred") return "https://www.alfredforpadel.com/tournament/" + id + "/match";
  if (provider === "turna" && /^[a-z0-9][a-z0-9-]{1,120}$/.test(String(id))) return "https://turna.id/" + id + "/schedule";
  const p = PROVIDERS[provider];
  return p ? p.home : "";
}

function stamp(out, provider, id) {
  out.provider = provider;
  out.providerName = PROVIDERS[provider].name;
  out.sourceUrl = out.sourceUrl || sourceUrl(provider, id);
  out.fetchedAt = new Date().toISOString();
  return out;
}

/** Live, just-finished and next matches. fetchFn defaults to the global fetch. */
export async function getLive(provider, id, fetchFn) {
  const err = validate(provider, id);
  if (err) throw new Error(err);
  const f = fetchFn || fetch;
  let out;
  if (provider === "pbpi") out = await pbpiLive(String(id), f);
  else if (provider === "alfred") out = await alfred(String(id), f);
  else out = demo(Date.now());
  return stamp(out, provider, id);
}

/** Full order of play for one day. date is YYYY-MM-DD; leave it out for today (or the nearest day that has one). */
export async function getSchedule(provider, id, date, fetchFn) {
  const err = validateSchedule(provider, id, date);
  if (err) throw new Error(err);
  return stamp(await pbpiSchedule(String(id), date || "", fetchFn || fetch), provider, id);
}

/** Court streams (YouTube links per court and day) the platform publishes for a tournament. */
export async function getStreams(provider, id, fetchFn) {
  const err = validateStreams(provider, id);
  if (err) throw new Error(err);
  const t = await pbpiTournament(String(id), fetchFn || fetch, true);
  const out = stamp({ tournamentId: t.id, streams: t.streams }, provider, id);
  if (t.slug) out.sourceUrl = PBPI_SITE + "/" + t.slug;
  return out;
}

/** League standings and latest results (SKOR). */
export async function getLeague(provider, id, fetchFn) {
  const err = validateLeague(provider, id);
  if (err) throw new Error(err);
  const out = await skorLeague(String(id), fetchFn || fetch);
  out.provider = provider;
  out.providerName = PROVIDERS[provider].name;
  out.sourceUrl = "https://event.skorapp.id/rankings?id=" + id;
  out.fetchedAt = new Date().toISOString();
  return out;
}

async function getJson(f, url) {
  const init = IN_BROWSER ? {} : { headers: { "user-agent": CLIENT, accept: "application/json" } };
  const r = await f(url, init);
  if (!r.ok) throw new Error("Provider answered " + r.status);
  return r.json();
}

// ---------- shared helpers ----------
const tidy = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
function titleCase(s) {
  s = tidy(s);
  // Only repair names typed in ALL CAPS or all lower case; leave mixed case (e.g. "McDonald") alone.
  if (s && (s === s.toUpperCase() || s === s.toLowerCase())) {
    s = s.toLowerCase().replace(/(^|[\s'’.-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
  }
  return s;
}
function words(s) {
  // "roundOf64" -> "Round of 64", "group_a" -> "Group A", "youthU16" -> "Youth U16"
  s = tidy(String(s || "").replace(/_/g, " ").replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/([0-9])([A-Za-z])/g, "$1 $2"));
  if (!s) return "";
  s = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return s.replace(/\bu ?(\d+)\b/i, "U$1").replace(/^(Group|Pool) ([a-z])$/, (m, a, b) => a + " " + b.toUpperCase());
}
const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
function team(names, full, sets, tb, points, serving, winner) {
  return { names, full, sets, tb, points: points == null || points === "" ? null : String(points), serving: !!serving, winner: !!winner };
}
/** Today's date in Indonesia (Jakarta) as YYYY-MM-DD. */
export function todayJakarta(now) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now == null ? Date.now() : now));
}

// ---------- PBPI (pbpi.or.id) ----------
const PBPI = "https://www.pbpi.or.id/api/";
const PBPI_TYPES = { doubleMen: "Men's doubles", doubleWomen: "Women's doubles", doubleMixed: "Mixed doubles", singleMen: "Men's singles", singleWomen: "Women's singles" };

function pbpiSide(side) {
  const ps = (side && side.players) || [];
  if (!ps.length) {
    const label = tidy(side && side.alternativeText) || (side && side.bye ? "Bye" : "To be decided");
    return { names: [label], full: [label] };
  }
  const names = [], full = [];
  ps.forEach((p) => {
    const first = tidy(p.firstName), last = titleCase(p.lastName);
    const whole = titleCase(p.name) || tidy([first, last].join(" ")) || "Player";
    // "Raihannisa R." style names: the family name is only an initial, so keep the name as written.
    names.push(first && last.replace(/\./g, "").length > 1 ? first.charAt(0).toUpperCase() + ". " + last : whole);
    full.push(whole);
  });
  return { names, full };
}
/** Turns one PBPI match into the common shape. Works for both the live feed and the order-of-play feed. */
function pbpiMatch(m, status) {
  const liveSets = m.live && Array.isArray(m.live.sets) && m.live.sets.length ? m.live.sets : null;
  // The live feed uses {home, away}; the order-of-play feed uses {teamHomeScore, teamOpponentScore}.
  const raw = liveSets || m.sets || m.scoreSets || [];
  const sets = raw.map((s) => ({
    h: num(s.home != null ? s.home : s.teamHomeScore),
    a: num(s.away != null ? s.away : s.teamOpponentScore),
    ht: num(s.homeTieBreak != null ? s.homeTieBreak : s.tieBreakTeamHomeScore),
    at: num(s.awayTieBreak != null ? s.awayTieBreak : s.tieBreakTeamOpponentScore)
  })).filter((s) => s.h != null && s.a != null);

  // Game points only exist while a match is being scored point by point.
  const lv = status === "live" && m.live && (m.live.home != null || m.live.away != null) ? m.live : null;

  // The live feed says who won. The order-of-play feed does not, so count sets for finished matches.
  let winner = m.winner === "home" || m.winner === "away" ? m.winner : null;
  if (!winner && status === "done" && sets.length) {
    const h = sets.filter((s) => s.h > s.a).length, a = sets.filter((s) => s.a > s.h).length;
    winner = h > a ? "home" : a > h ? "away" : null;
  }

  const type = m.category || m.type;
  const cat = [words(m.level), PBPI_TYPES[type] || words(type)].filter(Boolean).join(" · ");
  let timeLabel = "";
  if (!m.startTime) timeLabel = m.notBefore ? "Not before" : status === "next" ? "Followed by" : "";
  const home = pbpiSide(m.home), away = pbpiSide(m.away);
  return {
    id: "pbpi-" + m.matchId,
    status,
    court: tidy(m.court),
    round: words(m.round),
    category: cat,
    time: m.startTime || m.notBefore || null,
    timeLabel,
    featured: !!m.featured,
    note: tidy(m.featuredNote),
    teams: [
      team(home.names, home.full, sets.map((s) => s.h), sets.map((s) => s.ht), lv ? lv.home : null, lv && lv.server === "home", winner === "home"),
      team(away.names, away.full, sets.map((s) => s.a), sets.map((s) => s.at), lv ? lv.away : null, lv && lv.server === "away", winner === "away")
    ]
  };
}
// Tournament pages: the page link (slug) gives the tournament number, and the page carries the court stream list.
const PBPI_SITE = "https://www.pbpi.or.id/en/tournaments";
const pbpiPages = new Map();   // number or slug -> { id, slug, streams, at, failed }
let pbpiIndex = null;          // { slugs: { number: slug }, at }
const PAGE_FRESH = 5 * 60 * 1000, INDEX_FRESH = 60 * 60 * 1000, FAIL_RETRY = 60 * 1000;

async function getText(f, url) {
  const init = IN_BROWSER ? {} : { headers: { "user-agent": CLIENT, accept: "text/html" } };
  const r = await f(url, init);
  if (!r.ok) throw new Error("Provider answered " + r.status);
  return r.text();
}
/** PBPI pages carry their data as JSON written inside a script string (quotes escaped). Undo that one layer. */
function unescapePage(html) {
  return String(html).replace(/\\\\/g, "\u0000").replace(/\\"/g, '"').replace(/\u0000/g, "\\");
}
/** The JSON array that starts at text[i] ("["), read with strings taken into account. */
function arrayAt(text, i) {
  let depth = 0, inStr = false;
  for (let j = i; j < text.length && j < i + 500000; j++) {
    const c = text[j];
    if (inStr) { if (c === "\\") j++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") { if (--depth === 0) return JSON.parse(text.slice(i, j + 1)); }
  }
  throw new Error("Unfinished list");
}
const httpUrl = (u) => (/^https?:\/\/[^\s"<>]+$/i.test(tidy(u)) ? tidy(u) : "");
/** Tournament number and court streams from a PBPI tournament page. Only court, day and link are kept:
    the page's stream entries also hold venue staff contact details, which never leave this function. */
export function pbpiPageData(html) {
  const t = unescapePage(html);
  const m = /"tournamentId":(\d{1,6})\b/.exec(t);
  let streams = [];
  const i = t.indexOf('"streams":[');
  if (i >= 0) {
    try {
      streams = arrayAt(t, i + '"streams":'.length).map((s) => ({
        date: s && s.date ? todayJakarta(Date.parse(s.date)) : "",
        court: tidy(s && (s.courtName || (s.court && s.court.name) || s.label)),
        url: httpUrl(s && s.url) || (s && /^[\w-]{6,20}$/.test(s.videoId || "") ? "https://www.youtube.com/watch?v=" + s.videoId : "")
      })).filter((s) => s.court && s.url && (!s.date || DATE.test(s.date)));
    } catch (e) { streams = []; }
  }
  return { id: m ? m[1] : null, streams };
}
/** Number -> page slug, from the tournaments list page. */
export function pbpiSlugFromList(html, id) {
  const m = new RegExp('"id":' + Number(id) + ',[^{}]{0,600}?"slug":"([a-z0-9-]{1,140})"').exec(unescapePage(html));
  return m ? m[1] : "";
}
/** Number, slug and stream list for a tournament id or slug. Remembered for a few minutes.
    Unless loud is set, a page that cannot be read only costs the streams, never the scores. */
async function pbpiTournament(ref, f, loud) {
  const now = Date.now(), hit = pbpiPages.get(ref);
  if (hit && now - hit.at < (hit.failed ? FAIL_RETRY : PAGE_FRESH)) {
    if (hit.failed && (loud || !hit.id)) throw new Error(hit.failed);
    return hit;
  }
  const numeric = /^\d+$/.test(ref);
  let slug = numeric ? "" : ref;
  try {
    if (numeric) {
      if (!pbpiIndex || now - pbpiIndex.at > INDEX_FRESH || !(ref in pbpiIndex.slugs)) {
        const list = await getText(f, PBPI_SITE);
        pbpiIndex = { slugs: Object.assign({}, pbpiIndex && pbpiIndex.slugs), at: now };
        pbpiIndex.slugs[ref] = pbpiSlugFromList(list, ref);
      }
      slug = pbpiIndex.slugs[ref];
      if (!slug) throw new Error("PBPI tournament " + ref + " is not on PBPI's tournament list");
    }
    const page = pbpiPageData(await getText(f, PBPI_SITE + "/" + encodeURIComponent(slug)));
    if (!page.id) throw new Error("No PBPI tournament at that link");
    const v = { id: page.id, slug, streams: page.streams, at: now };
    pbpiPages.set(ref, v); pbpiPages.set(page.id, v); pbpiPages.set(slug, v);
    if (pbpiPages.size > 200) pbpiPages.delete(pbpiPages.keys().next().value);
    return v;
  } catch (e) {
    const v = { id: numeric ? ref : null, slug, streams: [], at: now, failed: String(e.message || e) };
    pbpiPages.set(ref, v);
    if (loud || !v.id) throw e;
    return v;
  }
}
/** The tournament number for an id typed as a number or as a page slug. */
async function pbpiNumber(ref, f) {
  return /^\d+$/.test(ref) ? ref : (await pbpiTournament(ref, f, false)).id;
}

async function pbpiLive(id, f) {
  id = await pbpiNumber(id, f);
  const d = await getJson(f, PBPI + "tournament-live?tournamentId=" + encodeURIComponent(id));
  const list = (a, st) => (Array.isArray(a) ? a : []).slice(0, MAX_LIST).map((m) => pbpiMatch(m, st));
  return { live: list(d.now, "live"), recent: list(d.recent, "done"), next: list(d.next, "next") };
}
function natural(a, b) { return String(a).localeCompare(String(b), "en", { numeric: true, sensitivity: "base" }); }
async function pbpiSchedule(id, date, f) {
  id = await pbpiNumber(id, f);
  const opt = await getJson(f, PBPI + "order-of-play-date-options/" + encodeURIComponent(id));
  const options = ((opt && opt.data && opt.data.dateOption) || []).filter((o) => o && typeof o.value === "string" && DATE.test(o.value.slice(0, 10)));
  options.sort((p, q) => p.value.localeCompare(q.value));
  const days = options.map((o) => ({ date: o.value.slice(0, 10) }));
  if (!days.length) return { days: [], date: null, courts: [] };

  // Pick the asked-for day, else today, else the next day with play, else the last day.
  const today = todayJakarta();
  let pick = options.find((o) => o.value.slice(0, 10) === date);
  if (!pick) pick = options.find((o) => o.value.slice(0, 10) === today) || options.find((o) => o.value.slice(0, 10) > today) || options[options.length - 1];

  const d = await getJson(f, PBPI + "order-of-play/" + encodeURIComponent(id) + "/" + encodeURIComponent(pick.value));
  const rows = (d && d.data && d.data.orderOfPlay) || [];
  const courts = new Map();
  rows.forEach((m) => {
    const key = (m.courtId != null ? m.courtId : tidy(m.court)) + "|" + tidy(m.courtVenue);
    if (!courts.has(key)) courts.set(key, { name: tidy(m.court) || "Court", venue: tidy(m.courtVenue || m.venue), matches: [] });
    const status = m.matchStatus === "ongoing" ? "live" : m.matchStatus === "completed" ? "done" : "next";
    const x = pbpiMatch(m, status);
    x.order = num(m.matchOrder) || 0;
    x.court = "";                                   // the court is the group heading, no need to repeat it
    if (!m.startTime && !m.notBefore) x.timeLabel = "Followed by";
    courts.get(key).matches.push(x);
  });
  const list = Array.from(courts.values());
  list.forEach((c) => c.matches.sort((p, q) => p.order - q.order));
  list.sort((p, q) => natural(p.venue, q.venue) || natural(p.name, q.name));
  return { days, date: pick.value.slice(0, 10), courts: list };
}

// ---------- Alfred for Padel (alfredforpadel.com) ----------
const ALFRED = "https://www.alfredforpadel.com/api/trpc/";
const alfredIds = new Map(); // slug -> { id, name, at }

async function alfredCall(f, proc, input) {
  const url = ALFRED + proc + "?batch=1&input=" + encodeURIComponent(JSON.stringify({ 0: { json: input } }));
  const j = await getJson(f, url);
  const r = j && j[0] && j[0].result && j[0].result.data;
  if (!r) throw new Error("Unexpected answer from Alfred");
  return r.json;
}
const POINTS = ["0", "15", "30", "40"];
function alfredPoints(m, rules, side) {
  const mine = side === "home" ? m.pointsHome : m.pointsAway;
  const theirs = side === "home" ? m.pointsAway : m.pointsHome;
  if (m.inTiebreak) return String((side === "home" ? m.tbPointsHome : m.tbPointsAway) || 0);
  const a = mine || 0, b = theirs || 0;
  if (a < 3 || b < 3) return POINTS[Math.min(a, 3)];
  if ((rules && rules.deuceMode === "no-ad") || m.goldenDeciding) return "40"; // golden point
  return a > b ? "AD" : "40";
}

function alfredSide(players, teamObj, slot) {
  const ps = (players || []).map((p) => titleCase(p.displayName)).filter(Boolean);
  if (ps.length) return ps;
  if (teamObj && teamObj.isBye) return ["Bye"];
  const n = tidy(teamObj && (teamObj.customName || teamObj.name));
  if (n) return n.split(" / ").map(titleCase);
  return [slot && slot.slotIdentifier ? words(slot.slotIdentifier) : "To be decided"];
}
function alfredMatch(x, status) {
  const m = x.match;
  const done = (x.matchSets || []).slice().sort((p, q) => p.setIndex - q.setIndex);
  const sets = done.map((s) => ({ h: s.gamesHome || 0, a: s.gamesAway || 0, ht: num(s.tbPointsHome), at: num(s.tbPointsAway) }));
  // While a match is in progress the set being played is not in matchSets yet.
  if (status === "live" && done.length === (m.setsHome || 0) + (m.setsAway || 0)) {
    sets.push({ h: m.gamesHome || 0, a: m.gamesAway || 0, ht: null, at: null });
  }
  const live = status === "live";
  const home = alfredSide(x.homePlayers, x.homeTeam, x.homeSlot), away = alfredSide(x.awayPlayers, x.awayTeam, x.awaySlot);
  return {
    id: "alfred-" + m.id,
    status,
    court: tidy(m.court),
    round: tidy(m.customStageName) || (x.encounter && tidy(x.encounter.stageDisplayName)) || words(m.stage),
    category: tidy(x.category && x.category.name),
    time: null,                                      // Alfred does not say which time zone its schedule uses, so no clock time is shown
    timeLabel: "",
    featured: false,
    note: "",
    teams: [
      team(home, home, sets.map((s) => s.h), sets.map((s) => s.ht), live ? alfredPoints(m, x.rules, "home") : null, live && m.servingTeam === "home", m.winnerSide === "home"),
      team(away, away, sets.map((s) => s.a), sets.map((s) => s.at), live ? alfredPoints(m, x.rules, "away") : null, live && m.servingTeam === "away", m.winnerSide === "away")
    ]
  };
}
async function alfred(slug, f) {
  let t = alfredIds.get(slug);
  if (!t || Date.now() - t.at > 600000) {
    const info = await alfredCall(f, "tournamentPublic.getBySlug", { slug });
    if (!info || !info.id) throw new Error("Alfred has no tournament called " + slug);
    t = { id: info.id, name: info.name, at: Date.now() };
    alfredIds.set(slug, t);
    if (alfredIds.size > 50) alfredIds.delete(alfredIds.keys().next().value);
  }
  const all = await alfredCall(f, "tournament.getMatchesByTournamentId", { tournamentId: t.id, hideUnplayableInterclub: true });
  const ms = (Array.isArray(all) ? all : []).filter((x) => x && x.match && !(x.homeTeam && x.homeTeam.isBye) && !(x.awayTeam && x.awayTeam.isBye));
  const by = (k, dir) => (p, q) => dir * String(p.match[k] || "").localeCompare(String(q.match[k] || ""));
  const live = ms.filter((x) => x.match.status === "in_progress").sort(by("updatedAt", -1));
  const recent = ms.filter((x) => x.match.status === "completed").sort(by("completedAt", -1));
  // Only show "next" matches whose pairs are known, soonest scheduled first.
  const next = ms.filter((x) => x.match.status !== "in_progress" && x.match.status !== "completed" && x.match.isPlayable !== false && x.homeTeam && x.awayTeam)
    .sort((p, q) => String(p.match.scheduledAt || "9").localeCompare(String(q.match.scheduledAt || "9")) || (p.match.position || 0) - (q.match.position || 0));
  // Only names and scores leave this function. Alfred's raw data also carries sign-up details, which are dropped here.
  return {
    title: t.name,
    live: live.slice(0, MAX_LIST).map((x) => alfredMatch(x, "live")),
    recent: recent.slice(0, MAX_LIST).map((x) => alfredMatch(x, "done")),
    next: next.slice(0, MAX_LIST).map((x) => alfredMatch(x, "next"))
  };
}

// ---------- SKOR (event.skorapp.id): league standings and results ----------
const SKOR = "https://event.skorapp.id/api/";
/** "ASC PADEL TEAM" -> "ASC Padel Team": keep short all-caps words (club initials) as they are. */
function clubName(s) {
  s = tidy(s);
  if (s !== s.toUpperCase()) return s;
  return s.split(" ").map((w) => (w.length <= 3 && /^[A-Z]+$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(" ");
}
const shortGame = (n) => tidy(n).replace(/^[A-Z]{2,5}\s*-\s*/, "");            // "IPL - Men" -> "Men"
function skorMatch(m) {
  const fin = m.status === "finished";
  const sets = (m.sets || []).slice().sort((p, q) => p.set_number - q.set_number);
  const side = (k) => {
    const club = clubName(((m["team_" + k + "_participants"] || [])[0] || {}).name || "To be decided");
    const players = (m["team_" + k + "_lineup"] || []).map((p) => titleCase(p.name)).filter(Boolean);
    return { club, players };
  };
  const a = side("a"), b = side("b");
  const winner = fin ? (m.team_a_score > m.team_b_score ? "a" : m.team_b_score > m.team_a_score ? "b" : "") : "";
  const mk = (s, k) => team([s.club], s.players.length ? s.players : [s.club], sets.map((x) => num(x["team_" + k] && x["team_" + k].score)), sets.map(() => null), null, false, winner === k);
  return {
    id: "skor-" + m.id,
    // SKOR calls unplayed fixtures "ongoing" too, so a match is only live once it has a score.
    status: fin ? "done" : sets.some((x) => num(x.team_a && x.team_a.score) || num(x.team_b && x.team_b.score)) ? "live" : "next",
    court: "",
    round: "Round " + m.round_number + (m.court_name ? " · " + tidy(m.court_name) : ""),
    category: shortGame(m.game_name),
    time: null, timeLabel: "", featured: false, note: "",
    teams: [mk(a, "a"), mk(b, "b")]
  };
}
async function skorLeague(slug, f) {
  const ev = await getJson(f, SKOR + "events/" + encodeURIComponent(slug));
  if (!ev || !ev.id) throw new Error("SKOR has no event called " + slug);
  const games = (await getJson(f, SKOR + "games?event_id=" + encodeURIComponent(ev.id))).filter((g) => g && g.is_visible !== false);
  const tables = [];
  for (const g of games) {
    const rows = await getJson(f, SKOR + "games/" + encodeURIComponent(g.id) + "/squad-battle-leaderboard");
    if (!Array.isArray(rows) || !rows.length) continue;
    rows.sort((p, q) => q.battle_points - p.battle_points || q.battle_win - p.battle_win || q.match_score_diff - p.match_score_diff);
    tables.push({ name: shortGame(g.name), rows: rows.map((r) => [clubName(r.squad_name), r.battle_total, r.battle_win, r.battle_lose, r.battle_points]) });
  }
  tables.sort((p, q) => (/women/i.test(p.name) ? 1 : 0) - (/women/i.test(q.name) ? 1 : 0));
  // The match list holds every fixture of the season (played and not yet played), 100 per page.
  const base = SKOR + "matches?event_id=" + encodeURIComponent(ev.id);
  let raw = [];
  for (let off = 0; off < 1000; ) {
    const page = await getJson(f, base + "&limit=100&offset=" + off);
    if (!Array.isArray(page) || !page.length) break;
    raw = raw.concat(page); off += page.length;
    if (page.length < 100 || (page[0].total_count && raw.length >= page[0].total_count)) break;
  }
  raw.sort((p, q) => q.round_number - p.round_number || String(p.court_name).localeCompare(String(q.court_name), "en", { numeric: true }));
  const ms = raw.map(skorMatch);
  return {
    title: tidy(ev.name),
    tables,
    live: ms.filter((m) => m.status === "live"),
    recent: ms.filter((m) => m.status === "done").slice(0, 24),
    matchesPlayed: raw.filter((m) => m.status === "finished").length,
    matchesTotal: raw.length
  };
}

// ---------- Demo (made-up matches that move with the clock, for testing the page) ----------
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
function demoMatch(seed, steps, names, court, round, keepGoing) {
  let r = rng(seed), sets = [[0, 0]], pts = [0, 0], serve = 0, won = [0, 0], over = false;
  for (let i = 0; i < steps; i++) {
    if (over) { // this made-up match has ended: start a fresh one so there is always something live
      if (!keepGoing) break;
      r = rng(++seed); sets = [[0, 0]]; pts = [0, 0]; won = [0, 0]; over = false;
    }
    const w = r() < 0.52 ? 0 : 1; pts[w]++;
    if (pts[w] >= 4) { // golden point: first to four points takes the game
      pts[0] = pts[1] = 0; serve = 1 - serve;
      const s = sets[sets.length - 1]; s[w]++;
      if ((s[w] >= 6 && s[w] - s[1 - w] >= 2) || s[w] === 7) {
        won[w]++;
        if (won[w] === 2) over = true; else sets.push([0, 0]);
      }
    }
  }
  const t = (i) => team(names[i], names[i], sets.map((s) => s[i]), sets.map(() => null), over ? null : POINTS[pts[i]], !over && serve === i, over && won[i] === 2);
  return { id: "demo-" + court.replace(/\W/g, "").toLowerCase(), status: over ? "done" : "live", court, round, category: "Demo · Men's doubles", time: null, timeLabel: "", featured: false, note: "", teams: [t(0), t(1)] };
}
export function demo(now) {
  const hour = Math.floor(now / 3600000), step = Math.floor((now % 3600000) / 8000); // one point every 8 seconds
  const a = demoMatch(hour * 1000 + 1, step, [["A. Santoso", "B. Wijaya"], ["C. Pratama", "D. Hartono"]], "Centre court", "Semifinals", true);
  const b = demoMatch(hour * 1000 + 500, Math.floor(step * 0.8) + 40, [["E. Garcia", "F. Nugroho"], ["G. Lim", "H. Siregar"]], "Court 2", "Semifinals", true);
  const c = demoMatch(hour * 1000 + 900, 9999, [["I. Kusuma", "J. Tan"], ["K. Halim", "L. Setiawan"]], "Court 3", "Quarterfinals", false);
  const tbd = (label) => team([label], [label], [], [], null, false, false);
  const n = { id: "demo-next", status: "next", court: "Centre court", round: "Final", category: "Demo · Men's doubles", time: null, timeLabel: "Followed by", featured: false, note: "", teams: [tbd("Winner SF 1"), tbd("Winner SF 2")] };
  const all = [a, b, c];
  return { demo: true, live: all.filter((m) => m.status === "live"), recent: all.filter((m) => m.status === "done"), next: [n] };
}
