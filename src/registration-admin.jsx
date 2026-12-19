import { useEffect, useMemo, useState } from "react";
import { ComicTitle } from "./components.jsx";
import { getFirebaseRegistrationPdf, listFirebaseRegistrations, subscribeFirebaseRegistrations, updateFirebaseRegistrationReview } from "./firebase.js";
import { getVerifiedRegistrationPdf, downloadPdfBytes, registrationPdfFilename } from "./registration-pdf.js";

const STATUS_OPTIONS = [
  ["pending", "Pending review"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["changes_requested", "Changes requested"]
];

const FIELD_LABELS = {
  name: "Full name",
  email: "Email address",
  age: "Age",
  dob: "Date of birth",
  gender: "Gender",
  personalPhone: "Personal phone",
  guardianPhone: "Guardian phone",
  resides: "Lives in Gala Luxuria",
  cricketPosition: "Cricket position",
  battingHand: "Batting hand",
  bowlingStyle: "Bowling style",
  yearsPlaying: "Years playing",
  played2026: "Played in GLT10CUP 2026",
  teamName: "2026 team",
  tournamentSuggestion: "2026 feedback / suggestions",
  cricketExperience: "Cricket experience / achievements",
  availabilityDates: "Available dates",
  availabilityTimeMode: "Time availability",
  dateAvailabilityDetails: "Availability by date",
  availabilityNotes: "Availability notes",
  committeeInterest: "Committee application",
  committeeEveryMatchDay: "Every match day availability",
  committeeNotice24Hours: "24-hour notice availability",
  committeeAreas: "Preferred committee areas",
  committeeExperience: "Committee skills / experience",
  acceptsAvailabilityPolicy: "Availability policy accepted",
  confirmsAccuracy: "Details confirmed accurate",
  understandsSelection: "Selection conditions understood",
  contactConsent: "Tournament contact consent",
  guardianConsent: "Parent / guardian agreement",
  otherNotes: "Additional notes"
};

function displayValue(value) {
  if (Array.isArray(value)) return value.join(", ") || "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined || value === "") return "Not provided";
  return String(value);
}

function formatDate(value) {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp));
}

