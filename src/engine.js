import { MAX_OVERS, MAX_WICKETS, TEAMS } from "./data.js";

export const clone = (value) => JSON.parse(JSON.stringify(value));
export const isLegal = (d) => !d.wide && !d.noBall && !d.deadBall;
export const isRetirement = (d) => Boolean(d.retired);
export const isRetiredOut = (d) => Boolean(d.retired) && d.retirementType === "Retired Out";
export const isRetiredHurt = (d) => Boolean(d.retired) && d.retirementType === "Retired Hurt";
export const isBowlerWicket = (d) => Boolean(d.wicket) && !d.retired && !d.deadBall && d.wicketType !== "Run Out";
export const isRecordedWicket = (d) => Boolean(d.wicket) && !d.deadBall || isRetiredOut(d);

const blankBatter = () => ({ runs: 0, balls: 0, fours: 0, sixes: 0, out: false, dismissal: "", retired: false });
const blankBowler = () => ({ balls: 0, runs: 0, wickets: 0, wides: 0, wideRuns: 0, noBalls: 0 });

// Delivery runs semantics (backward compatible): `runs` is bat/completed runs
// on a legal ball, additional runs beyond the penalty on a wide, and bat runs
// on a no-ball. Total = runs + 1 penalty for wide/no-ball. No byes/leg-byes.
export const deliveryTotal = (d) => (Number(d?.runs) || 0) + (d?.wide ? 1 : 0) + (d?.noBall ? 1 : 0);
export function deliveryLabel(d) {
  if (!d) return "";
  if (d.retired) return "RET";
  const r = Number(d.runs) || 0;
  if (d.wide) return `Wd${r ? `+${r}` : ""}${d.wicket ? "+W" : ""}`;
  if (d.noBall) return `Nb${r ? `+${r}` : ""}${d.wicket ? "+W" : ""}`;
  if (d.wicket) return r ? `${r}+W` : "W";
  return String(r);
}
export function deliveryDescription(d) {
  if (!d) return "";
  const r = Number(d.runs) || 0;
  if (d.retired) return `${d.retirementType || "Retired"}${d.dismissed ? ` — ${d.dismissed}` : ""}`;
  const wicketPart = d.wicket ? `${d.wicketType || "Wicket"}${d.dismissed ? ` — ${d.dismissed}` : ""}` : "";
  const wicketPartLower = d.wicket ? `${(d.wicketType || "Wicket").toLowerCase()}${d.dismissed ? ` — ${d.dismissed}` : ""}` : "";
  if (d.wide) return `Wide${r ? ` + ${r} run${r === 1 ? "" : "s"}` : ""}${wicketPart ? `, ${wicketPartLower}` : ""}`;
  if (d.noBall) return `No ball${r ? ` + ${r} run${r === 1 ? "" : "s"}` : ""}${wicketPart ? `, ${wicketPartLower}` : ""}`;
  if (d.wicket) return r ? `${wicketPart}, ${r} completed run${r === 1 ? "" : "s"}` : wicketPart;
  return `${r} run${r === 1 ? "" : "s"}`;
}
// Ends after a delivery. crossings = times batters crossed (completed/bat/
// additional wide runs). For a run out, outEnd is the end where the dismissal
// happened: survivor takes the other end, incoming batter takes outEnd.
// Over-end swap is applied last, flipping the incoming slot too.
export function nextEnds({ striker = "", nonStriker = "", dismissed = "", outEnd = "", crossings = 0, overEnded = false, solo = false } = {}) {
  let s = striker, ns = nonStriker, incomingSlot = "";
  if (solo && !dismissed) {
    // Last batter alone: always on strike, odd runs / over end never move
    // them to the empty end (that left the scorer with no striker).
    return { striker: striker || nonStriker || "", nonStriker: "", incomingSlot: "" };
  }
  if (dismissed && solo) {
    const survivor = dismissed === striker ? nonStriker : striker;
    return { striker: survivor || "", nonStriker: "", incomingSlot: "solo" };
  }
  if (crossings % 2 === 1) [s, ns] = [ns, s];
  if (dismissed) {
    if (outEnd === "striker" || outEnd === "nonStriker") {
      const survivor = dismissed === striker ? nonStriker : striker;
      s = outEnd === "striker" ? "" : survivor;
      ns = outEnd === "nonStriker" ? "" : survivor;
      incomingSlot = outEnd;
    } else {
      if (s === dismissed) s = "";
      if (ns === dismissed) ns = "";
      incomingSlot = s === "" ? "striker" : "nonStriker";
    }
  }
  if (overEnded) {
    [s, ns] = [ns, s];
    if (incomingSlot === "striker") incomingSlot = "nonStriker";
    else if (incomingSlot === "nonStriker") incomingSlot = "striker";
  }
  return { striker: s, nonStriker: ns, incomingSlot };
}

