import { memo, useEffect, useMemo, useRef, useState } from "react";
import { TEAMS } from "./data.js";
import { computeInnings, fallOfWickets, inningsAnalytics, teamStats, deliveryLabel, deliveryDescription } from "./engine.js";
import { ComicTitle, Modal, morphOpen } from "./components.jsx";

const unique = (items) => [...new Set((items || []).filter(Boolean))];
const deliveryList = (value = []) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (!value || typeof value !== "object") return [];
  const entries = Object.entries(value).filter(([, delivery]) => delivery != null);
  if (entries.length > 1 && entries.every(([key]) => /^\d+$/.test(key))) entries.sort(([a], [b]) => Number(a) - Number(b));
  return entries.map(([, delivery]) => delivery);
};

export function WicketCount({ wickets, deliveries, retiredHurt = [], className = "" }) {
  const normalizedDeliveries = deliveryList(deliveries);
  const falls = useMemo(() => fallOfWickets(normalizedDeliveries), [normalizedDeliveries]);
  const [open, setOpen] = useState(false);
  const hurt = unique(retiredHurt);
  if (!falls.length && !hurt.length) return <span className={className}>{wickets}</span>;
  const list = falls.slice().reverse();
  return <span
    className={`wicket-count-wrap ${className}`}
    tabIndex={0}
    aria-label={`${wickets} wickets down. Fall of wickets${hurt.length ? `, ${hurt.join(", ")} retired hurt` : ""}`}
    onMouseEnter={() => setOpen(true)}
    onMouseLeave={() => setOpen(false)}
    onFocus={() => setOpen(true)}
    onBlur={() => setOpen(false)}
  >
    <span className="wicket-count-number">{wickets}</span>
    {hurt.map((name) => <span className="retired-hurt-slot" key={`hurt-${name}`} title={`${name} retired hurt`}><span>H</span><b>{name}</b></span>)}
    {open && <span className="wicket-tip-pop" role="tooltip">
      {hurt.length > 0 && <><span className="wicket-tip-title">RETIRED HURT</span>{hurt.map((name) => <span className="wicket-tip-row" key={`hurt-tip-${name}`}><b>{name}</b><span>H · back after 2 wickets</span></span>)}</>}
      {list.length > 0 && <><span className="wicket-tip-title">FALL OF WICKETS</span>{list.map((f, i) => <span className="wicket-tip-row" key={`fow-${i}-${f.dismissed}`}><b>{f.dismissed}</b><span>{f.wicketType}{f.bowler ? ` · b. ${f.bowler}` : ""}{f.fielder ? ` (${f.fielder})` : ""}</span></span>)}</>}
    </span>}
  </span>;
}

export function TeamBadge({ code, large = false, teams = TEAMS }) {
  const team = teams?.[code] || TEAMS[code];
  if (!team) return null;
  return <div className={`team-badge ${large ? "large" : ""}`} style={{ "--team": team.accent, "--team-paper": team.paper }} role="img" aria-label={team.name}><span aria-hidden="true">{team.code}</span></div>;
}


function resultClass(d) {
  if (d.retired) return "is-retired";
  if (d.wicket) return "is-wicket";
  if (d.noBall) return "is-no-ball";
  if (d.wide) return "is-wide";
  if (d.runs === 4) return "is-four";
  if (d.runs === 6) return "is-six";
  if (d.runs === 0) return "is-dot";
  return "is-run";
}

export const Commentary = memo(function Commentary({ deliveries, limit = null }) {
  const normalizedDeliveries = deliveryList(deliveries);
  if (!normalizedDeliveries.length) return <div className="empty-state">No balls bowled yet.</div>;
  let legalCount = 0;
  const labelled = normalizedDeliveries.map((d) => {
    const legal = !d.wide && !d.noBall && !d.deadBall;
    const overBall = `${Math.floor(legalCount / 6)}.${(legalCount % 6) + (legal ? 1 : 0)}`;
    if (legal) legalCount += 1;
    return { d, overBall };
  });
  const reversed = labelled.slice().reverse();
  const shown = limit ? reversed.slice(0, limit) : reversed;
  return <div className="commentary-list">
    {limit && normalizedDeliveries.length > limit && <div className="commentary-truncated-note">Last {limit} of {normalizedDeliveries.length} balls. Expand for the rest.</div>}
    {shown.map(({ d, overBall }, index) => <div className={`commentary-row ${resultClass(d)}`} key={`commentary-${index}-${d.striker || "batter"}-${d.bowler || "bowler"}-${d.wicketType || d.retirementType || "run"}`}>
      <span className="ball-mark" aria-label={deliveryDescription(d)}>{deliveryLabel(d)}</span>
      <div><b>{overBall} · {d.wicket && d.dismissed && d.dismissed !== d.striker ? d.dismissed : (d.striker || "—")}</b><span>{deliveryDescription(d)}</span></div>
      <small>{d.bowler || "—"}</small>
    </div>)}
  </div>;
});

