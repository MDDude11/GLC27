import assert from "node:assert/strict";
import {
  computeInnings, describeResult, inningsFinished, nextEnds,
  fallOfWickets, inningsAnalytics, playerStatsForMatch, normalizeDeliveries
} from "../src/engine.js";

// Full test-match simulations. The simulator mirrors scorer.jsx addDelivery
// end/strike logic using the same engine primitives (nextEnds/computeInnings),
// so a failure here is an engine or ends-logic failure, not a test artefact.
// GLC format: 3-a-side, 6 overs, 3 wickets. Super over: 1 over, 2 wickets.
// No byes/leg-byes.

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

function makeInnings({ batting = ["A1", "A2", "A3"], maxOvers = 6, maxWickets = 3, target = null } = {}) {
  const deliveries = [];
  let striker = batting[0], nonStriker = batting[1] || "", bowler = "B1", freeHit = false;
  const snapshots = [];
  const score = () => computeInnings(deliveries, { maxOvers, maxWickets });
  const finished = () => inningsFinished(score(), target, { maxOvers, maxWickets });
  function ball(runs = 0, opts = {}) {
    assert.ok(!finished(), "ball bowled after innings finished");
    snapshots.push(JSON.stringify({ deliveries, striker, nonStriker, bowler, freeHit }));
    const { wide = false, noBall = false, wicket = false, type = "", dismissed = "", fielder = "", outEnd = "", retired = false, retirementType = "" } = opts;
    if (wicket && freeHit) assert.equal(type, "Run Out", "free hit: only run out");
    if (wicket && wide) assert.ok(["Stumped", "Run Out"].includes(type), "wide wicket type");
    if (wicket && noBall) assert.equal(type, "Run Out", "no-ball wicket type");
    const legal = !wide && !noBall && !retired;
    deliveries.push({
      striker, nonStriker, bowler: retired ? "" : bowler,
      runs: retired ? 0 : runs, wide, noBall, deadBall: retired,
      wicket: wicket && !retired, retired,
      wicketType: wicket && !retired ? type : "",
      retirementType: retired ? retirementType : "",
      dismissed: wicket || retired ? dismissed : "", fielder,
      outEnd, dismissalText: type || retirementType,
      extraType: wide ? "wide" : noBall ? "noBall" : "",
      completedRuns: wicket && type === "Run Out" ? runs : 0
    });
    const s = score();
    const overEnded = legal && s.legal > 0 && s.legal % 6 === 0;
    const gone = [...new Set(deliveries.filter((d) => (d.wicket || d.retired) && d.dismissed).map((d) => d.dismissed))];
    const remaining = batting.filter((p) => !gone.includes(p));
    const solo = !nonStriker || Boolean((wicket || retired) && (remaining.length <= 1 || s.wickets >= maxWickets));
    const crossings = retired || (wicket && type !== "Run Out") ? 0 : runs;
    const ends = nextEnds({
      striker, nonStriker,
      dismissed: wicket || retired ? dismissed : "",
      outEnd: type === "Run Out" ? outEnd : "",
      crossings, overEnded, solo
    });
    striker = ends.striker; nonStriker = ends.nonStriker;
    if (ends.incomingSlot && ends.incomingSlot !== "solo" && !finished()) {
      const incoming = batting.find((p) => p !== striker && p !== nonStriker && !gone.includes(p));
      if (incoming) { if (ends.incomingSlot === "striker") striker = incoming; else nonStriker = incoming; }
    }
    if (overEnded) bowler = bowler === "B1" ? "B2" : "B1";
    freeHit = retired ? freeHit : (noBall ? true : (legal ? false : freeHit));
    return s;
  }
  function undo() {
    const snap = JSON.parse(snapshots.pop());
    deliveries.length = 0; deliveries.push(...snap.deliveries);
    striker = snap.striker; nonStriker = snap.nonStriker; bowler = snap.bowler; freeHit = snap.freeHit;
  }
  return {
    ball, undo, score, finished, deliveries,
    get striker() { return striker; }, get nonStriker() { return nonStriker; },
    get freeHit() { return freeHit; }, get bowler() { return bowler; }
  };
}
const dots = (inn, n) => { for (let i = 0; i < n; i += 1) inn.ball(0); };
const match = (a, b, aTeam = "AIY", bTeam = "NTV") => ({
  innings: [
    { battingTeam: aTeam, bowlingTeam: bTeam, deliveries: a.deliveries },
    { battingTeam: bTeam, bowlingTeam: aTeam, deliveries: b.deliveries }
  ]
});