// Older Super Over records could retain the previous stage's live player names.
// Keep the record usable without changing any delivery or scoring rules.
export function repairLiveForTeams(stage, teams = TEAMS) {
  if (!stage) return stage;
  const innings = Array.isArray(stage.innings) ? stage.innings : [];
  const current = innings.at(-1);
  const battingPlayers = [...new Set(teams[current?.battingTeam || stage.battingFirst]?.players || [])];
  const bowlingPlayers = [...new Set(teams[current?.bowlingTeam || stage.bowlingFirst]?.players || [])];
  if (!battingPlayers.length && !bowlingPlayers.length) return stage;
  const live = { striker: "", nonStriker: "", bowler: "", previousBowler: "", freeHit: false, retiredHurt: [], ...(stage.live || {}) };
  const striker = live.striker && battingPlayers.includes(live.striker) ? live.striker : (live.striker ? battingPlayers[0] || "" : "");
  const nonStriker = live.nonStriker && battingPlayers.includes(live.nonStriker) && live.nonStriker !== striker
    ? live.nonStriker
    : (live.nonStriker ? battingPlayers.find((player) => player !== striker) || "" : "");
  const bowler = live.bowler && bowlingPlayers.includes(live.bowler) ? live.bowler : (live.bowler ? bowlingPlayers[0] || "" : "");
  return { ...stage, live: { ...live, striker, nonStriker, bowler } };
}


// Firebase Realtime Database can return list-shaped data as an object.
// Normalize it before any scoring logic iterates over the delivery list.
// RTDB returns sparse lists as objects; normalize any list field.
export function normalizeList(value = []) {
  if (Array.isArray(value)) return value.filter((item) => item != null);
  if (!value || typeof value !== "object") return [];
  const entries = Object.entries(value).filter(([, item]) => item != null);
  if (entries.length && entries.every(([key]) => /^\d+$/.test(key))) entries.sort(([a],[b]) => Number(a)-Number(b));
  return entries.map(([, item]) => item);
}
export function sanitizeDelivery(d = {}) {
  const retired = Boolean(d.retired);
  const dead = Boolean(d.deadBall) && !retired;
  const wide = Boolean(d.wide) && !dead;
  const noBall = Boolean(d.noBall) && !wide && !dead;
  const runs = dead ? 0 : Math.max(0, Math.min(6, Math.round(Number(d.runs) || 0)));
  return { ...d, runs, wide, noBall, deadBall: dead || retired,
    wicket: Boolean(d.wicket) && !dead && !retired };
}
export function normalizeDeliveries(value = []) {
  if (Array.isArray(value)) return value.filter(Boolean).map(sanitizeDelivery);
  if (!value || typeof value !== "object") return [];

  const entries = Object.entries(value).filter(([, delivery]) => delivery != null);
  const numericKeys = entries.length > 0 && entries.every(([key]) => /^\d+$/.test(key));
  if (numericKeys) entries.sort(([a], [b]) => Number(a) - Number(b));
  return entries.map(([, delivery]) => sanitizeDelivery(delivery));
}