export const Scorecard = memo(function Scorecard({ innings = [], superOvers = [], manualAdjustments = null, teams = TEAMS }) {
  const renderStage = (stageInnings, label, keyPrefix, adjustments = {}) => <>
    <div className="scorecard-stage-heading"><span>{label}</span></div>
    {stageInnings.map((inn, inningsIndex) => {
      const adjustment = Number(adjustments?.[inn.battingTeam]) || 0;
      const c = computeInnings(inn.deliveries, { manualAdjustment: adjustment });
      return <div className="scorecard-innings" key={`${keyPrefix}-${inn.battingTeam}-${inningsIndex}`}>
        <div className="scorecard-title"><b>{teams?.[inn.battingTeam]?.name || inn.battingTeam}</b><strong>{c.runs}/{c.wickets}</strong><span>{c.overs}.{c.balls} ov</span></div>
        <div className="scorecard-table">
          <div className="table-head"><span>Batter</span><span>R</span><span>B</span><span>4s</span><span>6s</span></div>
          {Object.entries(c.batters).map(([name, p]) => <div className="table-row" key={`${keyPrefix}-${inn.battingTeam}-bat-${name}`}><span>{name}{!p.out && !p.retired ? "*" : ""}{p.out || p.retired ? <small> · {p.dismissal}</small> : ""}</span><b>{p.runs}</b><span>{p.balls}</span><span>{p.fours}</span><span>{p.sixes}</span></div>)}
          {(() => { const roster = teams?.[inn.battingTeam]?.players || []; const dnb = roster.filter((n) => !c.batters[n]); return dnb.length ? <div className="table-row dnb-row"><span>Did not bat</span><span>{dnb.join(", ")}</span><span /><span /><span /></div> : null; })()}
          {adjustment !== 0 && <div className="table-row extras-row"><span>Manual adjustment</span><b>{adjustment > 0 ? `+${adjustment}` : adjustment}</b><span /><span /><span /></div>}
          {fallOfWickets(inn.deliveries).length > 0 && <div className="fow-line">FoW: {fallOfWickets(inn.deliveries).map((f) => `${f.wicketNumber}-${f.score} (${f.dismissed}, ${f.overBall})`).join(" · ")}</div>}
          <div className="table-row extras-row"><span>Extras</span><b>{c.extras?.total || 0}</b><span>{c.extras?.wideRuns ? `wd ${c.extras.wideRuns}` : ""}{c.extras?.wideRuns && c.extras?.noBallRuns ? " · " : ""}{c.extras?.noBallRuns ? `nb ${c.extras.noBallRuns}` : ""}</span><span /><span /></div>
          <div className="table-head bowling-head"><span>Bowler</span><span>OV</span><span>R</span><span>W</span><span>ER</span></div>
          {Object.entries(c.bowlers).map(([name, p]) => <div className="table-row" key={`${keyPrefix}-${inn.battingTeam}-bowl-${name}`}><span>{name}</span><span>{Math.floor(p.balls / 6)}.{p.balls % 6}</span><b>{p.runs}</b><span>{p.wickets}</span><span>{p.balls ? (p.runs / (p.balls / 6)).toFixed(1) : "—"}</span></div>)}
        </div>
      </div>;
    })}
  </>;
  if (!innings.length && !superOvers.length) return <div className="empty-state">No innings yet.</div>;
  return <div className="scorecard-list">
    {innings.length > 0 && renderStage(innings, "MAIN MATCH", "main", manualAdjustments?.main || {})}
    {superOvers.map((stage, index) => renderStage(stage.innings || [], `SUPER OVER ${index + 1}`, `super-${index + 1}`, manualAdjustments?.superOvers?.[index] || stage?.manualAdjustments || {}))}
  </div>;
});
export const PlayerStats = memo(function PlayerStats({ state, teamCodes, teams = TEAMS, mode = "viewer", statusText = "LIVE", live = null }) {
  const groups = useMemo(() => teamCodes.map((code) => ({ code, batting: teamStats(state, code, "batting", teams), bowling: teamStats(state, code, "bowling", teams) })), [state, teamCodes, teams]);
  return <section className={`player-stats-section ${mode === "scorer" ? "scorer-stats-section" : "viewer-stats-section"}`}>
    <div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">Every player</ComicTitle></div><span className="format-stamp">{statusText}</span></div>
    <div className="player-stats-groups">
      {groups.map(({ code, batting, bowling }) => <article className="player-stats-group" key={`stats-group-${code}`}>
        <header><TeamBadge code={code} teams={teams} /><b>{teams?.[code]?.name || code}</b></header>
        <div className="player-stats-grid">
          {(teams?.[code]?.players || TEAMS[code]?.players || []).map((name) => {
            const b = batting[name], bo = bowling[name];
            const sr = b.balls ? ((b.runs / b.balls) * 100).toFixed(2) : "—";
            const econ = bo.legalBalls ? (bo.runsConceded / (bo.legalBalls / 6)).toFixed(2) : "—";
            const overs = `${Math.floor(bo.legalBalls / 6)}.${bo.legalBalls % 6}`;
            const liveNow = live || state.live || {};
            const battingCode = (state.innings || []).at(-1)?.battingTeam;
            const role = b.dismissed ? (b.retired ? "RETIRED" : "OUT") : liveNow.striker === name ? "STRIKER" : liveNow.nonStriker === name ? "NON-STRIKER" : liveNow.bowler === name ? "BOWLER" : code === battingCode ? (b.balls ? "BATTING" : "YET TO BAT") : "FIELDING";
            return <div className="player-stat-card" key={`player-stat-${code}-${name}`}><div className="player-stat-name"><b>{name}</b><span>{role}</span></div><div className="stat-cluster"><div><small>BAT</small><strong>{b.runs}</strong><span>{b.balls} B · SR {sr}</span></div><div><small>BOWL</small><strong>{bo.wickets}</strong><span>{overs} OV · {bo.runsConceded} R · ECON {econ}</span></div></div>{mode === "scorer" && <div className="scorer-extra">{b.fours} × 4 · {b.sixes} × 6 · {bo.wides} WD · {bo.noBalls} NB</div>}</div>;
          })}
        </div>
      </article>)}
    </div>
  </section>;
});