// 1. Chase win by wickets, target reached mid-over
check("test match: chase win mid-over", () => {
  const first = makeInnings();
  [4, 1, 6, 0, 2, 1].forEach((r) => first.ball(r)); // 14 off 1 over
  dots(first, 30);
  assert.equal(first.score().runs, 14); assert.ok(first.finished());
  const chase = makeInnings({ batting: ["C1", "C2", "C3"], target: 15 });
  chase.ball(6); chase.ball(4); chase.ball(0, { wicket: true, type: "Bowled", dismissed: chase.striker });
  chase.ball(4); chase.ball(1);
  assert.equal(chase.score().runs, 15); assert.ok(chase.finished());
  assert.equal(chase.score().legal, 5, "finished mid-over");
  const res = describeResult(match(first, chase));
  assert.equal(res.winner, "NTV"); assert.match(res.desc, /won by 2 wickets/);
});

// 2. Defence win by runs, all overs used
check("test match: defence win by runs", () => {
  const first = makeInnings(); [6, 6, 6, 6, 6, 6].forEach((r) => first.ball(r)); dots(first, 30);
  const chase = makeInnings({ batting: ["C1", "C2", "C3"], target: 37 });
  dots(chase, 36);
  assert.ok(chase.finished());
  const res = describeResult(match(first, chase));
  assert.equal(res.winner, "AIY"); assert.match(res.desc, /won by 36 runs/);
});

// 3. Tie, then super over decides; super over tie again
check("test match: tie then super over", () => {
  const first = makeInnings(); dots(first, 35); first.ball(1);
  const chase = makeInnings({ batting: ["C1", "C2", "C3"], target: 2 });
  dots(chase, 35); chase.ball(1);
  assert.equal(describeResult(match(first, chase)).winner, "tie");
  const so1 = makeInnings({ maxOvers: 1, maxWickets: 2 }); [4, 1, 1, 0, 0, 2].forEach((r) => so1.ball(r));
  const so2 = makeInnings({ batting: ["C1", "C2", "C3"], maxOvers: 1, maxWickets: 2, target: 9 });
  [6, 1, 1, 1].forEach((r) => so2.ball(r));
  assert.ok(so2.finished());
  const res = describeResult(match(so1, so2), { maxOvers: 1, maxWickets: 2 });
  assert.equal(res.winner, "NTV"); assert.match(res.desc, /won by 2 wickets/);
  const soT1 = makeInnings({ maxOvers: 1, maxWickets: 2 }); dots(soT1, 6);
  const soT2 = makeInnings({ batting: ["C1", "C2", "C3"], maxOvers: 1, maxWickets: 2, target: 1 }); dots(soT2, 6);
  assert.equal(describeResult(match(soT1, soT2), { maxOvers: 1, maxWickets: 2 }).winner, "tie");
});

// 4. All out before overs (3 wickets), incl wide+stumped as last wicket
check("test match: all out early", () => {
  const inn = makeInnings();
  inn.ball(4);
  inn.ball(0, { wicket: true, type: "Caught", dismissed: inn.striker, fielder: "B2" });
  inn.ball(0, { wicket: true, type: "Bowled", dismissed: inn.striker });
  inn.ball(0, { wide: true, wicket: true, type: "Stumped", dismissed: inn.striker, fielder: "K" });
  const s = inn.score();
  assert.equal(s.wickets, 3); assert.equal(s.runs, 5); assert.ok(inn.finished());
  assert.equal(fallOfWickets(inn.deliveries).length, 3);
  assert.equal(fallOfWickets(inn.deliveries)[2].score, 5);
});

