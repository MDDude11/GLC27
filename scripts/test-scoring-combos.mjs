import assert from "node:assert/strict";
import { computeInnings, nextEnds, deliveryLabel, deliveryDescription, fallOfWickets, inningsFinished } from "../src/engine.js";

const ball = (over = {}) => ({ striker: "A", nonStriker: "B", bowler: "X", runs: 0, wide: false, noBall: false, wicket: false, wicketType: "", dismissed: "", fielder: "", ...over });
let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

// Wide + stumped: 1 run, wicket, bowler credited, no ball faced, not legal
check("wide+stumped", () => {
  const c = computeInnings([ball({ wide: true, wicket: true, wicketType: "Stumped", dismissed: "A", fielder: "K" })]);
  assert.equal(c.runs, 1); assert.equal(c.wickets, 1); assert.equal(c.legal, 0);
  assert.equal(c.bowlers.X.wickets, 1); assert.equal(c.bowlers.X.runs, 1);
  assert.equal(c.batters.A?.balls || 0, 0); assert.equal(c.extras.wideRuns, 1);
  assert.equal(deliveryLabel(ball({ wide: true, wicket: true })), "Wd+W");
});

// Wide + run out, non-striker out, 1 extra wide run (total 2)
check("wide+runout non-striker", () => {
  const d = ball({ wide: true, runs: 1, wicket: true, wicketType: "Run Out", dismissed: "B", fielder: "F" });
  const c = computeInnings([d]);
  assert.equal(c.runs, 2); assert.equal(c.wickets, 1); assert.equal(c.bowlers.X.wickets, 0);
  assert.equal(c.bowlers.X.runs, 2); assert.equal(c.extras.wideRuns, 2);
  const ends = nextEnds({ striker: "A", nonStriker: "B", dismissed: "B", outEnd: "striker", crossings: 1 });
  assert.deepEqual(ends, { striker: "", nonStriker: "A", incomingSlot: "striker" });
});

// Wide 3 total runs (runs=2 additional): crossings 2, ends unchanged
check("wide 3 runs", () => {
  const c = computeInnings([ball({ wide: true, runs: 2 })]);
  assert.equal(c.runs, 3); assert.equal(c.extras.total, 3);
  assert.deepEqual(nextEnds({ striker: "A", nonStriker: "B", crossings: 2 }), { striker: "A", nonStriker: "B", incomingSlot: "" });
  assert.deepEqual(nextEnds({ striker: "A", nonStriker: "B", crossings: 1 }), { striker: "B", nonStriker: "A", incomingSlot: "" });
});

// No-ball + 2 bat runs: total 3, ball faced, bat runs credited
check("no-ball+2", () => {
  const c = computeInnings([ball({ noBall: true, runs: 2 })]);
  assert.equal(c.runs, 3); assert.equal(c.legal, 0); assert.equal(c.batters.A.runs, 2);
  assert.equal(c.batters.A.balls, 1); assert.equal(c.extras.noBallRuns, 1);
  assert.equal(deliveryLabel(ball({ noBall: true, runs: 2 })), "Nb+2");
});

// No-ball + run out, 1 completed: total 2, striker credited 1, bowler no wicket
check("no-ball+runout 1 completed", () => {
  const d = ball({ noBall: true, runs: 1, wicket: true, wicketType: "Run Out", dismissed: "A", fielder: "F" });
  const c = computeInnings([d]);
  assert.equal(c.runs, 2); assert.equal(c.wickets, 1); assert.equal(c.batters.A.runs, 1);
  assert.equal(c.batters.A.balls, 1); assert.equal(c.bowlers.X.wickets, 0); assert.equal(c.bowlers.X.runs, 2);
  assert.equal(deliveryLabel(d), "Nb+1+W");
});