export function computeInnings(deliveries = [], options = {}) {
  const maxOvers = Number(options.maxOvers) > 0 ? Number(options.maxOvers) : MAX_OVERS;
  const maxWickets = Number(options.maxWickets) > 0 ? Number(options.maxWickets) : MAX_WICKETS;
  const manualAdjustment = Number(options.manualAdjustment) || 0;
  const list = normalizeDeliveries(deliveries);
  let runs = 0;
  let wickets = 0;
  let legal = 0;
  let retirements = 0;
  const batters = {};
  const bowlers = {};
  const overRuns = [];
  const cumulative = [];
  let currentOverRuns = 0;
  const extras = { wideRuns: 0, noBallRuns: 0, total: 0 };
  let lastCompletedOver = 0;

  for (let index = 0; index < list.length; index += 1) {
    const d = list[index];
    const r = Number(d.runs) || 0;
    const wide = Boolean(d.wide);
    const noBall = Boolean(d.noBall);
    const dead = Boolean(d.deadBall);
    const legalBall = isLegal(d);
    const total = r + (wide ? 1 : 0) + (noBall ? 1 : 0);
    const out = isRecordedWicket(d);
    const retired = isRetirement(d);

    runs += total;
    if (wide) { extras.wideRuns += total; extras.total += total; }
    if (noBall) { extras.noBallRuns += 1; extras.total += 1; }
    currentOverRuns += total;
    if (legalBall) legal += 1;
    if (out) wickets += 1;
    if (retired) retirements += 1;

    if (d.striker && !wide && !retired) {
      batters[d.striker] ||= blankBatter();
      batters[d.striker].runs += r;
      batters[d.striker].balls += 1;
      if (r === 4 && d.wicketType !== "Run Out") batters[d.striker].fours += 1;
      if (r === 6 && d.wicketType !== "Run Out") batters[d.striker].sixes += 1;
    }

    if ((out || retired) && d.dismissed) {
      batters[d.dismissed] ||= blankBatter();
      batters[d.dismissed].out = out;
      batters[d.dismissed].retired = retired;
      batters[d.dismissed].dismissal = d.dismissalText || d.wicketType || d.retirementType || "out";
    }

    if (d.bowler && !retired) {
      bowlers[d.bowler] ||= blankBowler();
      bowlers[d.bowler].runs += total;
      if (legalBall) bowlers[d.bowler].balls += 1;
      if (wide) { bowlers[d.bowler].wides += 1; bowlers[d.bowler].wideRuns += total; }
      if (noBall) bowlers[d.bowler].noBalls += 1;
      if (isBowlerWicket(d)) bowlers[d.bowler].wickets += 1;
    }

    cumulative.push({ ball: index + 1, runs });
    if (legalBall && legal % 6 === 0) {
      overRuns.push(currentOverRuns);
      currentOverRuns = 0;
      lastCompletedOver += 1;
    }
  }
  if (list.length && (legal % 6 !== 0 || currentOverRuns !== 0) && overRuns.length < maxOvers) overRuns.push(currentOverRuns);
  if (manualAdjustment) {
    runs += manualAdjustment;
    cumulative.push({ ball: legal, runs, manualAdjustment });
  }

  const result = {
    runs,
    wickets,
    retirements,
    legal,
    overs: Math.floor(legal / 6),
    balls: legal % 6,
    limitOvers: maxOvers,
    limitBalls: maxOvers * 6,
    batters,
    bowlers,
    overRuns,
    cumulative,
    completedOvers: lastCompletedOver,
    extras
  };

  return result;
}

export function inningsFinished(inn, target = null, options = {}) {
  const maxOvers = Number(options.maxOvers) > 0 ? Number(options.maxOvers) : MAX_OVERS;
  const maxWickets = Number(options.maxWickets) > 0 ? Number(options.maxWickets) : MAX_WICKETS;
  return inn.wickets >= maxWickets || inn.legal >= maxOvers * 6 || (target != null && inn.runs >= target);
}

export function describeResult(match, options = {}) {
  const maxWickets = Number(options.maxWickets) > 0 ? Number(options.maxWickets) : MAX_WICKETS;
  const manualAdjustments = options.manualAdjustments || {};
  const aTeam = match.innings[0]?.battingTeam || "";
  const bTeam = match.innings[1]?.battingTeam || "";
  const a = computeInnings(match.innings[0]?.deliveries || [], { ...options, manualAdjustment: Number(manualAdjustments[aTeam]) || 0 });
  const b = computeInnings(match.innings[1]?.deliveries || [], { ...options, manualAdjustment: Number(manualAdjustments[bTeam]) || 0 });
  const t1 = aTeam;
  const t2 = bTeam;
  if (!match.innings?.[0] || !match.innings?.[1]) return { winner: "", desc: "" };
  if (b.runs > a.runs) return { winner: t2, desc: `${t2} won by ${Math.max(0, maxWickets - b.wickets)} wicket${maxWickets - b.wickets === 1 ? "" : "s"}` };
  if (a.runs > b.runs) return { winner: t1, desc: `${t1} won by ${a.runs - b.runs} run${a.runs - b.runs === 1 ? "" : "s"}` };
  return { winner: "tie", desc: "Match tied" };
}

