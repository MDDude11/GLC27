import { useEffect, useState } from "react";
import { MATCHES, MAX_OVERS, MAX_WICKETS, SUPER_OVER_MAX_OVERS, SUPER_OVER_MAX_WICKETS, scorerPath, TEAMS, sitePath, loadSettings, isStandalonePWA, isAndroid } from "./data.js";
import { computeInnings, activeBatters, currentBowler, repairLiveForTeams, deliveryLabel, normalizeList } from "./engine.js";
import { getMatch, resolveMatchFixture } from "./store.js";
import { subscribeFirebaseMatch } from "./firebase.js";
import { SiteFrame, ComicTitle, Modal } from "./components.jsx";
import { TeamBadge, Commentary, PlayerStats, ScorecardModal, WicketCount } from "./match-components.jsx";

const originFromEvent = (event) => {
  const r = event?.currentTarget?.getBoundingClientRect?.();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
};
const currentOverDeliveries = (deliveries = []) => {
  let legalCount = 0;
  let current = [];
  let lastComplete = [];
  for (const delivery of deliveries) {
    current.push(delivery);
    if (!delivery.wide && !delivery.noBall && !delivery.retired && !delivery.deadBall) {
      legalCount += 1;
      if (legalCount % 6 === 0) {
        lastComplete = current;
        current = [];
      }
    }
  }
  return current.length ? current : lastComplete;
};
const deliveryResultLabel = deliveryLabel;
const deliveryResultClass = (delivery) => {
  if (delivery?.retired) return "is-retired";
  if (delivery?.wicket) return "is-wicket";
  if (delivery?.wide || delivery?.noBall) return "is-extra";
  return [4, 6].includes(Number(delivery?.runs) || 0) ? "is-boundary" : "";
};
const deliveryList = (value = []) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (!value || typeof value !== "object") return [];
  const entries = Object.entries(value).filter(([, d]) => d != null);
  if (entries.length > 1 && entries.every(([key]) => /^\d+$/.test(key))) entries.sort(([a], [b]) => Number(a) - Number(b));
  return entries.map(([, d]) => d);
};
const normalise = (match, fallback = {}) => ({
  ...fallback,
  ...(match || {}),
  manualAdjustments: { main: {}, superOvers: [], ...(fallback?.manualAdjustments || {}), ...(match?.manualAdjustments || {}), main: { ...(fallback?.manualAdjustments?.main || {}), ...(match?.manualAdjustments?.main || {}) }, superOvers: Array.isArray(match?.manualAdjustments?.superOvers) ? match.manualAdjustments.superOvers.map((entry) => ({ ...(entry || {}) })) : (Array.isArray(fallback?.manualAdjustments?.superOvers) ? fallback.manualAdjustments.superOvers : []) },
  innings: normalizeList(match?.innings).map((inn) => ({ ...inn, deliveries: deliveryList(inn?.deliveries) })),
  superOvers: normalizeList(match?.superOvers).map((stage, index) => repairLiveForTeams({ ...stage, index: index + 1, innings: normalizeList(stage?.innings).map((inn) => ({ ...inn, deliveries: deliveryList(inn?.deliveries) })), live: { retiredHurt: [], ...(stage?.live || {}) } }, match?.teams || TEAMS)),
  live: { striker: "", nonStriker: "", bowler: "", previousBowler: "", freeHit: false, retiredHurt: [], ...(match?.live || {}) }
});