function formatBytes(value) {
  const bytes = Number(value) || 0;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function RegistrationAdmin() {
  const [registrations, setRegistrations] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState("");
  const [pdfBusyId, setPdfBusyId] = useState("");
  const [preview, setPreview] = useState(null);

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
      setError("The registration archive could not be loaded. Check the database configuration and access rules.");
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

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
  }, [preview]);

  const rows = useMemo(() => Object.values(registrations || {}).filter(Boolean).sort((a, b) => Number(b.submittedAt || 0) - Number(a.submittedAt || 0)), [registrations]);
  const filteredRows = useMemo(() => rows.filter((record) => {
    const currentStatus = record.status || "pending";
    if (filter !== "all" && currentStatus !== filter) return false;
    const text = `${record.playerName || ""} ${record.playerEmail || ""} ${record.id || ""} ${record.answers?.teamName || ""}`.toLowerCase();
    return !query.trim() || text.includes(query.trim().toLowerCase());
  }), [rows, filter, query]);

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      setRegistrations(await listFirebaseRegistrations());
    } catch (loadError) {
      setError(loadError.message || "The registration archive could not be refreshed.");
    } finally {
      setLoading(false);
    }
  };

  const getDraft = (record) => drafts[record.id] || {
    status: record.status || "pending",
    adminNotes: record.adminNotes || ""
  };

  const updateDraft = (record, patch) => {
    setDrafts((current) => ({
      ...current,
      [record.id]: { ...getDraft(record), ...patch }
    }));
  };

  const saveReview = async (record) => {
    const draft = getDraft(record);
    setSavingId(record.id);
    setStatusMessage("");
    setError("");
    try {
      await updateFirebaseRegistrationReview(record.id, draft);
      setStatusMessage(`Updated ${record.playerName || record.id}.`);
      setDrafts((current) => ({ ...current, [record.id]: draft }));
    } catch (saveError) {
      setError(saveError.message || "The registration review could not be saved.");
    } finally {
      setSavingId("");
    }
  };

  const downloadPdf = async (record) => {
    setPdfBusyId(record.id);
    setError("");
    try {
      const pdfRecord = await getFirebaseRegistrationPdf(record.id);
      if (pdfRecord.pdfSha256 !== record.pdfSha256 || Number(pdfRecord.pdfSizeBytes) !== Number(record.pdfSizeBytes)) {
        throw new Error("PDF metadata does not match the registration record.");
      }
      const blob = await getVerifiedRegistrationPdf({ ...record, ...pdfRecord });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBytes(bytes, registrationPdfFilename(record.playerName || record.answers?.name));
    } catch (pdfError) {
      setError(`${record.playerName || record.id}: ${pdfError.message || "PDF verification failed."}`);
    } finally {
      setPdfBusyId("");
    }
  };

  const openPreview = async (record) => {
    setPdfBusyId(record.id);
    setError("");
    try {
      const pdfRecord = await getFirebaseRegistrationPdf(record.id);
      if (pdfRecord.pdfSha256 !== record.pdfSha256 || Number(pdfRecord.pdfSizeBytes) !== Number(record.pdfSizeBytes)) {
        throw new Error("PDF metadata does not match the registration record.");
      }
      const blob = await getVerifiedRegistrationPdf({ ...record, ...pdfRecord });
      const url = URL.createObjectURL(blob);
      setPreview({ url, name: record.playerName || record.id, id: record.id });
    } catch (pdfError) {
      setError(`${record.playerName || record.id}: ${pdfError.message || "PDF verification failed."}`);
    } finally {
      setPdfBusyId("");
    }
  };

  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  return <section className="admin-registration-archive" aria-labelledby="admin-registrations-title">
    <div className="admin-registration-heading">
      <div>
        <span className="panel-kicker">GLC27 ADMIN / PLAYER RECORDS</span>
        <div id="admin-registrations-title"><ComicTitle as="h2">Registration <i>archive.</i></ComicTitle></div>
        <p>Private registration records and original PDF files. Access is restricted to the verified administrator account.</p>
      </div>
      <div className="admin-registration-total"><strong>{rows.length}</strong><span>SUBMISSIONS</span></div>
    </div>

    <div className="admin-registration-toolbar">
      <label className="admin-registration-search">Search<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, team or reference" /></label>
      <label className="admin-registration-filter">Status<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option>{STATUS_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <button type="button" className="small-control offline-safe" onClick={refresh} disabled={loading}>{loading ? "Loading…" : "Refresh ↻"}</button>
    </div>

    {statusMessage && <p className="admin-registration-message" role="status">{statusMessage}</p>}
    {error && <p className="admin-registration-error" role="alert">{error}</p>}
    {loading && !rows.length ? <p className="admin-registration-empty">Loading registration archive…</p> : null}
    {!loading && !rows.length && !error ? <p className="admin-registration-empty">No registrations have been submitted yet.</p> : null}
    {!loading && rows.length > 0 && !filteredRows.length ? <p className="admin-registration-empty">No registrations match this search or status filter.</p> : null}

    <div className="admin-registration-list">
      {filteredRows.map((record) => {
        const draft = getDraft(record);
        const answers = record.answers || {};
        const fields = Object.entries(answers).filter(([key, value]) => key in FIELD_LABELS && !(key === "guardianConsent" && Number(answers.age) >= 18));
        const statusLabel = STATUS_OPTIONS.find(([value]) => value === (record.status || "pending"))?.[1] || record.status || "Pending review";
        return <details className="admin-registration-card" key={record.id}>
          <summary>
            <span className="admin-registration-person"><b>{record.playerName || "Unnamed applicant"}</b><small>{record.playerEmail || "No email"} · {answers.teamName || (answers.played2026 === "No" ? "New player" : "Team not specified")}</small><small>{formatDate(record.submittedAt)} · {record.id}</small></span>
            <span className={`admin-registration-status status-${record.status || "pending"}`}>{statusLabel}</span>
          </summary>
          <div className="admin-registration-detail">
            <div className="admin-registration-facts">
              {fields.map(([key, value]) => <div className="admin-registration-fact" key={key}><span>{FIELD_LABELS[key]}</span><b>{displayValue(value)}</b></div>)}
            </div>
            <div className="admin-registration-file-row">
              <div><span>ORIGINAL REGISTRATION PDF</span><b>{formatBytes(record.pdfSizeBytes)} · SHA-256 verified on access</b><code>{record.pdfSha256 || "Missing SHA-256 fingerprint"}</code></div>
              <div className="admin-registration-file-actions">
                <button type="button" className="small-control" onClick={() => openPreview(record)} disabled={pdfBusyId === record.id}>{pdfBusyId === record.id ? "Verifying…" : "Preview PDF ↗"}</button>
                <button type="button" className="small-control" onClick={() => downloadPdf(record)} disabled={pdfBusyId === record.id}>Download PDF ↓</button>
              </div>
            </div>
            <div className="admin-registration-review">
              <div className="admin-registration-review-grid">
                <label>Review status<select value={draft.status} onChange={(event) => updateDraft(record, { status: event.target.value })}>{STATUS_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                <label>Internal admin notes<textarea rows="3" maxLength={1000} value={draft.adminNotes} onChange={(event) => updateDraft(record, { adminNotes: event.target.value })} placeholder="Internal notes (not visible to applicant)" /></label>
              </div>
              <div className="admin-registration-review-footer"><small>{record.reviewedAt ? `Last reviewed ${formatDate(record.reviewedAt)}${record.reviewedBy ? ` by ${record.reviewedBy}` : ""}` : "Not reviewed yet"}</small><button type="button" className="comic-button primary" onClick={() => saveReview(record)} disabled={savingId === record.id}>{savingId === record.id ? "Saving…" : "Save review ↗"}</button></div>
            </div>
          </div>
        </details>;
      })}
    </div>

    {preview && <div className="admin-registration-preview" role="dialog" aria-modal="true" aria-label={`PDF preview for ${preview.name}`}>
      <div className="admin-registration-preview-panel">
        <div className="admin-registration-preview-header"><div><span className="panel-kicker">PDF / VERIFIED COPY</span><b>{preview.name}</b></div><button type="button" className="modal-close-button close-button" onClick={closePreview}>Close ×</button></div>
        <iframe src={preview.url} title={`Registration PDF for ${preview.name}`} />
      </div>
    </div>}
  </section>;
}