export function playerStats(state, innings = null, player = "") {
  const inn = innings || state?.innings?.[state.innings.length - 1];
  if (!inn || !player) return null;
  const c = computeInnings(inn.deliveries, { maxOvers: inn.maxOvers, maxWickets: inn.maxWickets });
  const batting = c.batters[player] || blankBatter();
  const bowling = c.bowlers[player] || blankBowler();
  return {
    batting,
    bowling,
    strikeRate: batting.balls ? ((batting.runs / batting.balls) * 100).toFixed(2) : "0.00",
    economy: bowling.balls ? (bowling.runs / (bowling.balls / 6)).toFixed(2) : "0.00"
  };
}

export function activeBatters(state) {
  const inn = state?.innings?.at(-1);
  if (!inn) return [];
  const score = computeInnings(inn.deliveries);
  return [state.live?.striker, state.live?.nonStriker].filter(Boolean).map((name) => [name, score.batters[name] || blankBatter()]);
}

export function fallOfWickets(deliveries = []) {
  let runs = 0, wickets = 0, legal = 0;
  const falls = [];
  for (const d of normalizeDeliveries(deliveries)) {
    runs += deliveryTotal(d);
    if (isLegal(d)) legal += 1;
    if (isRecordedWicket(d)) {
      wickets += 1;
      falls.push({
        dismissed: d.dismissed || "Unknown",
        wicketType: d.wicketType || d.retirementType || "Out",
        overBall: `${Math.floor(Math.max(0, legal - (isLegal(d) ? 1 : 0)) / 6)}.${(Math.max(0, legal - (isLegal(d) ? 1 : 0)) % 6) + (isLegal(d) ? 1 : 0)}`,
        bowler: d.wicketType === "Run Out" ? "" : d.bowler || "",
        fielder: d.fielder || "",
        score: runs,
        wicketNumber: wickets
      });
    }
  }
  return falls;
}

export function currentBowler(state) {
  const inn = state?.innings?.at(-1);
  if (!inn || !state.live?.bowler) return null;
  const score = computeInnings(inn.deliveries);
  return [state.live.bowler, score.bowlers[state.live.bowler] || blankBowler()];
}

export function playerStatsForMatch(state = {}) {
  const teams = state.teams || TEAMS;
  const players = Object.values(teams).flatMap((team) => team?.players || []);
  const result = {};
  for (const player of players) {
    result[player] = {
      batting: { runs: 0, balls: 0, fours: 0, sixes: 0, highestScore: 0, dismissed: false, retired: false, dismissal: "", strikeRate: "0.00" },
      bowling: { balls: 0, overs: "0.0", runs: 0, wickets: 0, wides: 0, noBalls: 0, economy: "0.00" },
      fielding: { catches: 0, runOuts: 0, stumpings: 0 }
    };
  }
  const allInnings = [
    ...(state.innings || []),
    ...((state.superOvers || []).flatMap((stage) => stage?.innings || []))
  ];
  for (const inn of allInnings) {
    const c = computeInnings(inn.deliveries || [], { maxOvers: inn.maxOvers, maxWickets: inn.maxWickets });
    for (const [name, b] of Object.entries(c.batters)) {
      result[name] ||= { batting: { runs: 0, balls: 0, fours: 0, sixes: 0, highestScore: 0, dismissed: false, retired: false, dismissal: "", strikeRate: "0.00" }, bowling: { balls: 0, overs: "0.0", runs: 0, wickets: 0, wides: 0, noBalls: 0, economy: "0.00" }, fielding: { catches: 0, runOuts: 0, stumpings: 0 } };
      result[name].batting.runs += b.runs;
      result[name].batting.balls += b.balls;
      result[name].batting.fours += b.fours;
      result[name].batting.sixes += b.sixes;
      result[name].batting.highestScore = Math.max(result[name].batting.highestScore, b.runs);
      result[name].batting.dismissed ||= b.out;
      result[name].batting.retired ||= b.retired;
      if (b.dismissal) result[name].batting.dismissal = b.dismissal;
    }
    for (const [name, b] of Object.entries(c.bowlers)) {
      result[name] ||= { batting: { runs: 0, balls: 0, fours: 0, sixes: 0, highestScore: 0, dismissed: false, retired: false, dismissal: "", strikeRate: "0.00" }, bowling: { balls: 0, overs: "0.0", runs: 0, wickets: 0, wides: 0, noBalls: 0, economy: "0.00" }, fielding: { catches: 0, runOuts: 0, stumpings: 0 } };
      result[name].bowling.balls += b.balls;
      result[name].bowling.runs += b.runs;
      result[name].bowling.wickets += b.wickets;
      result[name].bowling.wides += b.wides;
      result[name].bowling.noBalls += b.noBalls;
    }
    for (const d of normalizeDeliveries(inn.deliveries)) {
      const f = d.fielder;
      if (!f) continue;
      result[f] ||= { batting: { runs: 0, balls: 0, fours: 0, sixes: 0, highestScore: 0, dismissed: false, retired: false, dismissal: "", strikeRate: "0.00" }, bowling: { balls: 0, overs: "0.0", runs: 0, wickets: 0, wides: 0, noBalls: 0, economy: "0.00" }, fielding: { catches: 0, runOuts: 0, stumpings: 0 } };
      if (d.wicketType === "Caught") result[f].fielding.catches += 1;
      if (d.wicketType === "Run Out") result[f].fielding.runOuts += 1;
      if (d.wicketType === "Stumped") result[f].fielding.stumpings += 1;
    }
  }
  for (const stats of Object.values(result)) {
    stats.batting.strikeRate = stats.batting.balls ? ((stats.batting.runs / stats.batting.balls) * 100).toFixed(2) : "0.00";
    stats.bowling.overs = `${Math.floor(stats.bowling.balls / 6)}.${stats.bowling.balls % 6}`;
    stats.bowling.economy = stats.bowling.balls ? (stats.bowling.runs / (stats.bowling.balls / 6)).toFixed(2) : "0.00";
  }
  return result;
}