export default function ViewerPage({ matchId }) {
  const [fixture, setFixture] = useState(() => MATCHES[matchId] || null);
  const [loading, setLoading] = useState(!MATCHES[matchId]);
  const [state, setState] = useState(() => normalise(getMatch(matchId), { status: "upcoming" }));
  const [scorecardOpen, setScorecardOpen] = useState(false);
  const [scorecardOrigin, setScorecardOrigin] = useState(null);
  const [commentaryOpen, setCommentaryOpen] = useState(false);
  const [commentaryOrigin, setCommentaryOrigin] = useState(null);
  const [appSettings, setAppSettings] = useState(() => loadSettings());
  const [lastUpdated, setLastUpdated] = useState(null);
  const [connectionLost, setConnectionLost] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [shared, setShared] = useState(false);
  useEffect(() => { try { localStorage.setItem("glt_last_match_id", matchId); } catch {} }, [matchId]);
  const canPinLive = isStandalonePWA() && isAndroid() && appSettings.notifications && appSettings.pinLiveScores;
  const [pinLive, setPinLive] = useState(() => canPinLive && localStorage.getItem(`glt_pinned_match_${matchId}`) === "1");
  useEffect(() => { const onSettings = (event) => setAppSettings(event.detail || loadSettings()); window.addEventListener("glt-settings-updated", onSettings); return () => window.removeEventListener("glt-settings-updated", onSettings); }, []);
  useEffect(() => { if (!canPinLive && pinLive) { setPinLive(false); localStorage.removeItem(`glt_pinned_match_${matchId}`); } }, [canPinLive, pinLive, matchId]);

  useEffect(() => {
    let active = true;
    if (MATCHES[matchId]) {
      setFixture(MATCHES[matchId]);
      setState(normalise(getMatch(matchId), MATCHES[matchId]));
      setLoading(false);
      return () => { active = false; };
    }
    void resolveMatchFixture(matchId).then((resolved) => {
      if (!active) return;
      setFixture(resolved);
      setState(normalise(resolved || getMatch(matchId)));
      setLoading(false);
    }).catch(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [matchId]);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    void subscribeFirebaseMatch(matchId, (remote) => {
      if (!active) return;
      if (!remote) { if (!MATCHES[matchId]) setCleared(true); return; }
      setCleared(false); setConnectionLost(false); setLastUpdated(new Date());
      const nextFixture = { ...remote, id: remote.id || matchId, label: remote.label || remote.id || matchId, t1: remote.t1 || remote.innings?.[0]?.battingTeam || "A", t2: remote.t2 || remote.innings?.[0]?.bowlingTeam || "B", date: remote.date || "TBD", time: remote.time || "", teams: remote.teams || {} };
      setFixture((current) => ({ ...(current || {}), ...nextFixture, teams: nextFixture.teams && Object.keys(nextFixture.teams).length ? nextFixture.teams : current?.teams }));
      setState(normalise(remote, nextFixture));
      setLoading(false);
    }, (error) => { console.warn(`Live viewer subscription failed for ${matchId}.`, error); if (active) setConnectionLost(true); }).then((fn) => { if (active && typeof fn === "function") unsubscribe = fn; });
    return () => { active = false; unsubscribe?.(); };
  }, [matchId]);

  const innings = normalizeList(state.innings);
  const superOvers = normalizeList(state.superOvers);
  const latestStage = superOvers.at(-1);
  const inSuper = Boolean(latestStage && normalizeList(latestStage.innings).length);
  const activeInnings = inSuper ? normalizeList(latestStage.innings) : innings;
  const activeLive = inSuper ? (latestStage.live || {}) : (state.live || {});
  const activeMaxOvers = inSuper ? SUPER_OVER_MAX_OVERS : MAX_OVERS;
  const activeAdjustments = inSuper ? (latestStage.manualAdjustments || state.manualAdjustments?.superOvers?.[superOvers.length - 1] || {}) : (state.manualAdjustments?.main || {});
  const mainAdjustments = state.manualAdjustments?.main || {};
  const current = activeInnings.at(-1);
  const score = current ? computeInnings(current.deliveries || [], { maxOvers: activeMaxOvers, manualAdjustment: Number(activeAdjustments[current.battingTeam]) || 0 }) : null;
  const first = activeInnings[0] ? computeInnings(activeInnings[0].deliveries || [], { maxOvers: activeMaxOvers, manualAdjustment: Number(activeAdjustments[activeInnings[0].battingTeam]) || 0 }) : null;
  const activeStatus = inSuper ? (latestStage.status || "live") : state.status;
  const target = first && (activeInnings.length > 1 || activeStatus === "innings2" || activeStatus === "completed") ? first.runs + 1 : null;
  const rr = score?.legal ? (score.runs / (score.legal / 6)).toFixed(2) : "0.00";
  const requiredRuns = target != null && score && activeInnings.length > 1 ? Math.max(0, target - score.runs) : (target != null ? target : null);
  const ballsLeft = score ? Math.max(0, activeMaxOvers * 6 - score.legal) : 0;
  const displayOver = score && score.balls === 0 && score.overs > 0 ? score.overs : (score?.overs || 0) + 1;
  const reqRR = requiredRuns != null && ballsLeft && activeInnings.length > 1 ? (requiredRuns / (ballsLeft / 6)).toFixed(2) : "—";
  const viewerTeams = (fixture?.teams && Object.keys(fixture.teams).length ? fixture.teams : null) || (state.teams && Object.keys(state.teams).length ? state.teams : TEAMS);
  const team1 = fixture?.t1 || innings[0]?.battingTeam || Object.keys(viewerTeams)[0] || "A";
  const team2 = fixture?.t2 || innings[0]?.bowlingTeam || Object.keys(viewerTeams)[1] || "B";
  const teamName = (code) => viewerTeams?.[code]?.name || code;
  const resultText = (result) => !result ? "" : result.winner === "tie" ? "Match tied" : result.winner ? `${teamName(result.winner)} won${result.desc?.includes(" by ") ? ` by ${result.desc.split(" by ")[1]}` : ""}` : (result.desc || "");
  const statusText = state.finalResult?.winner ? `${teamName(state.finalResult.winner)} WINS` : inSuper && activeStatus !== "completed" ? `SUPER OVER ${superOvers.length} LIVE` : state.status === "upcoming" ? "NOT STARTED" : activeStatus === "innings2" ? "INNINGS BREAK" : state.status === "completed" ? "COMPLETED" : "LIVE";
  const headline = state.finalResult?.winner ? `${teamName(state.finalResult.winner)} wins` : state.status === "completed" && !inSuper ? (state.result?.winner === "tie" ? "Match tied" : state.result?.winner ? `${teamName(state.result.winner)} wins` : `${teamName(team1)} vs ${teamName(team2)}`) : `${teamName(team1)} vs ${teamName(team2)}`;
  const latestStageResult = latestStage?.result || (latestStage?.innings?.length >= 2 ? { winner: computeInnings(latestStage.innings[1].deliveries, { maxOvers: SUPER_OVER_MAX_OVERS, maxWickets: SUPER_OVER_MAX_WICKETS, manualAdjustment: Number(latestStage.manualAdjustments?.[latestStage.innings[1].battingTeam]) || 0 }).runs === computeInnings(latestStage.innings[0].deliveries, { maxOvers: SUPER_OVER_MAX_OVERS, maxWickets: SUPER_OVER_MAX_WICKETS, manualAdjustment: Number(latestStage.manualAdjustments?.[latestStage.innings[0].battingTeam]) || 0 }).runs ? "tie" : "" } : null);
  const canBeginSuper = (state.result?.winner === "tie" && !superOvers.length) || latestStageResult?.winner === "tie";
  const nextSuper = superOvers.length + 1;
  const activeState = { ...state, innings: activeInnings, live: activeLive };
  const battingName = current ? teamName(current.battingTeam) : "";
  const chaseLine = target != null && activeInnings.length > 1 && activeStatus === "live" && requiredRuns > 0
    ? `${battingName} need ${requiredRuns} off ${ballsLeft} ball${ballsLeft === 1 ? "" : "s"} · ${(inSuper ? SUPER_OVER_MAX_WICKETS : MAX_WICKETS) - (score?.wickets || 0)} wicket${(inSuper ? SUPER_OVER_MAX_WICKETS : MAX_WICKETS) - (score?.wickets || 0) === 1 ? "" : "s"} left`
    : activeStatus === "innings2" && target != null ? `Target ${target}` : "";
  const shareMatch = async () => {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ title: `GLC27 — ${headline}`, url }); else await navigator.clipboard.writeText(url); setShared(true); }
    catch {}
  };

  useEffect(() => {
    if (!pinLive || !canPinLive || !state) return;
    const send = async () => {
      try {
        const registration = await navigator.serviceWorker?.ready;
        registration?.active?.postMessage({ type: "LIVE_SCORE", matchId, title: `GLC27 — ${fixture?.label || matchId}`, body: score ? `${battingName || teamName(team1)} ${score.runs}/${score.wickets} (${score.overs}.${score.balls})${target ? ` · target ${target}` : ""}` : "Match not started", icon: sitePath("/assets/glc27-favicon.png") });
      } catch {}
    };
    void send();
  }, [pinLive, canPinLive, matchId, fixture, score?.runs, score?.wickets, score?.overs, score?.balls, team1, team2]);

  const togglePinLive = async () => {
    if (!canPinLive) return;
    try {
      const permission = (typeof Notification !== "undefined" && Notification.permission === "granted") ? "granted" : (typeof Notification !== "undefined" ? await Notification.requestPermission() : "denied");
      if (permission !== "granted") return;
      const next = !pinLive;
      setPinLive(next);
      localStorage.setItem(`glt_pinned_match_${matchId}`, next ? "1" : "0");
      const registration = await navigator.serviceWorker?.ready;
      registration?.active?.postMessage(next ? { type: "LIVE_SCORE", matchId, title: `GLC27 — ${fixture?.label || matchId}`, body: score ? `${battingName || teamName(team1)} ${score.runs}/${score.wickets} (${score.overs}.${score.balls})${target ? ` · target ${target}` : ""}` : "Match not started", icon: sitePath("/assets/glc27-favicon.png") } : { type: "LIVE_SCORE_CLEAR", matchId });
    } catch {}
  };

  if (cleared && !innings.length) return <NotFound />;
  if (loading) return <SiteFrame active="matches"><main className="section-wrap page-section"><section className="future-note comic-panel paper-panel"><ComicTitle as="h2">Loading match…</ComicTitle></section></main></SiteFrame>;
  if (!fixture) return <NotFound />;

  return <SiteFrame active="matches"><main className="section-wrap page-section viewer-page match-experience-page">
    <div className="page-heading"><div><p className="eyebrow">{fixture.label}</p><ComicTitle>{headline}</ComicTitle></div><div className="viewer-heading-actions"><span className="format-stamp">{fixture.date || "TBD"}{fixture.time ? ` / ${fixture.time}` : ""}</span><button type="button" className="pin-live-button" onClick={shareMatch}>{shared ? "LINK COPIED" : "SHARE"}</button>{connectionLost && <span className="format-stamp">Connection lost{lastUpdated ? ` · last score ${lastUpdated.toLocaleTimeString()}` : ""}</span>}{canPinLive && <button type="button" className={`pin-live-button ${pinLive ? "is-pinned" : ""}`} onClick={togglePinLive} aria-pressed={pinLive} title={pinLive ? "Stop live score notification" : "Pin live score"}><span aria-hidden="true">⌖</span> {pinLive ? "PINNED" : "PIN LIVE"}</button>}</div></div>
    <section className="match-view-hero comic-panel dark-panel"><div className="viewer-team"><TeamBadge code={team1} large teams={viewerTeams} /><b>{viewerTeams?.[team1]?.name || team1}</b></div><div className="viewer-score"><span className={`score-state state-${activeStatus}`}>{statusText}</span><strong>{score ? <>{score.runs}/<WicketCount wickets={score.wickets} deliveries={current?.deliveries || []} retiredHurt={activeLive.retiredHurt || []} /></> : "—"}</strong><span>{score ? `${battingName} batting · ${score.overs}.${score.balls} / ${activeMaxOvers} overs${activeLive.freeHit ? " · FREE HIT" : ""}` : "3V3 / 6 OV / 3 WKTS"}</span>{activeInnings.length > 1 && first && <span>{teamName(activeInnings[0].battingTeam)} {first.runs}/{first.wickets} · target {target}</span>}</div><div className="viewer-team"><TeamBadge code={team2} large teams={viewerTeams} /><b>{viewerTeams?.[team2]?.name || team2}</b></div></section>

    {score ? <>
      {chaseLine && <p className="chase-line">{chaseLine}</p>}<section className="viewer-stats-grid"><Stat label="RUN RATE" value={rr} note="this innings" /><Stat label="REQUIRED RUNS" value={requiredRuns == null ? "—" : requiredRuns} note={target ? `target ${target}` : "no target yet"} /><Stat label="REQ. RUN RATE" value={reqRR} note={target ? `${ballsLeft} balls left` : "no chase yet"} /><Stat label="STATUS" value={statusText} note={state.finalResult?.winner ? resultText(state.finalResult) : resultText(inSuper ? latestStage?.result : state.result) || `${score.overs}.${score.balls} / ${activeMaxOvers} overs`} /></section>
      <section className="viewer-live-grid"><article className="comic-panel paper-panel viewer-card"><div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">At the crease</ComicTitle></div></div><div className="viewer-players">{activeBatters(activeState).length ? activeBatters(activeState).map(([name, p], index) => <div className="viewer-player" key={`${name}-${index}`}><span className="role-tag">{name === activeLive.striker ? "STRIKER" : "NON-STRIKER"}</span><b>{name}</b><strong>{p.runs}<small> ({p.balls})</small></strong><span>{p.fours} fours · {p.sixes} sixes</span></div>) : <div className="empty-state">Nobody at the crease yet.</div>}</div></article><article className="comic-panel paper-panel viewer-card"><div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">Bowling</ComicTitle></div></div>{currentBowler(activeState) ? <div className="bowler-feature"><span className="role-tag">BOWLER</span><b>{currentBowler(activeState)[0]}</b><strong>{Math.floor(currentBowler(activeState)[1].balls / 6)}.{currentBowler(activeState)[1].balls % 6} <small>OV</small></strong><span>{currentBowler(activeState)[1].runs} runs · {currentBowler(activeState)[1].wickets} wickets</span></div> : <div className="empty-state">No bowler yet.</div>}</article></section>
      <section className="comic-panel dark-panel"><div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">This over</ComicTitle></div></div><div className="ball-results-strip" role="list" aria-label={`Balls in over ${displayOver}`}><span className="over-chip">OVER {displayOver}</span>{currentOverDeliveries(current?.deliveries || []).map((delivery, index) => <span key={`viewer-ball-result-${index}`} role="listitem" className={`ball-result-dot ${deliveryResultClass(delivery)}`}>{deliveryResultLabel(delivery)}</span>)}{!currentOverDeliveries(current?.deliveries || []).length && <span className="ball-result-empty">No balls yet</span>}</div></section>
      <PlayerStats state={activeState} teamCodes={[team1, team2]} teams={viewerTeams} mode="viewer" statusText={statusText} live={activeLive} />
      <section className="viewer-columns"><article className="comic-panel dark-panel"><div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">Commentary</ComicTitle></div><button type="button" className="expand-button viewer-family" aria-label="Expand commentary" onClick={(e) => { setCommentaryOrigin(originFromEvent(e)); setCommentaryOpen(true); }}>Expand <span aria-hidden="true">↗</span></button></div><Commentary deliveries={current?.deliveries || []} limit={6} /><div className="compact-secondary-row"><span className="compact-secondary-row__title">COMMENTARY</span><button type="button" className="expand-button viewer-family" aria-label="Expand commentary" onClick={() => setCommentaryOpen(true)}>Expand <span aria-hidden="true">↗</span></button></div></article><article className="comic-panel paper-panel"><div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">Scorecard</ComicTitle></div><button type="button" className="expand-button scorecard-family" aria-label="Open scorecard" onClick={(e) => { setScorecardOrigin(originFromEvent(e)); setScorecardOpen(true); }}>Open <span aria-hidden="true">↗</span></button></div><div className="scorecard-preview">{activeInnings.map((inn, i) => { const c = computeInnings(inn.deliveries || [], { manualAdjustment: Number(activeAdjustments[inn.battingTeam]) || 0 }); return <p key={`preview-${i}`}><b>{teamName(inn.battingTeam)}</b> {c.runs}/{c.wickets} <span>({c.overs}.{c.balls} ov)</span></p>; })}</div><div className="compact-secondary-row"><span className="compact-secondary-row__title">SCORECARD</span><button type="button" className="expand-button scorecard-family" aria-label="Open scorecard" onClick={() => setScorecardOpen(true)}>Open <span aria-hidden="true">↗</span></button></div></article></section>
    </> : <section className="future-note comic-panel paper-panel"><ComicTitle as="h2">Not started yet.</ComicTitle><p>Scores show up here once play begins.</p><a className="comic-button primary" href={scorerPath(matchId)}>Open scorer <span aria-hidden="true">→</span></a></section>}

    {(innings.length || superOvers.length) > 0 && <section className="comic-panel paper-panel progression-panel"><div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">Main match + Super Overs</ComicTitle></div></div><div className="super-over-timeline"><StageBlock label="MAIN MATCH" innings={innings} teams={viewerTeams} maxOvers={MAX_OVERS} maxWickets={MAX_WICKETS} result={state.result} manualAdjustments={mainAdjustments} />{superOvers.map((stage, index) => <StageBlock key={`viewer-super-${index}`} label={`SUPER OVER ${index + 1}`} innings={stage.innings || []} teams={viewerTeams} maxOvers={SUPER_OVER_MAX_OVERS} maxWickets={SUPER_OVER_MAX_WICKETS} result={stage.result} manualAdjustments={stage.manualAdjustments || state.manualAdjustments?.superOvers?.[index] || {}} />)}</div>{canBeginSuper && <div className="result-actions"><a className="comic-button primary super-over-button" href={scorerPath(matchId, nextSuper)}>BEGIN SUPER OVER{nextSuper > 1 ? ` ${nextSuper}` : ""} ↗</a><button type="button" className="central-scorecard-button" onClick={(e) => { setScorecardOrigin(originFromEvent(e)); setScorecardOpen(true); }}>VIEW SCORECARD <span aria-hidden="true">↗</span></button></div>}</section>}

    <div className="viewer-footer-actions"><a className="comic-button tertiary" href={sitePath("/glc27")}>← Back to GLC27</a><a className="comic-button secondary" href={scorerPath(matchId)}>Open scorer <span aria-hidden="true">↗</span></a></div>
    {commentaryOpen && <Modal origin={commentaryOrigin} onClose={() => setCommentaryOpen(false)} className="commentary-modal dark-panel" ariaLabel="Commentary"><div className="modal-heading"><div><ComicTitle as="h2">Commentary</ComicTitle></div><button type="button" className="expand-button close-button" aria-label="Close commentary" onClick={() => setCommentaryOpen(false)}>Close <span aria-hidden="true">×</span></button></div><div className="modal-scroll-content commentary-modal-scroll"><Commentary deliveries={current?.deliveries || []} /></div></Modal>}
    {scorecardOpen && <ScorecardModal innings={innings} superOvers={superOvers} origin={scorecardOrigin} onClose={() => setScorecardOpen(false)} manualAdjustments={state.manualAdjustments || { main: {}, superOvers: [] }} teams={viewerTeams} />}
  </main></SiteFrame>;
}

function StageBlock({ label, innings, teams, maxOvers, maxWickets, result, manualAdjustments = {} }) {
  return <div className="super-over-stage"><div className="super-over-stage__label">{label}</div><div className="result-scores">{innings.map((inn, index) => { const c = computeInnings(deliveryList(inn.deliveries), { maxOvers, maxWickets, manualAdjustment: Number(manualAdjustments?.[inn.battingTeam]) || 0 }); return <div key={`${label}-${index}`}><TeamBadge code={inn.battingTeam} teams={teams} /><strong>{c.runs}/{c.wickets}</strong><span>({c.overs}.{c.balls})</span></div>; })}</div>{result?.winner && <small>{result.winner === "tie" ? "TIED" : `${teams?.[result.winner]?.name || result.winner} WON`}</small>}</div>;
}
function Stat({ label, value, note }) { return <article className="viewer-stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></article>; }
function NotFound() { return <SiteFrame active="matches"><main className="section-wrap page-section"><section className="future-note comic-panel paper-panel"><ComicTitle as="h2">No such match.</ComicTitle><p>That fixture isn't on the books.</p><a className="comic-button primary" href={sitePath("/glc27")}>Back to GLC27 <span aria-hidden="true">↗</span></a></section></main></SiteFrame>; }
