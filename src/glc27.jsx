import { useEffect, useMemo, useState } from "react";
import { ComicTitle, SiteFrame } from "./components.jsx";
import { endAdminSession, startAdminSession } from "./admin.js";
import { observeAdminAuth, signInAdmin, signOutAdmin } from "./firebase.js";
import { EVALUATION_MAX, EVALUATION_RUBRIC, calculateEvaluationTotal, emptyEvaluationScores, normalizeEvaluation, sortEvaluations } from "./evaluation.js";
import { sitePath } from "./data.js";

const EVALUATIONS_STORAGE_KEY = "glc27_admin_evaluations_v1";
const today = () => new Date().toISOString().slice(0, 10);

function readLocalEvaluations() {
  try {
    const saved = JSON.parse(localStorage.getItem(EVALUATIONS_STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(Boolean) : [];
  } catch (error) {
    console.warn("Could not read local GLC27 evaluation records.", error);
    return [];
  }
}

function writeLocalEvaluations(records) {
  localStorage.setItem(EVALUATIONS_STORAGE_KEY, JSON.stringify(records));
}
const freshForm = () => ({ player: "", evaluator: "", date: today(), context: "", notes: "", scores: emptyEvaluationScores() });

export default function GLC27Page() {
  const [unlocked, setUnlocked] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [form, setForm] = useState(freshForm);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState("");

  const total = useMemo(() => calculateEvaluationTotal(form.scores), [form.scores]);
  const rankedRecords = useMemo(() => sortEvaluations(records), [records]);
  const average = useMemo(() => rankedRecords.length ? rankedRecords.reduce((sum, item) => sum + item.total, 0) / rankedRecords.length : 0, [rankedRecords]);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    void observeAdminAuth((user) => {
      if (!active) return;
      const authorised = Boolean(user);
      setUnlocked(authorised);
      setAuthReady(true);
      if (authorised) startAdminSession();
      else endAdminSession();
    }).then((fn) => {
      if (!active) fn?.();
      else if (typeof fn === "function") unsubscribe = fn;
    }).catch((error) => {
      if (active) {
        endAdminSession();
        setUnlocked(false);
        setAuthReady(true);
      }
      console.error("Administrator authentication could not be initialised.", error);
    });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    if (!unlocked) return undefined;
    setLoading(true);
    setLoadError("");
    try {
      setRecords(readLocalEvaluations());
    } catch (error) {
      console.error("Could not load GLC27 evaluations.", error);
      setLoadError("Evaluation records could not be read from this browser.");
    } finally {
      setLoading(false);
    }
    return undefined;
  }, [unlocked]);

  const unlock = async (event) => {
    event.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginError("");
    try {
      await signInAdmin(password);
      startAdminSession();
      setUnlocked(true);
      setPassword("");
    } catch (error) {
      setLoginError(error.message || "Administrator sign-in failed.");
    } finally {
      setLoginBusy(false);
    }
  };

  const lock = async () => {
    endAdminSession();
    setUnlocked(false);
    setPassword("");
    setLoginError("");
    setStatus("Administrator session closed.");
    try { await signOutAdmin(); } catch (error) { console.error("Administrator sign-out failed.", error); }
  };

  const updateScore = (key, value) => {
    setForm((current) => ({ ...current, scores: { ...current.scores, [key]: value } }));
  };

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (!form.player.trim()) {
      setStatus("Enter a player name before saving.");
      return;
    }
    if (!form.evaluator.trim()) {
      setStatus("Enter the evaluator's name before saving.");
      return;
    }
    setSaving(true);
    setStatus("");
    try {
      const cleanScores = Object.fromEntries(EVALUATION_RUBRIC.map(({ key, max }) => [key, Math.min(max, Math.max(0, Number(form.scores[key]) || 0))]));
      const saved = normalizeEvaluation({ ...form, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, scores: cleanScores, createdAt: new Date().toISOString() });
      const nextRecords = [...records.filter((item) => item.id !== saved.id), saved];
      writeLocalEvaluations(nextRecords);
      setRecords(nextRecords);
      setForm(freshForm());
      setStatus(`Saved ${saved.player}'s evaluation: ${saved.total}/${EVALUATION_MAX}.`);
    } catch (error) {
      console.error("Could not save GLC27 evaluation locally.", error);
      setStatus("The evaluation could not be saved. Check that browser storage is available.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record) => {
    if (!record?.id || deletingId) return;
    if (!window.confirm(`Delete the ${record.total}/${EVALUATION_MAX} evaluation for ${record.player}? This cannot be undone.`)) return;
    setDeletingId(record.id);
    setStatus("");
    try {
      const nextRecords = records.filter((item) => item.id !== record.id);
      writeLocalEvaluations(nextRecords);
      setRecords(nextRecords);
      setStatus(`Deleted ${record.player}'s evaluation.`);
    } catch (error) {
      console.error("Could not delete GLC27 evaluation locally.", error);
      setStatus("The evaluation could not be deleted. Check that browser storage is available.");
    } finally {
      setDeletingId("");
    }
  };

  if (!authReady) return <SiteFrame active="glc27"><main className="section-wrap page-section glc27-page"><section className="future-note comic-panel paper-panel"><ComicTitle as="h2">Checking access…</ComicTitle></section></main></SiteFrame>;

  return <SiteFrame active="glc27">
    <main className="section-wrap page-section glc27-page">
      <div className="page-heading glc27-heading">
        <div><p className="eyebrow">GALA LUXURIA CUP / 2027</p><ComicTitle>GLC<i>27.</i></ComicTitle></div>
        {unlocked && <span className="format-stamp admin-stamp">ADMIN</span>}
      </div>

      {!unlocked ? <>
        <section className="glc27-lock-panel comic-panel paper-panel">
          <div className="glc27-lock-art" aria-hidden="true"><span>27</span><b>GLC</b></div>
          <div className="glc27-lock-copy">
            <ComicTitle as="h2">Access unavailable.</ComicTitle>
            <p>Access is not available for this page at the moment.</p>
          </div>
        </section>
        <details className="glc27-admin-access">
          <summary>Administrator access</summary>
          <form className="glc27-login-form" onSubmit={unlock}>
            <label htmlFor="glc27-admin-password">Password</label>
            <input id="glc27-admin-password" type="password" value={password} onChange={(event) => { setPassword(event.target.value); setLoginError(""); }} placeholder="Enter password" autoComplete="current-password" required />
            {loginError && <p className="form-error" role="alert">{loginError}</p>}
            <button className="comic-button primary" type="submit" disabled={loginBusy}>{loginBusy ? "Signing in…" : "Continue →"}</button>
          </form>
        </details>
      </> : <>
        <section className="glc27-admin-banner comic-panel dark-panel">
          <div><span className="panel-kicker">GLC27 / ADMIN</span><h2>Evaluation <i>workspace.</i></h2><p>Review player assessments and tournament records.</p></div>
          <div className="glc27-admin-actions"><a className="small-control" href={sitePath("/settings")}>Match tools / Settings ↗</a><button type="button" className="modal-close-button close-button" onClick={lock}>Lock workspace ×</button></div>
        </section>

        <section className="evaluation-summary-grid" aria-label="Evaluation summary">
          <article className="evaluation-stat comic-panel paper-panel"><span>ASSESSMENTS</span><strong>{rankedRecords.length}</strong><small>Saved evaluation records</small></article>
          <article className="evaluation-stat comic-panel paper-panel"><span>AVERAGE SCORE</span><strong>{rankedRecords.length ? average.toFixed(1) : "—"}<em>/{EVALUATION_MAX}</em></strong><small>Across saved records</small></article>
          <article className="evaluation-stat comic-panel paper-panel"><span>TOP SCORE</span><strong>{rankedRecords.length ? rankedRecords[0].total : "—"}<em>/{EVALUATION_MAX}</em></strong><small>{rankedRecords[0]?.player || "No evaluations yet"}</small></article>
        </section>

        <section className="evaluation-layout">
          <article className="comic-panel paper-panel evaluation-form-panel">
            <div className="panel-heading"><div><span className="panel-kicker">GLC27 / PLAYER ASSESSMENT</span><ComicTitle as="h2">Record a <i>score.</i></ComicTitle></div><span className="evaluation-total"><strong>{total}</strong><small>/{EVALUATION_MAX}</small></span></div>
            <form className="evaluation-form" onSubmit={save}>
              <div className="evaluation-meta-grid">
                <label>Player name<input value={form.player} onChange={(event) => setForm((current) => ({ ...current, player: event.target.value }))} maxLength={80} placeholder="Player's name" required /></label>
                <label>Evaluator<input value={form.evaluator} onChange={(event) => setForm((current) => ({ ...current, evaluator: event.target.value }))} maxLength={80} placeholder="Your name" required /></label>
                <label>Assessment date<input type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} required /></label>
                <label>Match / context<input value={form.context} onChange={(event) => setForm((current) => ({ ...current, context: event.target.value }))} maxLength={120} placeholder="Optional" /></label>
              </div>
              <div className="evaluation-rubric-heading"><div><span className="panel-kicker">WEIGHTED RUBRIC</span><h3>Player evaluation</h3></div><span>MAX {EVALUATION_MAX} POINTS</span></div>
              <div className="evaluation-rubric-list">
                {EVALUATION_RUBRIC.map((item) => <div className="evaluation-rubric-row" key={item.key}>
                  <div className="evaluation-rubric-copy"><b>{item.label}</b><small>{item.description}</small></div>
                  <div className="evaluation-score-input"><input type="number" min="0" max={item.max} step="0.5" value={form.scores[item.key]} onChange={(event) => updateScore(item.key, event.target.value)} aria-label={`${item.label} score, maximum ${item.max}`} /><span>/{item.max}</span></div>
                </div>)}
              </div>
              <label className="evaluation-notes-label">Evaluator notes<textarea value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} rows={4} maxLength={1500} placeholder="Optional observations for internal reference." /></label>
              <div className="evaluation-form-footer"><small>The total updates automatically as you enter scores.</small><button className="comic-button primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save evaluation ↗"}</button></div>
            </form>
          </article>

          <aside className="comic-panel dark-panel evaluation-rubric-card">
            <span className="panel-kicker">SCORING FRAMEWORK</span><ComicTitle as="h2">100-point <i>scale.</i></ComicTitle>
            <p>Use the same category weights for every assessment. Enter a value from zero up to each category's maximum.</p>
            <div className="rubric-weight-list">{EVALUATION_RUBRIC.map((item) => <div key={item.key}><span>{item.label}</span><b>{item.max}</b><i><span style={{ width: `${item.max / EVALUATION_MAX * 100}%` }} /></i></div>)}</div>
            <div className="rubric-total-line"><span>TOTAL AVAILABLE</span><strong>{EVALUATION_MAX}</strong></div>
          </aside>
        </section>

        <section className="comic-panel dark-panel evaluation-records-panel">
          <div className="panel-heading"><div><span className="panel-kicker">PLAYER ASSESSMENTS</span><ComicTitle as="h2">Evaluation <i>table.</i></ComicTitle></div><button type="button" className="small-control offline-safe" onClick={() => { setLoading(true); setLoadError(""); setRecords(readLocalEvaluations()); setLoading(false); }}>Refresh ↻</button></div>
          {loading && <div className="empty-state">Loading evaluation records…</div>}
          {loadError && <div className="admin-status" role="alert">{loadError}</div>}
          {!loading && !rankedRecords.length && <div className="empty-state">No evaluations have been recorded.</div>}
          {!!rankedRecords.length && <div className="evaluation-record-list">{rankedRecords.map((record, index) => <article className="evaluation-record" key={record.id || `${record.player}-${record.date}-${index}`}>
            <span className="evaluation-rank">{String(index + 1).padStart(2, "0")}</span>
            <div className="evaluation-record-player"><b>{record.player}</b><small>{record.date || "No date"}{record.context ? ` · ${record.context}` : ""} · Evaluated by {record.evaluator || "—"}</small></div>
            <strong className="evaluation-record-score">{record.total}<small>/{EVALUATION_MAX}</small></strong>
            <button type="button" className="small-control delete-evaluation-button" onClick={() => remove(record)} disabled={!!deletingId}>{deletingId === record.id ? "Deleting…" : "Delete ×"}</button>
          </article>)}</div>}
        </section>
        {status && <p className="evaluation-status" role="status">{status}</p>}
      </>}
    </main>
  </SiteFrame>;
}
