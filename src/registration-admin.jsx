import { useEffect, useMemo, useRef, useState } from "react";
import { ComicTitle } from "./components.jsx";
import {
  getFirebaseRegistrationAuditLogs,
  getFirebaseRegistrationPdf,
  listFirebaseRegistrations,
  subscribeFirebaseRegistrations,
  syncRegistrationIndexes,
  updateFirebaseRegistrationReview
} from "./firebase.js";
import { getVerifiedRegistrationPdf, downloadPdfBytes, registrationPdfFilename } from "./registration-pdf.js";

const STATUS_OPTIONS = [
  ["pending", "Pending review"],
  ["approved", "Approved — temporary ID"],
  ["accepted", "Accepted — permanent ID"],
  ["changes_requested", "Changes requested"],
  ["rejected", "Rejected"]
];
const TABS = [
  ["overview", "Overview"],
  ["applications", "Applications"],
  ["accepted", "Accepted players"],
  ["pdfs", "PDF archive"],
  ["audit", "Audit trail"],
  ["notes", "Organiser notes"]
];
const PAGE_SIZE = 10;

const FIELD_LABELS = {
  name: "Full name", email: "Email address", age: "Age", dob: "Date of birth", gender: "Gender",
  personalPhone: "Personal phone", guardianPhone: "Guardian phone", resides: "Lives in Gala Luxuria",
  cricketPosition: "Cricket position", battingHand: "Batting hand", bowlingStyle: "Bowling style",
  yearsPlaying: "Years playing", played2026: "Played in GLT10CUP 2026", teamName: "2026 team",
  tournamentSuggestion: "2026 feedback / suggestions", cricketExperience: "Cricket experience / achievements",
  availabilityDates: "Available dates", availabilityTimeMode: "Time availability",
  dateAvailabilityDetails: "Availability by date", availabilityNotes: "Availability notes",
  committeeInterest: "Committee application", committeeEveryMatchDay: "Every match day availability",
  committeeNotice24Hours: "24-hour notice availability", committeeAreas: "Preferred committee areas",
  committeeExperience: "Committee skills / experience", acceptsAvailabilityPolicy: "Availability policy accepted",
  confirmsAccuracy: "Details confirmed accurate", understandsSelection: "Selection conditions understood",
  contactConsent: "Tournament contact consent", guardianConsent: "Parent / guardian agreement", otherNotes: "Additional notes"
};