// 5. Last-ball wide wins the chase; legal ball count unchanged
check("scenario: last-ball wide wins chase", () => {
  const chase = makeInnings({ batting: ["C1", "C2", "C3"], target: 3 });
  chase.ball(2); dots(chase, 34); // 35 legal, need 1 off last
  assert.equal(chase.score().legal, 35);
  chase.ball(0, { wide: true });
  assert.equal(chase.score().runs, 3); assert.equal(chase.score().legal, 35);
  assert.ok(chase.finished(), "target reached on wide");
});

// 6. No-ball -> free hit: only run out; wide on free hit keeps free hit
check("scenario: free hit sequence", () => {
  const inn = makeInnings();
  inn.ball(1, { noBall: true }); // NB+1, total 2
  assert.equal(inn.freeHit, true);
  inn.ball(0, { wide: true }); // wide does not consume free hit
  assert.equal(inn.freeHit, true);
  const before = inn.striker;
  inn.ball(1, { wicket: true, type: "Run Out", dismissed: before, outEnd: "nonStriker", fielder: "B3" });
  assert.equal(inn.freeHit, false);
  assert.equal(inn.score().wickets, 1);
  assert.equal(inn.score().runs, 4); // 2 + 1 wide + 1 completed
});

// 7. Retired hurt (no wicket, not legal, no ball faced) + retired out (wicket)
check("scenario: retired hurt and retired out", () => {
  const inn = makeInnings();
  inn.ball(3);
  const hurt = inn.striker;
  inn.ball(0, { retired: true, retirementType: "Retired Hurt", dismissed: hurt });
  let s = inn.score();
  assert.equal(s.wickets, 0); assert.equal(s.legal, 1); assert.equal(s.retirements, 1);
  inn.ball(0, { retired: true, retirementType: "Retired Out", dismissed: inn.striker });
  s = inn.score();
  assert.equal(s.wickets, 1); assert.equal(s.legal, 1);
});

// 8. Solo / last batter: after 2 wickets one batter remains on strike
check("scenario: solo last batter", () => {
  const inn = makeInnings();
  inn.ball(0, { wicket: true, type: "Bowled", dismissed: inn.striker });
  inn.ball(0, { wicket: true, type: "Bowled", dismissed: inn.striker });
  assert.ok(inn.striker); assert.equal(inn.nonStriker, "");
  inn.ball(1); // solo batter keeps strike regardless of runs
  assert.ok(inn.striker);
});

// 9. Manual adjustment changes result + analytics
check("scenario: manual adjustment", () => {
  const first = makeInnings(); dots(first, 36);
  const chase = makeInnings({ batting: ["C1", "C2", "C3"] }); dots(chase, 36);
  assert.equal(describeResult(match(first, chase)).winner, "tie");
  const res = describeResult(match(first, chase), { manualAdjustments: { AIY: 5 } });
  assert.equal(res.winner, "AIY"); assert.match(res.desc, /won by 5 runs/);
  const adj = computeInnings(first.deliveries, { manualAdjustment: -3 });
  assert.equal(adj.runs, -3);
});

// 10. Undo chain restores score, ends, free hit
check("scenario: undo chain", () => {
  const inn = makeInnings();
  inn.ball(4); inn.ball(1);
  const snap = { runs: inn.score().runs, striker: inn.striker, legal: inn.score().legal };
  inn.ball(2, { noBall: true });
  inn.ball(0, { wicket: true, type: "Run Out", dismissed: inn.striker, outEnd: "striker" });
  inn.undo(); inn.undo();
  assert.equal(inn.score().runs, snap.runs);
  assert.equal(inn.striker, snap.striker);
  assert.equal(inn.score().legal, snap.legal);
  assert.equal(inn.freeHit, false);
});