const modalStack = [];
function linePath(points, width, height, padding = 14) {
  if (!points.length) return "";
  const max = Math.max(1, ...points.map((p) => p.y));
  const min = Math.min(0, ...points.map((p) => p.y));
  const xStep = points.length === 1 ? 0 : (width - padding * 2) / (points.length - 1);
  return points.map((p, i) => {
    const x = padding + i * xStep;
    const y = height - padding - ((p.y - min) / Math.max(1, max - min)) * (height - padding * 2);
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
}

function MiniLine({ points, label, accent = "var(--blue)" }) {
  const path = linePath(points, 520, 220, 20);
  return <div className="analytics-chart"><div className="chart-caption"><span>{label}</span><i /></div><svg viewBox="0 0 520 220" preserveAspectRatio="none" role="img" aria-label={label}><path d="M20 180 H500" className="chart-axis" /><path d={path} className="chart-line" style={{ stroke: accent }} /><circle cx="500" cy="180" r="0" /></svg></div>;
}

function Manhattan({ overRuns }) {
  const max = Math.max(1, ...overRuns);
  return <div className="analytics-chart manhattan-chart" role="img" aria-label={`Runs by over: ${overRuns.join(", ")}`}><div className="chart-caption" aria-hidden="true"><span>MANHATTAN</span><i /></div><div className="bar-row" aria-hidden="true">{overRuns.map((v, i) => <div className="chart-bar-wrap" key={`over-bar-${i}`}><div className="chart-bar" style={{ height: `${Math.max(5, (v / max) * 100)}%` }}><b>{v}</b></div><small>{i + 1}</small></div>)}</div></div>;
}

export function DetailedStatsModal({ innings = [], onClose, origin = null, morphName = "", manualAdjustments = null, teams = TEAMS }) {
  const [analysisIndex, setAnalysisIndex] = useState(Math.max(0, innings.length - 1));
  const inn = innings[analysisIndex];
  const first = innings[0] ? computeInnings(innings[0].deliveries, { manualAdjustment: Number(manualAdjustments?.main?.[innings[0].battingTeam]) || 0 }) : null;
  const target = analysisIndex === 1 && innings.length > 1 && first ? first.runs + 1 : null;
  const analytics = inn ? inningsAnalytics(inn, target, { manualAdjustment: Number(manualAdjustments?.main?.[inn.battingTeam]) || 0 }) : null;
  const c = analytics?.score;
  const rrPoints = c?.cumulative?.map((p) => ({ y: p.runs })) || [];
  const runRatePoints = c?.overRuns?.map((runs, i) => ({ y: runs / 6, label: i + 1 })) || [];
  return <Modal origin={origin} onClose={onClose} className="detailed-stats-modal" ariaLabel="Match stats" morphName={morphName}>
    <div className="modal-heading"><div><ComicTitle as="h2">Match stats</ComicTitle></div><button type="button" className="modal-close-button close-button" aria-label="Close match stats" onClick={onClose}>Close <span aria-hidden="true">×</span></button></div>
    <div className="modal-scroll-content analysis-scroll">
    {innings.length > 1 && <div className="analysis-tabs">{innings.map((x, i) => <button type="button" key={`analysis-tab-${i}`} className={analysisIndex === i ? "active" : ""} aria-pressed={analysisIndex === i} onClick={() => setAnalysisIndex(i)}>{teams?.[x.battingTeam]?.name || x.battingTeam} INNINGS</button>)}</div>}
    {analytics && <>
      <div className="headline-metrics"><article><span>CRR</span><strong>{analytics.currentRR.toFixed(2)}</strong><small>runs per over</small></article><article><span>RRR</span><strong>{analytics.requiredRR == null ? "—" : analytics.requiredRR.toFixed(2)}</strong><small>{analytics.requiredRuns == null ? "batting first" : `${analytics.requiredRuns} runs to win`}</small></article><article><span>BALLS LEFT</span><strong>{analytics.ballsLeft}</strong><small>legal balls</small></article></div>
      <section className="analytics-grid-full"><MiniLine points={rrPoints} label="WORM" accent="var(--blue)" /><Manhattan overRuns={c.overRuns || []} /><MiniLine points={runRatePoints} label="RUN RATE BY OVER" accent="var(--purple)" /></section>
      <section className="future-rr-panel"><div className="section-title"><div><h3>What if they keep scoring?</h3></div></div><div className="future-rr-grid">{analytics.futureRates.map((item) => <article key={`future-rr-${item.rate}`}><strong>{item.rate.toFixed(0)}</strong><span>RPO</span><b>{item.projectedRuns}</b><small>{item.chaseFinish == null ? (target == null ? "projected total" : "falls short") : `gets there in ~${item.chaseFinish} balls`}</small></article>)}</div></section>
    </>}
    </div>
  </Modal>;
}

export function ScorecardModal({ innings = [], superOvers = [], onClose, origin = null, morphName = "", manualAdjustments = null, teams = TEAMS }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsOrigin, setDetailsOrigin] = useState(null);
  return <Modal origin={origin} onClose={onClose} className="scorecard-modal" ariaLabel="Scorecard" morphName={morphName}>
    <div className="modal-heading"><div><ComicTitle as="h2">Scorecard</ComicTitle></div><button type="button" className="modal-close-button close-button" aria-label="Close scorecard" onClick={onClose}>Close <span aria-hidden="true">×</span></button></div>
    <Scorecard innings={innings} superOvers={superOvers} manualAdjustments={manualAdjustments} teams={teams} />
    <button type="button" className="comic-button stats-family modal-details-button" onClick={(e) => morphOpen(e, "detailed-stats-morph", () => { setDetailsOrigin({ x: e.clientX, y: e.clientY }); setDetailsOpen(true); })}>Match stats <span aria-hidden="true">↗</span></button>
    {detailsOpen && <DetailedStatsModal innings={innings} origin={detailsOrigin} onClose={() => setDetailsOpen(false)} morphName="detailed-stats-morph" manualAdjustments={manualAdjustments} teams={teams} />}
  </Modal>;
}