export function teamStats(state, teamCode, role = "batting", teams = TEAMS) {
  const players = teams[teamCode]?.players || [];
  const innings = [
    ...(state?.innings || []),
    ...((state?.superOvers || []).flatMap((stage) => stage?.innings || []))
  ].filter((inn) => role === "batting" ? inn.battingTeam === teamCode : inn.bowlingTeam === teamCode);
  const merged = Object.fromEntries(players.map((p) => [p, { runs: 0, balls: 0, fours: 0, sixes: 0, wickets: 0, runsConceded: 0, legalBalls: 0, wides: 0, noBalls: 0, dismissed: false, retired: false }]));
  innings.forEach((inn) => {
    const c = computeInnings(inn.deliveries, { maxOvers: inn.maxOvers, maxWickets: inn.maxWickets });
    players.forEach((p) => {
      if (role === "batting") {
        const b = c.batters[p];
        if (b) merged[p] = { ...merged[p], runs: merged[p].runs + b.runs, balls: merged[p].balls + b.balls, fours: merged[p].fours + b.fours, sixes: merged[p].sixes + b.sixes, dismissed: merged[p].dismissed || b.out, retired: merged[p].retired || b.retired };
      } else {
        const b = c.bowlers[p];
        if (b) merged[p] = { ...merged[p], wickets: merged[p].wickets + b.wickets, runsConceded: merged[p].runsConceded + b.runs, legalBalls: merged[p].legalBalls + b.balls, wides: merged[p].wides + b.wides, noBalls: merged[p].noBalls + b.noBalls };
      }
    });
  });
  return merged;
}

export function inningsAnalytics(innings, target = null, options = {}) {
  const maxOvers = Number(options.maxOvers) > 0 ? Number(options.maxOvers) : (Number(innings?.maxOvers) > 0 ? Number(innings.maxOvers) : MAX_OVERS);
  const score = computeInnings(innings?.deliveries || [], { ...options, maxOvers });
  const currentRR = score.legal ? score.runs / (score.legal / 6) : 0;
  const requiredRuns = target == null ? null : Math.max(0, target - score.runs);
  const ballsLeft = Math.max(0, maxOvers * 6 - score.legal);
  const requiredRR = requiredRuns != null && ballsLeft ? requiredRuns / (ballsLeft / 6) : null;
  const futureRates = [4, 5, 6, 7, 8, 10, 12].map((rate) => ({ rate, projectedRuns: Math.round(score.runs + (ballsLeft / 6) * rate), chaseFinish: requiredRuns == null ? null : requiredRuns <= (ballsLeft / 6) * rate ? Math.ceil(requiredRuns / (rate / 6)) : null }));
  return { score, currentRR, requiredRuns, ballsLeft, requiredRR, futureRates };
}