// 11. Full-innings accounting hand-check: extras, bowler, batter, FoW, analytics
check("scenario: accounting hand-check", () => {
  const inn = makeInnings();
  inn.ball(4);                                   // A1 4
  inn.ball(1, { wide: true });                   // wide+1 = 2 extras, cross
  inn.ball(2, { noBall: true });                 // NB+2 = 3, bat runs to striker
  inn.ball(6);
  inn.ball(1, { wicket: true, type: "Run Out", dismissed: inn.nonStriker, outEnd: "striker", fielder: "B2" });
  inn.ball(0);
  const s = inn.score();
  assert.equal(s.runs, 4 + 2 + 3 + 6 + 1);
  assert.equal(s.extras.wideRuns, 2); assert.equal(s.extras.noBallRuns, 1); assert.equal(s.extras.total, 3);
  assert.equal(s.legal, 4); assert.equal(s.wickets, 1);
  assert.equal(s.bowlers.B1.runs, s.runs); assert.equal(s.bowlers.B1.wickets, 0);
  assert.equal(s.bowlers.B1.wides, 1); assert.equal(s.bowlers.B1.noBalls, 1);
  const a = inningsAnalytics({ deliveries: inn.deliveries, maxOvers: 6 }, 40);
  assert.equal(a.requiredRuns, 40 - s.runs); assert.equal(a.ballsLeft, 32);
  assert.ok(a.requiredRR > 0);
});

// 12. Overs/wickets variants + Firebase object-shaped deliveries
check("scenario: variants and object deliveries", () => {
  const inn = makeInnings({ maxOvers: 2, maxWickets: 2 });
  dots(inn, 12); assert.ok(inn.finished()); assert.equal(inn.score().overs, 2);
  const asObject = Object.fromEntries(inn.deliveries.map((d, i) => [String(i), d]));
  assert.equal(normalizeDeliveries(asObject).length, 12);
  assert.equal(computeInnings(asObject, { maxOvers: 2 }).legal, 12);
  assert.deepEqual(normalizeDeliveries(null), []);
  assert.deepEqual(normalizeDeliveries(undefined), []);
});

// 13. Player stats across match incl fielding
check("scenario: player stats for match", () => {
  const first = makeInnings();
  first.ball(4); first.ball(0, { wicket: true, type: "Caught", dismissed: first.striker, fielder: "B2" });
  dots(first, 34);
  const chase = makeInnings({ batting: ["C1", "C2", "C3"], target: 5 });
  chase.ball(6);
  const state = { teams: { AIY: { players: ["A1", "A2", "A3"] }, NTV: { players: ["B1", "B2", "B3", "C1", "C2", "C3"] } }, innings: match(first, chase).innings, superOvers: [] };
  const stats = playerStatsForMatch(state);
  assert.equal(stats.A1.batting.runs, 4); assert.equal(stats.A1.batting.fours, 1);
  assert.equal(stats.B2.fielding.catches, 1);
  assert.equal(stats.C1.batting.sixes, 1);
});

// 14. Innings break exactly on over end + strike for next over
check("scenario: over-end strike rotation", () => {
  const inn = makeInnings();
  const opener = inn.striker;
  inn.ball(1); // cross
  assert.notEqual(inn.striker, opener);
  dots(inn, 5); // over ends, ends swap back
  assert.equal(inn.striker, opener);
  assert.equal(inn.bowler, "B2");
  assert.deepEqual(inn.score().overRuns, [1]);
});

check("scenario: corrupt deliveries sanitised", () => {
  const c = computeInnings([
    { striker: "A", bowler: "X", runs: 99 },
    { striker: "A", bowler: "X", runs: 2, wide: true, noBall: true },
    { striker: "A", bowler: "X", runs: 4, deadBall: true, wicket: true, dismissed: "A" },
    { striker: "A", bowler: "X", runs: -3 }
  ]);
  assert.equal(c.runs, 6 + 3);
  assert.equal(c.wickets, 0);
  assert.equal(c.legal, 2);
});
check("scenario: describeResult needs two innings", () => {
  assert.equal(describeResult({ innings: [{ battingTeam: "AIY", deliveries: [] }] }).winner, "");
});

console.log(`\n${passed} match scenario tests passed`);