// Run out completed runs + strike ends, striker vs non-striker
check("runout 0/1/3 ends", () => {
  // 0 completed, striker out at striker end
  assert.deepEqual(nextEnds({ striker: "A", nonStriker: "B", dismissed: "A", outEnd: "striker", crossings: 0 }),
    { striker: "", nonStriker: "B", incomingSlot: "striker" });
  // 1 completed, non-striker out at striker end going for 2nd
  assert.deepEqual(nextEnds({ striker: "A", nonStriker: "B", dismissed: "B", outEnd: "striker", crossings: 1 }),
    { striker: "", nonStriker: "A", incomingSlot: "striker" });
  // 3 completed, striker out at non-striker end
  assert.deepEqual(nextEnds({ striker: "A", nonStriker: "B", dismissed: "A", outEnd: "nonStriker", crossings: 3 }),
    { striker: "B", nonStriker: "", incomingSlot: "nonStriker" });
  // 4 completed run out: runs credited, not a boundary
  const c = computeInnings([ball({ runs: 4, wicket: true, wicketType: "Run Out", dismissed: "B" })]);
  assert.equal(c.runs, 4); assert.equal(c.batters.A.runs, 4); assert.equal(c.batters.A.fours, 0);
  assert.equal(deliveryLabel(ball({ runs: 1, wicket: true })), "1+W");
});

// Over-end crossing: wicket last ball flips incoming slot; odd run last ball keeps strike
check("over-end ends", () => {
  assert.deepEqual(nextEnds({ striker: "A", nonStriker: "B", dismissed: "A", outEnd: "striker", crossings: 0, overEnded: true }),
    { striker: "B", nonStriker: "", incomingSlot: "nonStriker" });
  assert.deepEqual(nextEnds({ striker: "A", nonStriker: "B", crossings: 1, overEnded: true }),
    { striker: "A", nonStriker: "B", incomingSlot: "" });
});

// All out / innings end with combo wicket
check("all-out innings end", () => {
  const ds = [
    ball({ wicket: true, wicketType: "Bowled", dismissed: "A" }),
    ball({ striker: "C", wicket: true, wicketType: "Caught", dismissed: "C", fielder: "F" }),
    ball({ striker: "D", wide: true, wicket: true, wicketType: "Stumped", dismissed: "D" })
  ];
  const c = computeInnings(ds, { maxWickets: 3 });
  assert.equal(c.wickets, 3); assert.equal(inningsFinished(c, null, { maxWickets: 3 }), true);
  const fow = fallOfWickets(ds);
  assert.equal(fow.length, 3); assert.equal(fow[2].score, 1); assert.equal(fow[2].wicketNumber, 3);
});

// Undo combo = recompute without last delivery restores prior state
check("undo combo", () => {
  const before = [ball({ runs: 2 }), ball({ runs: 1 })];
  const withCombo = [...before, ball({ noBall: true, runs: 1, wicket: true, wicketType: "Run Out", dismissed: "B" })];
  const a = computeInnings(before), b = computeInnings(withCombo), undone = computeInnings(withCombo.slice(0, -1));
  assert.equal(b.runs, a.runs + 2); assert.equal(b.wickets, 1);
  assert.deepEqual({ runs: undone.runs, wickets: undone.wickets, legal: undone.legal },
    { runs: a.runs, wickets: a.wickets, legal: a.legal });
});

// Descriptions + old records still load (no combo fields)
check("labels/descriptions/legacy", () => {
  assert.match(deliveryDescription(ball({ wide: true, wicket: true, wicketType: "Stumped", dismissed: "A" })), /Wide, stumped — A/);
  assert.match(deliveryDescription(ball({ runs: 2, wicket: true, wicketType: "Run Out", dismissed: "B" })), /2 completed runs/);
  const legacy = computeInnings([{ striker: "A", bowler: "X", runs: 4 }, { striker: "A", bowler: "X", runs: 0, wide: true }]);
  assert.equal(legacy.runs, 5); assert.equal(legacy.batters.A.fours, 1);
});

console.log(`\n${passed} scoring combo tests passed`);