function displayValue(value) {
  if (Array.isArray(value)) return value.join(", ") || "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value && typeof value === "object") return Object.values(value).join(", ") || "Not provided";
  if (value === null || value === undefined || value === "") return "Not provided";
  return String(value);
}
function formatDate(value) {
  const timestamp = typeof value === "string" && !/^\d+$/.test(value) ? Date.parse(value) : Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "Date unavailable";
  return new Intl.DateTimeFormat("en-SG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp));
}
function formatBytes(value) {
  const bytes = Number(value) || 0;
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`;
}
function getApplicationId(record) {
  if (record.applicationId) return record.applicationId;
  const suffix = String(record.id || "").split("-").filter(Boolean).at(-1) || "LEGACY";
  return `GLC27-APP-${suffix}`;
}
function getTemporaryPlayerId(record) {
  if (record.temporaryPlayerId) return record.temporaryPlayerId;
  if (record.status === "approved" && !record.playerId) return `GLC27-TMP-${getApplicationId(record).split("-").at(-1)}`;
  return "";
}
function phoneDigits(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) digits = `91${digits.slice(1)}`;
  return digits;
}
function contactLinks(record) {
  const answers = record.answers || {};
  const name = record.playerName || answers.name || "player";
  const firstName = String(name).split(" ")[0];
  const email = record.playerEmail || answers.email || "";
  const phone = answers.personalPhone || "";
  const guardianPhone = answers.guardianPhone || "";
  const appId = getApplicationId(record);
  const tempId = getTemporaryPlayerId(record);
  const status = record.status || "pending";
  let subject, body;
  if (status === "accepted") {
    subject = `You're in — GLC27 Player ID ${record.playerId || ""}`.trim();
    body = [`Hi ${firstName},`, "", `You're accepted for GLC27. Your permanent Player ID is ${record.playerId || ""}.`, "Keep it safe. Team news comes later.", "", `Application ID: ${appId}`, "Check your status any time on the registration page with your Application ID and date of birth.", "", "See you out there,", "GLC27 organisers"].join("\n");
  } else if (status === "changes_requested") {
    subject = `GLC27 registration — one thing to fix (${appId})`;
    body = [`Hi ${firstName},`, "", "Quick fix needed on your GLC27 registration:", "[write what needs changing here]", "", `Application ID: ${appId}`, "Check your status any time on the registration page with your Application ID and date of birth.", "", "Thanks,", "GLC27 organisers"].join("\n");
  } else if (status === "rejected") {
    subject = `GLC27 registration update (${appId})`;
    body = [`Hi ${firstName},`, "", "Thanks for registering for GLC27. We could not fit you in this time.", "", `Application ID: ${appId}`, "Check your status any time on the registration page with your Application ID and date of birth.", "", "GLC27 organisers"].join("\n");
  } else if (status === "pending") {
    subject = `GLC27 registration received (${appId})`;
    body = [`Hi ${firstName},`, "", "We've got your GLC27 registration. It's with the organisers for review.", "We'll message you once it's approved.", "", `Application ID: ${appId}`, record.registrationNumber ? `Registration number: ${record.registrationNumber}` : "", "Check your status any time on the registration page with your Application ID and date of birth.", "", "Thanks,", "GLC27 organisers"].filter(Boolean).join("\n");
  } else {
    subject = `GLC27 registration — please confirm your details (${appId})`;
    body = [`Hi ${firstName},`, "", "Your GLC27 registration is approved" + (tempId ? ` and your temporary ID is ${tempId}.` : "."), "Confirm your details are right, or tell us what needs changing. Then we accept it and issue your permanent Player ID.", "", `Application ID: ${appId}`, record.registrationNumber ? `Registration number: ${record.registrationNumber}` : "", "Check your status any time on the registration page with your Application ID and date of birth.", "", "Thanks,", "GLC27 organisers"].filter(Boolean).join("\n");
  }
  return {
    email, phone, guardianPhone, message: body,
    mailto: email ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : "",
    whatsapp: phoneDigits(phone) ? `https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(body)}` : "",
    guardianWhatsapp: phoneDigits(guardianPhone) ? `https://wa.me/${phoneDigits(guardianPhone)}?text=${encodeURIComponent(body.replace(`Hi ${firstName},`, `Hello, this is about ${name}'s GLC27 registration.`))}` : ""
  };
}
function statusLabel(status) {
  return STATUS_OPTIONS.find(([value]) => value === (status || "pending"))?.[1] || status || "Pending review";
}
function csvCell(value) {
  let text = String(value ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
function exportCsv(rows) {
  const headers = ["Application ID", "Temporary ID", "Player ID", "Registration number", "Application reference", "Player name", "Email", "Team", "Status", "Submitted at", "Reviewed at", "Reviewed by"];
  const lines = rows.map((record) => [
    getApplicationId(record), getTemporaryPlayerId(record), record.playerId || "", record.registrationNumber || "", record.id || "",
    record.playerName || record.answers?.name || "", record.playerEmail || record.answers?.email || "",
    record.answers?.teamName || "", statusLabel(record.status), formatDate(record.submittedAt),
    record.reviewedAt ? formatDate(record.reviewedAt) : "", record.reviewedBy || ""
  ].map(csvCell).join(","));
  const blob = new Blob(["\uFEFF", headers.map(csvCell).join(","), "\r\n", lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `GLC27-registration-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export default function RegistrationAdmin() {
  const [registrations, setRegistrations] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [tab, setTab] = useState("overview");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState("");
  const [pdfBusyId, setPdfBusyId] = useState("");
  const [preview, setPreview] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [lastSeenAt] = useState(() => Number(localStorage.getItem("glc27-admin-last-seen") || 0));
  const indexSyncSignature = useRef("");

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    const onData = (value) => {
      if (!active) return;
      setRegistrations(value || {});
      setLoading(false);
      setError("");
    };
    const onError = (loadError) => {
      if (!active) return;
      console.error("Registration archive subscription failed.", loadError);
      setError(loadError?.message || "The registration archive could not be loaded. Check database access and App Check.");
      setLoading(false);
    };
    void subscribeFirebaseRegistrations(onData, onError).then((fn) => {
      if (!active) fn?.();
      else if (typeof fn === "function") unsubscribe = fn;
    }).catch((loadError) => {
      if (!active) return;
      console.error("Registration archive could not be opened.", loadError);
      setError(loadError.message || "The registration archive could not be opened.");
      setLoading(false);
    });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
  }, [preview]);
  useEffect(() => {
    if (!preview) return undefined;
    const onKey = (event) => { if (event.key === "Escape") closePreview(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  const rows = useMemo(() => Object.values(registrations || {}).filter(Boolean).sort((a, b) => Number(b.submittedAt || 0) - Number(a.submittedAt || 0)), [registrations]);
  // Backfill/repair status indexes (DOB verifier for pre-v23.9.11 records,
  // corrected DOBs, stale statuses). Runs once per distinct record set;
  // syncRegistrationIndexes only writes real differences.
  useEffect(() => {
    if (!rows.length) return;
    const signature = rows.map((r) => [r.id, r.status || "pending", r.answers?.dob || "", r.temporaryPlayerId || "", r.playerId || ""].join(":")).join("|");
    if (indexSyncSignature.current === signature) return;
    indexSyncSignature.current = signature;
    syncRegistrationIndexes(registrations).catch((syncError) => {
      console.warn("Registration index backfill failed; will retry on next change.", syncError);
      indexSyncSignature.current = "";
    });
  }, [registrations, rows]);
  const newCount = rows.filter((r) => Number(r.submittedAt || 0) > lastSeenAt && lastSeenAt > 0).length;
  useEffect(() => { if (rows.length) localStorage.setItem("glc27-admin-last-seen", String(Date.now())); }, [rows.length]);
  const counts = useMemo(() => ({
    all: rows.length,
    pending: rows.filter((r) => (r.status || "pending") === "pending").length,
    approved: rows.filter((r) => r.status === "approved").length,
    accepted: rows.filter((r) => r.status === "accepted").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
    changes: rows.filter((r) => r.status === "changes_requested").length,
    players: rows.filter((r) => r.playerId).length,
    pdfs: rows.filter((r) => r.pdfSha256 && r.pdfSizeBytes).length
  }), [rows]);
  const filteredRows = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const result = rows.filter((record) => {
      const currentStatus = record.status || "pending";
      if (filter !== "all" && currentStatus !== filter) return false;
      const haystack = [
        record.playerName, record.playerEmail, record.id, record.applicationId, getApplicationId(record),
        record.playerId, record.temporaryPlayerId, getTemporaryPlayerId(record), record.registrationNumber, record.answers?.teamName, record.answers?.name,
        record.answers?.email, currentStatus, statusLabel(currentStatus), record.answers?.personalPhone, record.answers?.guardianPhone
      ].join(" ").toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
    if (sort === "oldest") result.sort((a, b) => Number(a.submittedAt || 0) - Number(b.submittedAt || 0));
    else if (sort === "name") result.sort((a, b) => String(a.playerName || a.answers?.name || "").localeCompare(String(b.playerName || b.answers?.name || "")));
    else if (sort === "status") result.sort((a, b) => statusLabel(a.status).localeCompare(statusLabel(b.status)));
    else result.sort((a, b) => Number(b.submittedAt || 0) - Number(a.submittedAt || 0));
    return result;
  }, [rows, filter, query, sort]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visibleRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const acceptedRows = rows.filter((record) => record.status === "accepted" || (record.status === "approved" && record.playerId));

  useEffect(() => { setPage(1); }, [filter, query, sort, tab]);

  useEffect(() => {
    if (tab !== "audit") return undefined;
    let active = true;
    setAuditLoading(true);
    Promise.all(rows.map(async (record) => {
      const submittedEvent = {
        eventId: `submitted-${record.id}`,
        applicationId: getApplicationId(record),
        playerId: record.playerId || "",
        temporaryPlayerId: getTemporaryPlayerId(record),
        action: "submitted",
        fromStatus: "",
        toStatus: "pending",
        actor: "Applicant",
        timestamp: Number(record.submittedAt || 0),
        adminNotes: ""
      };
      try {
        const logs = await getFirebaseRegistrationAuditLogs(record.id);
        return [submittedEvent, ...Object.values(logs || {})];
      } catch (loadError) {
        console.warn(`Audit history unavailable for ${record.id}.`, loadError);
        return [submittedEvent];
      }
    })).then((groups) => {
      if (active) setAuditEvents(groups.flat().sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0)));
    }).finally(() => { if (active) setAuditLoading(false); });
    return () => { active = false; };
  }, [tab, rows.map((r) => r.id).join(",")]);

  const refresh = async () => {
    setLoading(true); setError(""); setStatusMessage("");
    try { setRegistrations(await listFirebaseRegistrations()); }
    catch (loadError) { setError(loadError.message || "The registration archive could not be refreshed."); }
    finally { setLoading(false); }
  };
  const getDraft = (record) => drafts[record.id] || { status: record.status || "pending", adminNotes: record.adminNotes || "" };
  const updateDraft = (record, patch) => setDrafts((current) => ({ ...current, [record.id]: { ...getDraft(record), ...patch } }));

  const saveReview = async (record, patch = {}) => {
    const draft = { ...getDraft(record), ...patch };
    if (draft.status === (record.status || "pending") && (draft.adminNotes || "") === (record.adminNotes || "")) { setStatusMessage("No changes to save."); return; }
    if (draft.status === "accepted" && record.status !== "accepted" && !window.confirm(`Accept ${record.playerName || "this player"} and issue the permanent Player ID?`)) return;
    if (draft.status === "rejected" && record.status !== "rejected" && !window.confirm(`Reject ${record.playerName || "this application"}?`)) return;
    if (draft.status === "accepted" && !["approved", "accepted"].includes(record.status)) {
      setError("Approve first and confirm details with the player, then accept to issue the permanent Player ID.");
      return;
    }
    setDrafts((current) => ({ ...current, [record.id]: draft }));
    setSavingId(record.id); setStatusMessage(""); setError("");
    try {
      const result = await updateFirebaseRegistrationReview(record.id, draft);
      setStatusMessage(draft.status === "accepted" && result?.playerId
        ? `Accepted. Permanent Player ID ${result.playerId} has been issued.`
        : draft.status === "approved" && result?.temporaryPlayerId
          ? `Approved. Temporary ID ${result.temporaryPlayerId} issued — contact the player to confirm details, then Accept for the permanent ID.`
          : `Review saved for ${record.playerName || record.id}.`);
      setDrafts((current) => { const next = { ...current }; delete next[record.id]; return next; });
    } catch (saveError) { setError(saveError.message || "The registration review could not be saved."); }
    finally { setSavingId(""); }
  };

  const loadPdf = async (record) => {
    const pdfRecord = await getFirebaseRegistrationPdf(record.id);
    if (pdfRecord.pdfSha256 !== record.pdfSha256 || Number(pdfRecord.pdfSizeBytes) !== Number(record.pdfSizeBytes)) {
      throw new Error("PDF metadata does not match the registration record.");
    }
    return getVerifiedRegistrationPdf({ ...record, ...pdfRecord });
  };
  const downloadPdf = async (record) => {
    setPdfBusyId(record.id); setError("");
    try {
      const blob = await loadPdf(record);
      downloadPdfBytes(new Uint8Array(await blob.arrayBuffer()), registrationPdfFilename(record.playerName || record.answers?.name));
    } catch (pdfError) { setError(`${record.playerName || record.id}: ${pdfError.message || "PDF verification failed."}`); }
    finally { setPdfBusyId(""); }
  };
  const openPreview = async (record) => {
    setPdfBusyId(record.id); setError("");
    try {
      const blob = await loadPdf(record);
      const url = URL.createObjectURL(blob);
      setPreview((current) => { if (current?.url) URL.revokeObjectURL(current.url); return { url, name: record.playerName || record.id, id: record.id }; });
    } catch (pdfError) { setError(`${record.playerName || record.id}: ${pdfError.message || "PDF verification failed."}`); }
    finally { setPdfBusyId(""); }
  };
  const closePreview = () => { if (preview?.url) URL.revokeObjectURL(preview.url); setPreview(null); };
  const copyText = async (value, label) => {
    try { await navigator.clipboard.writeText(String(value)); setStatusMessage(`${label} copied.`); }
    catch { setStatusMessage(`Copy unavailable. Select and copy: ${value}`); }
  };

  const renderId = (label, value, modifier = "") => <div className={`registration-id-chip ${modifier}`}>
    <span>{label}</span><code>{value || "Not assigned"}</code>
    {value && <button type="button" aria-label={`Copy ${label}`} onClick={() => void copyText(value, label)}>Copy</button>}
  </div>;

  const renderCard = (record) => {
    const draft = getDraft(record);
    const answers = record.answers || {};
    const fields = Object.keys(FIELD_LABELS).filter((key) => key in answers && answers[key] !== "" && answers[key] != null && !(Array.isArray(answers[key]) && !answers[key].length) && !(key === "guardianConsent" && Number(answers.age) >= 18)).map((key) => [key, key === "availabilityTimeMode" ? (answers[key] === "all-day" ? "All day" : "Specific times") : answers[key]]);
    const appId = getApplicationId(record);
    const busy = pdfBusyId === record.id;
    return <article className="registration-app-card" key={record.id}>
      <details>
        <summary className="registration-app-summary">
          <div className="registration-app-main">
            <span className="registration-app-name">{record.playerName || answers.name || "Unnamed applicant"}</span>
            <span className="registration-app-subline">{record.playerEmail || answers.email || "No email"} <i>·</i> {answers.teamName || (answers.played2026 === "No" ? "New player" : "Team not specified")}</span>
            <span className="registration-app-subline">Submitted {formatDate(record.submittedAt)}</span>
          </div>
          <div className="registration-app-summary-side">
            <span className={`registration-status-pill status-${record.status || "pending"}`}>{statusLabel(record.status)}</span>{lastSeenAt > 0 && Number(record.submittedAt || 0) > lastSeenAt && <span className="registration-new-badge">NEW</span>}
            <span className="registration-expand-hint">View application +</span>
          </div>
        </summary>
        <div className="registration-app-detail">
          <div className="registration-id-grid">
            {renderId("Application ID", appId, "application")}
            {renderId("Temporary ID", getTemporaryPlayerId(record), "temporary")}
            {renderId("Permanent Player ID", record.playerId, "player")}
            {renderId("Registration number", record.registrationNumber, "registration")}
            {renderId("Database reference", record.id, "reference")}
          </div>
          <div className="registration-detail-section">
            <h4>Applicant information</h4>
            <div className="registration-facts-grid">
              {fields.map(([key, value]) => <div className="registration-fact" key={key}><span>{FIELD_LABELS[key]}</span><b>{displayValue(value)}</b></div>)}
            </div>
          </div>
          {(() => { const contact = contactLinks(record); return <div className="registration-contact-strip">
            <div><span className="registration-eyebrow">Contact applicant</span><b>Confirm details before acceptance</b><small>{contact.email || "No email"}{contact.phone ? ` · ${contact.phone}` : ""}{contact.guardianPhone ? ` · Guardian ${contact.guardianPhone}` : ""}</small></div>
            <div className="registration-action-row">
              {contact.mailto && <a className="registration-button contact" href={contact.mailto}>Email player</a>}
              {contact.phone && <a className="registration-button contact" href={`tel:${phoneDigits(contact.phone)}`}>Call player</a>}
              {contact.whatsapp && <a className="registration-button contact whatsapp" href={contact.whatsapp} target="_blank" rel="noreferrer">WhatsApp player</a>}
              {contact.guardianPhone && <a className="registration-button contact" href={`tel:${phoneDigits(contact.guardianPhone)}`}>Call guardian</a>}
              {contact.guardianWhatsapp && <a className="registration-button contact whatsapp" href={contact.guardianWhatsapp} target="_blank" rel="noreferrer">WhatsApp guardian</a>}<button type="button" className="registration-button contact" onClick={() => void copyText(contact.message, "Message")}>Copy message</button>
            </div>
          </div>; })()}
          <div className="registration-pdf-strip">
            <div><span className="registration-eyebrow">Original registration PDF</span><b>{formatBytes(record.pdfSizeBytes)} · SHA-256 verification on access</b><code>{record.pdfSha256 || "Missing SHA-256 fingerprint"}</code></div>
            <div className="registration-action-row">
              <button type="button" className="registration-button secondary" onClick={() => void openPreview(record)} disabled={busy}>{busy ? "Verifying…" : "Preview PDF"}</button>
              <button type="button" className="registration-button secondary" onClick={() => void downloadPdf(record)} disabled={busy}>Download PDF</button>
            </div>
          </div>
          <div className="registration-review-panel">
            <div className="registration-review-heading"><div><span className="registration-eyebrow">Organiser workspace</span><h4>Review decision</h4></div><span className="registration-review-meta">{record.reviewedAt ? `Last reviewed ${formatDate(record.reviewedAt)}` : "Awaiting first review"}</span></div>
            <div className="registration-review-grid">
              <label>Application status<select value={draft.status} onChange={(event) => updateDraft(record, { status: event.target.value })}>{STATUS_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label>Internal notes<textarea rows="3" maxLength={1000} value={draft.adminNotes} onChange={(event) => updateDraft(record, { adminNotes: event.target.value })} placeholder="Internal notes. These are not visible to applicants." /></label>
            </div>
            <div className="registration-review-actions">
              <div className="registration-quick-actions">
                <button type="button" className="registration-button approve" disabled={savingId === record.id || ["approved", "accepted"].includes(record.status)} onClick={() => void saveReview(record, { status: "approved" })}>Approve + temporary ID</button>
                <button type="button" className="registration-button accept" disabled={savingId === record.id || record.status !== "approved"} title={record.status === "approved" ? "Issue the permanent Player ID" : "Approve first, confirm details with the player, then accept"} onClick={() => void saveReview(record, { status: "accepted" })}>Accept + permanent ID</button>
                <button type="button" className="registration-button request" disabled={savingId === record.id || record.status === "accepted"} onClick={() => void saveReview(record, { status: "changes_requested" })}>Request changes</button>
                <button type="button" className="registration-button reject" disabled={savingId === record.id || record.status === "accepted"} onClick={() => void saveReview(record, { status: "rejected" })}>Reject</button>
              </div>
              <button type="button" className="registration-button primary" disabled={savingId === record.id} onClick={() => void saveReview(record)}>{savingId === record.id ? "Saving…" : "Save review"}</button>
            </div>
            <p className="registration-review-footnote">{record.reviewedBy ? `Reviewed by ${record.reviewedBy}` : "Review actions are recorded in the audit trail."}{record.playerId ? ` · Permanent Player ID: ${record.playerId}` : getTemporaryPlayerId(record) ? ` · Temporary ID: ${getTemporaryPlayerId(record)} — accept to issue the permanent Player ID.` : " · Approve to issue a temporary ID, then accept for the permanent Player ID."}{record.status !== "approved" && record.status !== "accepted" ? " Accept unlocks after approval." : ""}</p>
          </div>
        </div>
      </details>
    </article>;
  };

  const renderTable = (records, mode = "applications") => <div className="registration-table-wrap"><table className="registration-table">
    <thead><tr>{mode === "players" ? <><th>Player ID</th><th>Player</th><th>Application ID</th><th>Registration no.</th><th>Accepted</th></> : <><th>Application</th><th>Applicant</th><th>Registration no.</th><th>Status</th><th>Submitted</th></>}</tr></thead>
    <tbody>{records.map((record) => <tr key={record.id}>
      {mode === "players" ? <><td><code>{record.playerId}</code></td><td><b>{record.playerName || record.answers?.name || "Unnamed"}</b><small>{record.playerEmail || record.answers?.email}</small></td><td><code>{getApplicationId(record)}</code></td><td><code>{record.registrationNumber || "—"}</code></td><td>{formatDate(record.reviewedAt)}</td></> : <><td><code>{getApplicationId(record)}</code><small>{record.id}</small></td><td><b>{record.playerName || record.answers?.name || "Unnamed"}</b><small>{record.playerEmail || record.answers?.email}</small></td><td><code>{record.registrationNumber || "—"}</code></td><td><span className={`registration-status-pill status-${record.status || "pending"}`}>{statusLabel(record.status)}</span></td><td>{formatDate(record.submittedAt)}</td></>}
    </tr>)}</tbody>
  </table></div>;

  return <section className="registration-dashboard" aria-labelledby="registration-dashboard-title">
    <header className="registration-dashboard-header">
      <div><span className="registration-eyebrow">GLC27 / ORGANISERS</span><div id="registration-dashboard-title"><ComicTitle as="h2">Registrations.</ComicTitle></div><p>Approve, message, accept. That is the job.</p></div>
      <div className="registration-header-actions"><div className="registration-live-indicator"><span /> Live archive</div><button type="button" className="registration-button secondary" onClick={() => void refresh()} disabled={loading}>{loading ? "Refreshing…" : "Refresh data ↻"}</button></div>
    </header>

    <nav className="registration-dashboard-tabs" aria-label="Registration dashboard sections" role="tablist">{TABS.map(([value, label]) => <button type="button" role="tab" aria-selected={tab === value} key={value} className={tab === value ? "active" : ""} onClick={() => setTab(value)}>{label}{value === "applications" && counts.pending > 0 ? <span>{counts.pending}</span> : null}</button>)}</nav>

    {newCount > 0 && <p className="registration-alert success" role="status">{newCount} new application{newCount === 1 ? "" : "s"} since you last looked.</p>}
    {statusMessage && <p className="registration-alert success" role="status">{statusMessage}</p>}
    {error && <p className="registration-alert error" role="alert">{error}</p>}

    {tab === "overview" && <>
      <div className="registration-metric-grid">
        <div className="registration-metric"><span>Total applications</span><strong>{counts.all}</strong><small>All submitted records</small></div>
        <div className="registration-metric pending"><span>Pending review</span><strong>{counts.pending}</strong><small>Require organiser action</small></div>
        <div className="registration-metric approved"><span>Approved — temporary ID</span><strong>{counts.approved}</strong><small>Awaiting confirmation + acceptance</small></div>
        <div className="registration-metric accepted"><span>Accepted players</span><strong>{counts.accepted}</strong><small>{counts.players} permanent Player IDs issued</small></div>
        <div className="registration-metric"><span>PDF archive</span><strong>{counts.pdfs}</strong><small>Original files recorded</small></div>
      </div>
      <div className="registration-overview-grid">
        <section className="registration-overview-panel"><div className="registration-section-heading"><div><span className="registration-eyebrow">APPLICATION PIPELINE</span><h3>Review breakdown</h3></div><button type="button" className="registration-text-button" onClick={() => setTab("applications")}>Open applications →</button></div>
          {STATUS_OPTIONS.map(([value, label]) => <div className="registration-progress-row" key={value}><div><span>{label}</span><b>{counts[value === "changes_requested" ? "changes" : value]}</b></div><div className="registration-progress-track"><i className={`bar-${value}`} style={{ width: `${counts.all ? (counts[value === "changes_requested" ? "changes" : value] / counts.all) * 100 : 0}%` }} /></div></div>)}
        </section>
        <section className="registration-overview-panel"><div className="registration-section-heading"><div><span className="registration-eyebrow">LATEST SUBMISSIONS</span><h3>Recent applications</h3></div><button type="button" className="registration-text-button" onClick={() => setTab("applications")}>View all →</button></div>
          {rows.slice(0, 5).length ? rows.slice(0, 5).map((record) => <button type="button" className="registration-recent-row" key={record.id} onClick={() => { setTab("applications"); setFilter("all"); setQuery(getApplicationId(record)); }}><span><b>{record.playerName || record.answers?.name || "Unnamed applicant"}</b><small>{getApplicationId(record)} · {formatDate(record.submittedAt)}</small></span><span className={`registration-status-pill status-${record.status || "pending"}`}>{statusLabel(record.status)}</span></button>) : <p className="registration-empty">No applications have been received yet.</p>}
        </section>
      </div>
    </>}

    {tab === "applications" && <>
      <div className="registration-workspace-heading"><div><span className="registration-eyebrow">APPLICATION MANAGEMENT</span><h3>All applications <small>{filteredRows.length} results</small></h3></div><button type="button" className="registration-button secondary" onClick={() => exportCsv(filteredRows)} disabled={!filteredRows.length}>Export CSV</button></div>
      <div className="registration-filter-bar"><label className="registration-search">Search<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Application ID, Player ID, registration no., name, email…" /></label><label>Status<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option>{STATUS_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>Sort<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Applicant name</option><option value="status">Status</option></select></label></div>
      {loading && !rows.length ? <p className="registration-empty">Loading applications…</p> : !filteredRows.length ? <p className="registration-empty">{rows.length ? "No applications match the current filters." : "No applications have been submitted yet."}</p> : <><div className="registration-application-list">{visibleRows.map(renderCard)}</div><div className="registration-pagination"><span>Showing {Math.min((page - 1) * PAGE_SIZE + 1, filteredRows.length)}–{Math.min(page * PAGE_SIZE, filteredRows.length)} of {filteredRows.length}</span><div><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><b>{page} / {pageCount}</b><button type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={page >= pageCount}>Next</button></div></div></>}
    </>}

    {tab === "accepted" && <>
      <div className="registration-workspace-heading"><div><span className="registration-eyebrow">PLAYER DIRECTORY</span><h3>Accepted players <small>{acceptedRows.length} players</small></h3></div><button type="button" className="registration-button secondary" onClick={() => exportCsv(acceptedRows)} disabled={!acceptedRows.length}>Export directory</button></div>
      <p className="registration-helper">Approval issues a temporary ID while details are confirmed with the player. Acceptance issues the permanent Player ID. IDs are never replaced when a record is re-reviewed.</p>
      {acceptedRows.length ? renderTable(acceptedRows, "players") : <p className="registration-empty">No players have been accepted with a permanent Player ID yet.</p>}
    </>}

    {tab === "pdfs" && <>
      <div className="registration-workspace-heading"><div><span className="registration-eyebrow">DOCUMENT VAULT</span><h3>Original PDF archive <small>{counts.pdfs} files</small></h3></div></div>
      <div className="registration-filter-bar"><label className="registration-search">Search<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Application ID, registration number or applicant…" /></label><label>Status<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option>{STATUS_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div>
      <div className="registration-pdf-list">{filteredRows.filter((record) => record.pdfSha256 && record.pdfSizeBytes).map((record) => <div className="registration-pdf-item" key={record.id}><div className="registration-pdf-icon">PDF</div><div className="registration-pdf-info"><b>{record.playerName || record.answers?.name || "Unnamed applicant"}</b><span>{getApplicationId(record)} · {record.registrationNumber || "No registration number"}</span><small>{formatBytes(record.pdfSizeBytes)} · SHA-256 {String(record.pdfSha256).slice(0, 16)}…</small></div><div className="registration-action-row"><button type="button" className="registration-button secondary" onClick={() => void openPreview(record)} disabled={pdfBusyId === record.id}>{pdfBusyId === record.id ? "Verifying…" : "Preview"}</button><button type="button" className="registration-button secondary" onClick={() => void downloadPdf(record)} disabled={pdfBusyId === record.id}>Download</button></div></div>)}</div>
      {!counts.pdfs && <p className="registration-empty">No archived PDFs are available.</p>}{counts.pdfs > 0 && !filteredRows.length && <p className="registration-empty">No PDFs match that search.</p>}
    </>}

    {tab === "audit" && <>
      <div className="registration-workspace-heading"><div><span className="registration-eyebrow">ADMINISTRATIVE RECORD</span><h3>Audit trail <small>{auditEvents.length} events</small></h3></div></div>
      <p className="registration-helper">Submission events are derived from immutable submission metadata. Review decisions, status changes and organiser notes are recorded separately in Firebase.</p>
      {auditLoading ? <p className="registration-empty">Loading audit history…</p> : !auditEvents.length ? <p className="registration-empty">No audit events are available.</p> : <div className="registration-audit-list">{auditEvents.map((event) => <article className="registration-audit-event" key={event.eventId || `${event.timestamp}-${event.applicationId}`}><span className={`registration-audit-dot action-${event.action || "reviewed"}`} /><div><div className="registration-audit-top"><b>{event.action === "submitted" ? "Application submitted" : event.action === "accepted" ? "Application accepted — permanent ID issued" : event.action === "approved" ? "Application approved — temporary ID issued" : event.action === "rejected" ? "Application rejected" : event.action === "changes_requested" ? "Changes requested" : "Review updated"}</b><time>{formatDate(event.timestamp)}</time></div><p><code>{event.applicationId || "Application ID unavailable"}</code>{event.temporaryPlayerId ? ` · ${event.temporaryPlayerId}` : ""}{event.playerId ? ` · ${event.playerId}` : ""}</p><small>{event.actor || "Organiser"}{event.fromStatus ? ` · ${statusLabel(event.fromStatus)} → ${statusLabel(event.toStatus)}` : event.toStatus ? ` · ${statusLabel(event.toStatus)}` : ""}</small>{event.adminNotes && <blockquote>{event.adminNotes}</blockquote>}</div></article>)}</div>}
    </>}

    {tab === "notes" && <section className="organiser-notes">
      <h3>How this works</h3>
      <ul>
        <li><b>Approve</b> gives a temporary ID (GLC27-TMP-…). Message the player, confirm details.</li>
        <li><b>Accept</b> gives the permanent Player ID (GLC27-PLY-…) and puts them in Accepted players.</li>
        <li>Players check their own status on the registration page with Application ID + date of birth. One registration per email.</li>
        <li>Contact buttons open WhatsApp/email with the message ready. Internal notes never go to players.</li>
        <li>Export CSV before big decisions. PDFs here are the originals, checked by fingerprint.</li>
        <li>Do not change Firebase rules or App Check settings casually. Site is on the free plan, keep it that way.</li>
        <li>Current version: v23.9.11.</li>
      </ul>
    </section>}

    {preview && <div className="registration-pdf-modal" role="dialog" aria-modal="true" aria-label={`PDF preview for ${preview.name}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closePreview(); }}><div className="registration-pdf-modal-panel"><header><div><span className="registration-eyebrow">VERIFIED ORIGINAL DOCUMENT</span><b>{preview.name}</b></div><button type="button" className="registration-button secondary" onClick={closePreview}>Close ×</button></header><iframe src={preview.url} title={`Registration PDF for ${preview.name}`} /></div></div>}
  </section>;
}
