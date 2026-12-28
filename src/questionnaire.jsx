import { cloneElement, isValidElement, useEffect, useMemo, useRef, useState } from "react";
import { ComicTitle, SiteFrame } from "./components.jsx";
import { TEAMS } from "./data.js";
import {
  buildRegistrationPdf,
  pdfBytesToBase64,
  sha256Hex,
  getVerifiedRegistrationPdf,
  downloadPdfBytes,
  registrationPdfFilename,
  MAX_REGISTRATION_PDF_BYTES
} from "./registration-pdf.js";
import { lookupRegistrationStatus, prepareRegistrationSecurity, submitFirebaseRegistration } from "./firebase.js";

const TOURNAMENT_YEAR = 2027;
const OPEN_TEXT_LIMIT = 500;
const ADDITIONAL_NOTES_LIMIT = 1000;
const MONTHS = [4, 5, 6];
const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const AGE_OPTIONS = Array.from({ length: 9 }, (_, index) => String(index + 10));
const TEAM_OPTIONS = [...Object.values(TEAMS).map((team) => ({ value: team.code, label: team.name })), { value: "MAP", label: "MAP" }];
const COMMITTEE_AREAS = ["Match operations", "Scoring", "Team coordination", "Ground and logistics", "Photography / media", "Communications", "Other"];
const TIME_OPTIONS = [
  ["all-day", "I am available throughout the day"],
  ["time-range", "I have a specific time window"]
];

const makeInitialAnswers = () => ({
  name: "", email: "", age: "", dob: "", gender: "", personalPhone: "", guardianPhone: "",
  resides: "", cricketPosition: "", battingHand: "", bowlingStyle: "", yearsPlaying: "",
  played2026: "", teamName: "", tournamentSuggestion: "", cricketExperience: "",
  availabilityDates: [], availabilityTimeMode: "", dateAvailabilityDetails: "", availabilityNotes: "",
  committeeInterest: "", committeeEveryMatchDay: "", committeeNotice24Hours: "", committeeAreas: [], committeeExperience: "", otherNotes: "", website: "",
  acceptsAvailabilityPolicy: false, confirmsAccuracy: false, understandsSelection: false, contactConsent: false, guardianConsent: false
});

const dateKey = (year, month, day) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
const parseDateKey = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};
const dateLabel = (value, options = { day: "numeric", month: "short" }) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(parseDateKey(value));
const allTournamentDates = () => {
  const dates = [];
  const start = new Date(Date.UTC(TOURNAMENT_YEAR, 4, 1));
  const end = new Date(Date.UTC(TOURNAMENT_YEAR, 6, 20));
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    dates.push(dateKey(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }
  return dates;
};
const TOURNAMENT_DATES = allTournamentDates();
// Age on 1 May 2027 (tournament start) derived from DOB; the age select must match.
const derivedAge = (dob) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob || ""));
  if (!m) return null;
  const [, y, mo, d] = m.map(Number);
  let age = TOURNAMENT_YEAR - y;
  if (mo > 5 || (mo === 5 && d > 1)) age -= 1;
  return age;
};
const DATE_START = TOURNAMENT_DATES[0];
const DATE_END = TOURNAMENT_DATES[TOURNAMENT_DATES.length - 1];

function SectionHeading({ id, number, kicker, title, description, mark }) {
  return <header className="registration-section-heading">
    <div className="registration-section-heading-copy">
      <span className="registration-section-kicker">{number} / {kicker}</span>
      <h2 id={id}>{title}</h2>
      <p className="registration-section-subtitle">{description}</p>
    </div>
    <span className="registration-section-mark" aria-hidden="true">{mark}</span>
  </header>;
}

function Field({ id, label, required = false, help, error, children }) {
  return <div className={`registration-field ${error ? "has-error" : ""}`}>
    <label id={`${id}-label`} className="registration-field-label" htmlFor={id}>{label}{required && <i aria-hidden="true">*</i>}</label>
    {help && <small className="registration-field-help">{help}</small>}
    {isValidElement(children) ? cloneElement(children, { "aria-describedby": error ? `${id}-error` : undefined }) : children}
    {error && <span id={`${id}-error`} className="registration-field-error" role="alert"><b className="registration-error-bang" aria-hidden="true">!!!</b>{error}</span>}
  </div>;
}

function SelectField({ id, value, onChange, placeholder, options, invalid = false, required = true }) {
  return <select id={id} value={value} onChange={onChange} required={required} aria-invalid={invalid}>
    <option value="">{placeholder || "Select an option"}</option>
    {options.map((option) => <option key={option.value ?? option} value={option.value ?? option}>{option.label ?? option}</option>)}
  </select>;
}

function CalendarMonth({ month, selectedDates, rangeAnchor, onDateClick }) {
  const firstDay = new Date(Date.UTC(TOURNAMENT_YEAR, month, 1));
  const daysInMonth = new Date(Date.UTC(TOURNAMENT_YEAR, month + 1, 0)).getUTCDate();
  const mondayOffset = (firstDay.getUTCDay() + 6) % 7;
  const cells = [...Array(mondayOffset).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(firstDay);

  return <section className="registration-calendar-month" aria-label={monthName}>
    <h4>{monthName}</h4>
    <div className="registration-calendar-weekdays" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
    <div className="registration-calendar-grid">
      {cells.map((day, index) => {
        if (!day) return <span className="registration-calendar-empty" key={`empty-${index}`} />;
        const key = dateKey(TOURNAMENT_YEAR, month, day);
        const unavailable = key < DATE_START || key > DATE_END;
        const selected = selectedDates.includes(key);
        const anchor = key === rangeAnchor;
        return <button
          type="button"
          key={key}
          disabled={unavailable}
          className={`registration-calendar-day ${selected ? "is-selected" : ""} ${anchor ? "is-anchor" : ""} ${unavailable ? "is-out-of-range" : ""}`}
          aria-pressed={selected}
          aria-label={`${dateLabel(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${unavailable ? ", unavailable" : selected ? ", selected" : ", not selected"}`}
          title={unavailable ? "Outside the registration period" : dateLabel(key, { day: "numeric", month: "long" })}
          onClick={(event) => onDateClick(key, event)}
        >
          {day}
          {selected && <span className="registration-calendar-check" aria-hidden="true">✓</span>}
        </button>;
      })}
    </div>
  </section>;
}

function DateSelector({ id, value, onChange, error }) {
  const [rangeAnchor, setRangeAnchor] = useState("");
  const rangeAnchorRef = useRef("");
  const clickTimerRef = useRef(null);
  const lastTapRef = useRef({ key: "", at: 0 });
  const selectedDates = value || [];
  useEffect(() => () => window.clearTimeout(clickTimerRef.current), []);

  const handleDateClick = (key, event) => {
    if (key < DATE_START || key > DATE_END) return;
    const now = Date.now();
    const isDoubleClick = event.detail >= 2 || (lastTapRef.current.key === key && now - lastTapRef.current.at < 650);
    if (isDoubleClick) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
      const anchor = rangeAnchorRef.current || key;
      const start = anchor < key ? anchor : key;
      const end = anchor < key ? key : anchor;
      onChange([...new Set([...selectedDates, ...TOURNAMENT_DATES.filter((date) => date >= start && date <= end)])].sort());
      rangeAnchorRef.current = key;
      setRangeAnchor(key);
      lastTapRef.current = { key: "", at: 0 };
      return;
    }

    lastTapRef.current = { key, at: now };
    const next = new Set(selectedDates);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange([...next].sort());

    if (!rangeAnchorRef.current) {
      rangeAnchorRef.current = key;
      setRangeAnchor(key);
      return;
    }
    if (key === rangeAnchorRef.current) return;

    window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      rangeAnchorRef.current = key;
      setRangeAnchor(key);
      clickTimerRef.current = null;
    }, 650);
  };

  const selectedPreview = selectedDates.slice(0, 8).map((date) => dateLabel(date)).join(" · ");
  return <div id={id} role="group" aria-labelledby={`${id}-label`} className={`registration-date-selector ${error ? "has-error" : ""}`}>
    <div className="registration-calendar-instructions">
      <span className="calendar-instruction-icon" aria-hidden="true">▦</span>
      <p><b>Select dates individually</b> to add or remove them. To select a continuous range, click the first date once, then double-click the last date. On a phone, double-tap the last date. <strong>21–31 July are outside the selection period.</strong></p>
    </div>
    <div className="registration-calendar-months">
      {MONTHS.map((month) => <CalendarMonth key={month} month={month} selectedDates={selectedDates} rangeAnchor={rangeAnchor} onDateClick={handleDateClick} />)}
    </div>
    <div className="registration-date-summary">
      <div><strong>{selectedDates.length}</strong><span>DATE{selectedDates.length === 1 ? "" : "S"} SELECTED</span></div>
      <p>{selectedDates.length ? `${selectedPreview}${selectedDates.length > 8 ? ` · +${selectedDates.length - 8} more` : ""}` : "No dates selected yet."}</p>
      {selectedDates.length > 0 && <button type="button" className="registration-clear-dates" onClick={() => { window.clearTimeout(clickTimerRef.current); clickTimerRef.current = null; lastTapRef.current = { key: "", at: 0 }; onChange([]); rangeAnchorRef.current = ""; setRangeAnchor(""); }}>Clear dates</button>}
    </div>
    {error && <span className="registration-field-error" role="alert"><b className="registration-error-bang" aria-hidden="true">!!!</b>{error}</span>}
  </div>;
}

function CricketGraphic() {
  return <svg viewBox="0 0 260 210" role="img" aria-label="Illustration of a cricket bat and ball" className="registration-hero-graphic">
    <defs><pattern id="registration-dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#17140f" opacity=".28" /></pattern></defs>
    <path d="M28 158 145 36l30 27L58 187Z" fill="#fff8e9" stroke="#17140f" strokeWidth="7" strokeLinejoin="round" />
    <path d="m145 36 17-19 30 27-17 19Z" fill="#b8dcff" stroke="#17140f" strokeWidth="7" strokeLinejoin="round" />
    <path d="m35 164 116-118" stroke="#b68a54" strokeWidth="5" strokeLinecap="round" />
    <circle cx="190" cy="142" r="37" fill="#ff5d55" stroke="#17140f" strokeWidth="7" />
    <path d="M173 112c18 12 27 35 20 60m-33-39c15 1 31 12 39 27" fill="none" stroke="#fff8e9" strokeWidth="4" strokeLinecap="round" />
    <path d="m15 46 15-7 2-17 10 14 17-2-11 13 6 16-16-8-14 9 3-17Z" fill="#b8e8c8" stroke="#17140f" strokeWidth="4" strokeLinejoin="round" />
    <path d="m210 31 8-2 4-10 5 10 11 2-9 7 2 11-9-6-10 5 3-11Z" fill="#d7c2ff" stroke="#17140f" strokeWidth="3" strokeLinejoin="round" />
    <path d="M78 193c26 10 48 10 67 0" fill="none" stroke="#17140f" strokeWidth="5" strokeLinecap="round" />
    <path d="M25 194h208" stroke="url(#registration-dots)" strokeWidth="13" />
  </svg>;
}


const STATUS_TEXT = {
  pending: ["With the organisers", "We've got your form. Sit tight."],
  approved: ["Approved", "You're in the pool. Final acceptance is still to come."],
  accepted: ["Accepted", "You're in. See you out there."],
  changes_requested: ["Needs a fix", "The organisers will message you about what to change."],
  rejected: ["Not selected", "Thanks for putting your name down."]
};
function CopyIdButton({ value, label = "Copy Application ID" }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  };
  return <button type="button" className="comic-button copy-id-button" onClick={copy} aria-live="polite">{copied ? "Copied ✓" : label}</button>;
}
function ShareRegistrationButton() {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: "GLC27 Registration", text: "Register for Gala Luxuria Cup 2027", url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch {}
  };
  return <button type="button" className="comic-button share-registration-button" onClick={share}>{copied ? "Link copied ✓" : "Share registration link"}</button>;
}
function StatusLookup() {
  const [identifier, setIdentifier] = useState("");
  const [dob, setDob] = useState("");
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const check = async (event) => {
    event.preventDefault(); setBusy(true); setMessage(""); setResult(null);
    try {
      const found = await lookupRegistrationStatus(identifier, dob);
      if (!found) setMessage("No match. Check the Application ID and date of birth, or message the organisers.");
      else setResult(found);
    } catch (error) { setMessage(error.message || "Couldn't check just now. Try again."); }
    finally { setBusy(false); }
  };
  const text = result ? (STATUS_TEXT[result.status] || STATUS_TEXT.pending) : null;
  return <section className="status-lookup comic-panel paper-panel" aria-labelledby="status-lookup-title">
    <div><span className="panel-kicker">ALREADY REGISTERED?</span><h2 id="status-lookup-title">Check your status</h2>
    <p>Your Application ID, plus the date of birth you registered with.</p></div>
    <form onSubmit={check}>
      <label>Application ID<input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="GLC27-APP-…" autoComplete="off" required /></label>
      <label>Date of birth<input type="date" value={dob} onChange={(e) => setDob(e.target.value)} autoComplete="bday" required /></label>
      <button className="comic-button primary" type="submit" disabled={busy}>{busy ? "Checking…" : "Check status"}</button>
    </form>
    {message && <p className="status-lookup-message" role="alert">{message}</p>}
    {result && <div className="status-lookup-result" role="status">
      <b>{text[0]}</b><p>{text[1]}</p>
      <dl>
        <div><dt>Application ID</dt><dd>{result.applicationId}</dd></div>
        <div><dt>Registration no.</dt><dd>{result.registrationNumber}</dd></div>
        {result.temporaryPlayerId && !result.playerId && <div><dt>Temporary ID</dt><dd>{result.temporaryPlayerId}</dd></div>}
        {result.playerId && <div><dt>Player ID</dt><dd>{result.playerId}</dd></div>}
        <div><dt>Copy</dt><dd><CopyIdButton value={result.applicationId} /></dd></div>
        <div><dt>Submitted</dt><dd>{new Date(result.submittedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</dd></div>
      </dl>
    </div>}
  </section>;
}

export default function QuestionnairePage() {
  const [answers, setAnswers] = useState(makeInitialAnswers);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submission, setSubmission] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState("");
  const [securityIssue, setSecurityIssue] = useState("");
  const [securityRetrying, setSecurityRetrying] = useState(false);

  useEffect(() => {
    let active = true;
    const warmSecurity = async () => {
      try {
        await prepareRegistrationSecurity();
        if (active) setSecurityIssue("");
      } catch (error) {
        console.warn("[GLC27] Registration security preflight failed.", error);
        if (active) setSecurityIssue(error.message || "Secure verification could not be prepared.");
      }
    };
    void warmSecurity();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void warmSecurity();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleVisibility);
    };
  }, []);

  const retryRegistrationSecurity = async () => {
    setSecurityRetrying(true);
    setSecurityIssue("");
    try {
      await prepareRegistrationSecurity();
    } catch (error) {
      setSecurityIssue(error.message || "Secure verification could not be prepared.");
    } finally {
      setSecurityRetrying(false);
    }
  };

  const update = (id, value) => {
    setAnswers((current) => {
      const next = { ...current, [id]: value };
      if (id === "availabilityTimeMode" && value !== "time-range") next.dateAvailabilityDetails = "";
      if (id === "played2026" && value !== "Yes") next.teamName = "";
      if (id === "committeeInterest" && value !== "Yes") { next.committeeEveryMatchDay = ""; next.committeeNotice24Hours = ""; next.committeeAreas = []; next.committeeExperience = ""; }
      if ((id === "age" && Number(value) >= 18) || (id === "dob" && (derivedAge(value) ?? 0) >= 18)) next.guardianConsent = false;
      return next;
    });
    setErrors((current) => ({ ...current, [id]: "" }));
    setStatus("");
  };

  const requiredChecks = useMemo(() => {
    const ids = ["name", "email", "age", "dob", "gender", "personalPhone", "guardianPhone", "resides", "cricketPosition", "battingHand", "bowlingStyle", "played2026", "availabilityDates", "availabilityTimeMode", "committeeInterest", "acceptsAvailabilityPolicy", "confirmsAccuracy", "understandsSelection", "contactConsent"];
    if (answers.played2026 === "Yes") ids.push("teamName");
    if (answers.availabilityTimeMode === "time-range") ids.push("dateAvailabilityDetails");
    if (answers.committeeInterest === "Yes") ids.push("committeeEveryMatchDay", "committeeNotice24Hours", "committeeAreas");
    const effAge = derivedAge(answers.dob) ?? Number(answers.age);
    if (effAge < 18 && effAge >= 10) ids.push("guardianConsent");
    return ids;
  }, [answers]);
  const completedCount = requiredChecks.filter((id) => {
    const value = answers[id];
    return Array.isArray(value) ? value.length > 0 : typeof value === "boolean" ? value : String(value ?? "").trim().length > 0;
  }).length;
  const progress = Math.round((completedCount / requiredChecks.length) * 100);

  const validate = () => {
    const next = {};
    const required = ["name", "email", "age", "dob", "gender", "personalPhone", "guardianPhone", "resides", "cricketPosition", "battingHand", "bowlingStyle", "played2026", "committeeInterest"];
    required.forEach((id) => { if (!String(answers[id] ?? "").trim()) next[id] = "This field is required."; });
    if (answers.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answers.email.trim())) next.email = "Enter a valid email address.";
    if (String(answers.name || "").length > 120) next.name = "Use 120 characters or fewer.";
    if (String(answers.email || "").length > 254) next.email = "Use 254 characters or fewer.";
    const effAge = derivedAge(answers.dob);
    if (answers.dob && effAge == null) next.dob = "Enter a valid date of birth.";
    if (effAge != null && (effAge < 10 || effAge > 18)) next.dob = "GLC27 registration is for ages 10 to 18 on 1 May 2027.";
    else if (effAge != null && answers.age && Number(answers.age) !== effAge) next.age = `Age must match date of birth (${effAge} on 1 May 2027).`;
    if (answers.personalPhone && (answers.personalPhone.replace(/[^0-9]/g, "").length < 7 || answers.personalPhone.length > 40 || /[A-Za-z]/.test(answers.personalPhone))) next.personalPhone = "Enter a valid phone number.";
    for (const [id, limit] of Object.entries({
      tournamentSuggestion: OPEN_TEXT_LIMIT,
      cricketExperience: OPEN_TEXT_LIMIT,
      dateAvailabilityDetails: OPEN_TEXT_LIMIT,
      availabilityNotes: OPEN_TEXT_LIMIT,
      committeeExperience: OPEN_TEXT_LIMIT,
      otherNotes: ADDITIONAL_NOTES_LIMIT
    })) {
      if (String(answers[id] || "").length > limit) next[id] = `Use ${limit.toLocaleString("en-IN")} characters or fewer.`;
    }
    if (answers.guardianPhone && (answers.guardianPhone.replace(/[^0-9]/g, "").length < 7 || answers.guardianPhone.length > 40 || /[A-Za-z]/.test(answers.guardianPhone))) next.guardianPhone = "Enter a valid phone number.";
    if (answers.played2026 === "Yes" && !answers.teamName) next.teamName = "Select the team you represented in 2026.";
    if (!answers.availabilityDates.length) next.availabilityDates = "Select at least one date from the calendar.";
    if (answers.availabilityDates.some((date) => !TOURNAMENT_DATES.includes(date))) next.availabilityDates = "Remove dates outside the registration period.";
    if (!answers.availabilityTimeMode) next.availabilityTimeMode = "Choose your availability time option.";
    if (answers.availabilityTimeMode === "time-range" && !answers.dateAvailabilityDetails.trim()) next.dateAvailabilityDetails = "Explain your available hours separately for each selected date.";
    if (answers.committeeInterest === "Yes") {
      if (answers.committeeEveryMatchDay !== "Yes") next.committeeEveryMatchDay = "Committee applicants must be available on every match day for the stated hours.";
      if (answers.committeeNotice24Hours !== "Yes") next.committeeNotice24Hours = "Committee applicants must be available with at least 24 hours' notice.";
      if (!answers.committeeAreas.length) next.committeeAreas = "Select at least one area you can help with.";
    }
    if (((derivedAge(answers.dob) ?? Number(answers.age)) < 18) && !answers.guardianConsent) next.guardianConsent = "A parent or guardian must agree to this registration.";
    if (!answers.acceptsAvailabilityPolicy) next.acceptsAvailabilityPolicy = "You must accept the availability and scheduling commitment.";
    if (!answers.confirmsAccuracy) next.confirmsAccuracy = "Please confirm that your details are accurate.";
    if (!answers.understandsSelection) next.understandsSelection = "Please acknowledge this statement.";
    if (!answers.contactConsent) next.contactConsent = "Please provide consent for tournament-related contact.";
    setErrors(next);
    return next;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      setStatus("Please review the highlighted sections and complete the missing information.");
      window.requestAnimationFrame(() => {
        const bad = document.querySelector(".registration-field.has-error, .registration-date-selector.has-error, .registration-time-block.has-error, .registration-consent-card.has-error, .registration-declarations label.has-error");
        bad?.scrollIntoView?.({ behavior: "smooth", block: "center" });
        bad?.querySelector?.("input, select, textarea, button")?.focus?.({ preventScroll: true });
      });
      return;
    }

    setSaving(true);
    setStatus("");
    setDeliveryStatus("");
    let localSubmission = null;
    try {
      // The honeypot is never stored. A filled value is treated as automated traffic.
      if (String(answers.website || "").trim()) {
        setSubmitted(true);
        setDeliveryStatus("Thank you. Your response has been recorded.");
        return;
      }

      if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random generation is unavailable in this browser. Please use a current browser to register.");
      const randomPart = [...globalThis.crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
      const id = `GLC27-${TOURNAMENT_YEAR}-${Date.now().toString(36).toUpperCase()}-${randomPart}`;
      const applicationId = `GLC27-APP-${randomPart}`;
      const nameParts = String(answers.name || "").trim().split(/\s+/).filter(Boolean);
      const initials = ((nameParts[0]?.[0] || "X") + (nameParts.length > 1 ? nameParts[nameParts.length - 1][0] : nameParts[0]?.[1] || "X")).toUpperCase().replace(/[^A-Z]/g, "X");
      const birthYear = String(answers.dob || "").slice(0, 4);
      if (!/^\d{4}$/.test(birthYear)) throw new Error("A valid date of birth is required to generate your registration number.");
      const random = globalThis.crypto.getRandomValues(new Uint8Array(5));
      const suffixLetters = String.fromCharCode(65 + random[0] % 26, 65 + random[1] % 26);
      const suffixDigits = `${random[2] % 10}${random[3] % 10}${random[4] % 10}`;
      const registrationNumber = `GLC${initials}${birthYear}27-${suffixLetters}-${suffixDigits}`;
      const submittedAt = new Date().toISOString();
      const payload = { id, applicationId, registrationNumber, submittedAt, year: TOURNAMENT_YEAR, answers: { ...answers } };
      const pdfBytes = buildRegistrationPdf(payload);
      if (pdfBytes.byteLength > MAX_REGISTRATION_PDF_BYTES) {
        throw new Error("Your generated registration PDF exceeds the 1 MB limit. Please shorten the optional written responses and try again.");
      }
      if (new TextDecoder("ascii").decode(pdfBytes.subarray(0, 5)) !== "%PDF-") {
        throw new Error("The registration PDF could not be validated. Please try again.");
      }

      const pdfBase64 = pdfBytesToBase64(pdfBytes);
      const pdfSha256 = await sha256Hex(pdfBytes);
      localSubmission = {
        ...payload,
        pdfEncoding: "base64",
        pdfContentType: "application/pdf",
        pdfBase64,
        pdfSizeBytes: pdfBytes.byteLength,
        pdfSha256
      };
      setSubmission(localSubmission);

      const storedAnswers = { ...payload.answers, name: String(payload.answers.name).trim(), email: String(payload.answers.email).trim().toLowerCase() };
      delete storedAnswers.website;
      if (!storedAnswers.committeeAreas?.length) delete storedAnswers.committeeAreas;
      const record = {
        id,
        applicationId,
        registrationNumber,
        schemaVersion: 1,
        submittedAt: Date.now(),
        submittedAtIso: submittedAt,
        status: "pending",
        playerName: String(answers.name).trim(),
        playerEmail: String(answers.email).trim().toLowerCase(),
        answers: storedAnswers,
        pdfEncoding: "base64",
        pdfContentType: "application/pdf",
        pdfSizeBytes: pdfBytes.byteLength,
        pdfSha256,
        pdfBase64
      };

      await submitFirebaseRegistration(record);
      setSubmitted(true);
      setDeliveryStatus("Saved. Keep your Application ID safe, you will need it with your date of birth to check your status.");
    } catch (error) {
      console.error("Registration archive submission failed.", error);
      if (localSubmission && error.code !== "duplicate-email") {
        setDeliveryStatus("Your PDF is ready to download, but the registration has not been confirmed as saved. Please download the PDF and contact the organisers.");
      }
      setStatus(error.message || "Your registration could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const downloadPdf = async () => {
    if (!submission) return;
    try {
      const blob = await getVerifiedRegistrationPdf(submission);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBytes(bytes, registrationPdfFilename(submission.answers?.name));
    } catch (error) {
      console.error("Could not verify or download the registration PDF.", error);
      setDeliveryStatus(error.message || "The PDF could not be verified. Please submit the form again.");
    }
  };

  const startAnother = () => {
    setAnswers(makeInitialAnswers());
    setErrors({});
    setStatus("");
    setSubmitted(false);
    setSubmission(null);
    setDeliveryStatus("");
  };

  return <SiteFrame active="questionnaire">
    <main className="section-wrap page-section questionnaire-page registration-page">
      <section className="registration-hero">
        <div className="registration-hero-copy">
          <span className="eyebrow">GALA LUXURIA CUP / 2027</span>
          <ComicTitle>Registration for GLC27.</ComicTitle>
          <p>Fill this in, pick your dates, and you are in the mix for GLC27.</p>
          <div className="registration-hero-tags"><span>01 MAY - 20 JUL 2027</span><span>PLAYER REGISTRATION</span><span>{Math.max(0, Math.ceil((Date.UTC(2027,4,1)-Date.now())/86400000))} DAYS TO 1 MAY</span></div>
        </div>
        <div className="registration-hero-art"><CricketGraphic /><span className="registration-art-burst">PLAY<br />BALL!</span></div>
      </section>
      <StatusLookup />

      {submitted ? <section className="registration-success comic-panel paper-panel" role="status">
        <div className="confetti-burst" aria-hidden="true">{Array.from({length:24},(_,i)=><i key={i} style={{"--i":i}} />)}</div><div className="registration-success-art" aria-hidden="true">✓</div>
        <span className="panel-kicker">GLC27 / REGISTRATION</span>
        <ComicTitle as="h2">Registration submitted.</ComicTitle>
        <p>{submission ? "Form\u2019s in. Download your PDF and keep your Application ID safe." : "Thank you. Your response has been received."}</p>
        {submission && <div className="registration-success-meta"><span>APPLICATION ID</span><strong>{submission.applicationId}</strong><span>REGISTRATION NO.</span><strong>{submission.registrationNumber}</strong><span>Keep your Application ID safe. Use it with your date of birth to check your status above.</span></div>}
        <div className="registration-success-actions">
          {submission && <button className="comic-button primary" type="button" onClick={downloadPdf}>Download PDF ↓</button>}
          {submission && <CopyIdButton value={submission.applicationId} />}
          <ShareRegistrationButton />
          <button className="comic-button registration-new-button" type="button" onClick={startAnother}>Start another registration</button>
        </div>
        {deliveryStatus && <p className="registration-submit-status is-success" role="status">{deliveryStatus}</p>}
      </section> : <section className="registration-form-shell comic-panel paper-panel">
        <div className="registration-form-topline">
          <div><span className="panel-kicker">PLAYER REGISTRATION</span><h2>GLC27 REGISTRATION FORM</h2><p>Complete all required fields. Your information will be used for GLC27 registration, selection, scheduling and tournament-related communication.</p></div>
          <div className="registration-progress"><strong>{progress}%</strong><span>COMPLETED</span></div>
        </div>
        <div className="registration-progress-track"><span style={{ width: `${progress}%` }} /></div>

        <form className="registration-form" onSubmit={submit} noValidate>
          <div className="registration-honeypot" aria-hidden="true"><label htmlFor="reg-website">Leave this field empty</label><input id="reg-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={answers.website} onChange={(event) => update("website", event.target.value)} /></div>
          <section className="registration-section registration-section-personal" aria-labelledby="registration-personal-title">
            <SectionHeading id="registration-personal-title" number="01" kicker="PLAYER IDENTITY" title="Personal information" description="Your basic details and a reliable way for the organisers to reach you." mark="ID" />
            <div className="registration-field-grid two-columns">
              <Field id="reg-name" label="Full name" required error={errors.name}><input id="reg-name" type="text" autoComplete="name" maxLength={120} value={answers.name} onChange={(event) => update("name", event.target.value)} aria-invalid={!!errors.name} placeholder="Enter your full name" /></Field>
              <Field id="reg-email" label="Email address" required help="The organisers may use this address for registration-related communication." error={errors.email}><input id="reg-email" type="email" inputMode="email" autoComplete="email" maxLength={254} value={answers.email} onChange={(event) => update("email", event.target.value)} aria-invalid={!!errors.email} placeholder="you@example.com" /></Field>
              <Field id="reg-age" label="Age" required error={errors.age}><SelectField id="reg-age" value={answers.age} onChange={(event) => update("age", event.target.value)} placeholder="Select age" options={AGE_OPTIONS} invalid={!!errors.age} /></Field>
              <Field id="reg-dob" label="Date of birth" required error={errors.dob}><input id="reg-dob" type="date" min="2008-05-02" max="2017-05-01" value={answers.dob} onChange={(event) => update("dob", event.target.value)} aria-invalid={!!errors.dob} /></Field>
              <Field id="reg-gender" label="Gender" required error={errors.gender}><SelectField id="reg-gender" value={answers.gender} onChange={(event) => update("gender", event.target.value)} placeholder="Select gender" options={["Male", "Female"]} invalid={!!errors.gender} /></Field>
              <Field id="reg-personal-phone" label="Phone number (personal)" required help="Include the country code when needed." error={errors.personalPhone}><input id="reg-personal-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} value={answers.personalPhone} onChange={(event) => update("personalPhone", event.target.value)} aria-invalid={!!errors.personalPhone} placeholder="e.g. +91 98765 43210" /></Field>
              <Field id="reg-guardian-phone" label="Phone number (guardian)" required help="A parent or guardian's reachable number." error={errors.guardianPhone}><input id="reg-guardian-phone" type="tel" inputMode="tel" maxLength={40} value={answers.guardianPhone} onChange={(event) => update("guardianPhone", event.target.value)} aria-invalid={!!errors.guardianPhone} placeholder="Guardian's contact number" /></Field>
            </div>
          </section>

          <section className="registration-section registration-section-cricket" aria-labelledby="registration-cricket-title">
            <SectionHeading id="registration-cricket-title" number="02" kicker="CLUB & CRICKET PROFILE" title="Your cricketing profile" description="Tell us where you play and the role you bring to the side." mark="XI" />
            <div className="registration-field-grid two-columns">
              <Field id="reg-resides" label="Do you reside in Gala Luxuria?" required error={errors.resides}>
                <div id="reg-resides" role="group" aria-labelledby="reg-resides-label" className="registration-choice-row"><label className={answers.resides === "Yes" ? "is-active" : ""}><input type="radio" name="resides" value="Yes" checked={answers.resides === "Yes"} onChange={() => update("resides", "Yes")} />Yes</label><label className={answers.resides === "No" ? "is-active" : ""}><input type="radio" name="resides" value="No" checked={answers.resides === "No"} onChange={() => update("resides", "No")} />No</label></div>
              </Field>
              <Field id="reg-position" label="Cricket position" required help="Choose your main playing role." error={errors.cricketPosition}>
                <SelectField id="reg-position" value={answers.cricketPosition} onChange={(event) => update("cricketPosition", event.target.value)} placeholder="Choose your role" options={["Batter", "Bowler", "All-rounder"]} invalid={!!errors.cricketPosition} />
              </Field>
              <Field id="reg-batting-hand" label="Batting hand" required error={errors.battingHand}>
                <SelectField id="reg-batting-hand" value={answers.battingHand} onChange={(event) => update("battingHand", event.target.value)} placeholder="Select batting hand" options={["Right-handed", "Left-handed"]} invalid={!!errors.battingHand} />
              </Field>
              <Field id="reg-bowling-style" label="Bowling style" required error={errors.bowlingStyle}>
                <SelectField id="reg-bowling-style" value={answers.bowlingStyle} onChange={(event) => update("bowlingStyle", event.target.value)} placeholder="Select bowling style" options={["Fast", "Medium pace", "Spin", "Do not bowl"]} invalid={!!errors.bowlingStyle} />
              </Field>
              <Field id="reg-years-playing" label="How long have you played cricket?" help="Optional — helps us understand your experience.">
                <SelectField id="reg-years-playing" value={answers.yearsPlaying} onChange={(event) => update("yearsPlaying", event.target.value)} placeholder="Select experience" options={["Less than 1 year", "1–3 years", "3–5 years", "More than 5 years"]} required={false} />
              </Field>
              <Field id="reg-played-2026" label="Did you play in GLT10CUP 2026?" required error={errors.played2026}>
                <div id="reg-played-2026" role="group" aria-labelledby="reg-played-2026-label" className="registration-choice-row"><label className={answers.played2026 === "Yes" ? "is-active" : ""}><input type="radio" name="played2026" value="Yes" checked={answers.played2026 === "Yes"} onChange={() => update("played2026", "Yes")} />Yes</label><label className={answers.played2026 === "No" ? "is-active" : ""}><input type="radio" name="played2026" value="No" checked={answers.played2026 === "No"} onChange={() => setAnswers((current) => ({ ...current, played2026: "No", teamName: "", tournamentSuggestion: "" }))} />No</label></div>
              </Field>
            </div>
            {answers.played2026 === "Yes" && <div className="registration-conditional-panel">
              <div className="registration-conditional-title"><span>GLT10CUP 2026</span><b>Previous tournament details</b><small>Select the team you represented and leave any feedback for the organisers.</small></div>
              <div className="registration-field-grid two-columns">
                <Field id="reg-team-name" label="Team name" required error={errors.teamName}><SelectField id="reg-team-name" value={answers.teamName} onChange={(event) => update("teamName", event.target.value)} placeholder="Select your 2026 team" options={TEAM_OPTIONS} invalid={!!errors.teamName} /></Field>
                <Field id="reg-tournament-suggestion" label="Feedback / suggestions" help={`Optional — ${OPEN_TEXT_LIMIT} characters maximum.`}><textarea id="reg-tournament-suggestion" rows="3" value={answers.tournamentSuggestion} onChange={(event) => update("tournamentSuggestion", event.target.value)} placeholder="Your feedback or suggestions..." maxLength={OPEN_TEXT_LIMIT} /></Field>
              </div>
            </div>}
            <Field id="reg-cricket-experience" label="Cricket experience / achievements" help={`Optional — ${OPEN_TEXT_LIMIT} characters maximum.`}>
              <textarea id="reg-cricket-experience" rows="3" value={answers.cricketExperience} onChange={(event) => update("cricketExperience", event.target.value)} placeholder="A little about your cricket background..." maxLength={OPEN_TEXT_LIMIT} />
            </Field>
          </section>

          <section className="registration-section registration-section-availability" aria-labelledby="registration-availability-title">
            <SectionHeading id="registration-availability-title" number="03" kicker="DATES, TIMES & VOLUNTEERING" title="Availability and committee interest" description="Choose every date you can commit to and tell us whether you would also consider helping organise the tournament." mark="CAL" />
            <Field id="registration-dates" label="Availability dates" required help="Select as many dates as you can attend between 1 May and 20 July 2027." error={errors.availabilityDates}>
              <DateSelector id="registration-dates" value={answers.availabilityDates} onChange={(value) => update("availabilityDates", value)} error={errors.availabilityDates} />
            </Field>
            <div className={`registration-time-block ${errors.availabilityTimeMode || errors.dateAvailabilityDetails ? "has-error" : ""}`}>
              <div className="registration-time-heading"><span>TIME AVAILABILITY</span><b>What hours can you be present?</b><small>Your time selection applies to every date you selected above.</small></div>
              <div className="registration-time-options">{TIME_OPTIONS.map(([value, label]) => <label key={value} className={answers.availabilityTimeMode === value ? "is-active" : ""}><input type="radio" name="availability-time-mode" value={value} checked={answers.availabilityTimeMode === value} onChange={() => update("availabilityTimeMode", value)} /><span>{label}</span></label>)}</div>
              {errors.availabilityTimeMode && <span className="registration-field-error" role="alert"><b className="registration-error-bang" aria-hidden="true">!!!</b>{errors.availabilityTimeMode}</span>}
              {answers.availabilityTimeMode === "time-range" && <Field id="reg-date-availability-details" label="Availability for each selected date" required help={`List each date and the hours you are free. ${OPEN_TEXT_LIMIT} characters maximum.`} error={errors.dateAvailabilityDetails}><textarea id="reg-date-availability-details" rows="5" value={answers.dateAvailabilityDetails} onChange={(event) => update("dateAvailabilityDetails", event.target.value)} aria-invalid={!!errors.dateAvailabilityDetails} maxLength={OPEN_TEXT_LIMIT} placeholder={`For example:\n5 May - 3:00 PM onwards\n8 May - 10:00 AM to 6:00 PM\n12 May - unavailable until 4:00 PM`} /></Field>}
            </div>
            <Field id="reg-availability-notes" label="Any other availability notes?" help={`Optional — ${OPEN_TEXT_LIMIT} characters maximum.`}>
              <textarea id="reg-availability-notes" rows="3" value={answers.availabilityNotes} onChange={(event) => update("availabilityNotes", event.target.value)} placeholder="Additional scheduling information..." maxLength={OPEN_TEXT_LIMIT} />
            </Field>

            <div className="registration-committee-panel">
              <div className="registration-committee-heading"><span>OPTIONAL APPLICATION</span><h3>Would you also like to join the organising committee?</h3><p>Apply to help run GLC27. If you apply for both roles and are not selected for the playing squad, you will automatically be added to the organising committee.</p></div>
              <Field id="reg-committee-interest" label="Apply for the organising committee as well?" required error={errors.committeeInterest}>
                <div id="reg-committee-interest" role="group" aria-labelledby="reg-committee-interest-label" className="registration-choice-row"><label className={answers.committeeInterest === "Yes" ? "is-active" : ""}><input type="radio" name="committee-interest" value="Yes" checked={answers.committeeInterest === "Yes"} onChange={() => update("committeeInterest", "Yes")} />Yes, I would like to apply</label><label className={answers.committeeInterest === "No" ? "is-active" : ""}><input type="radio" name="committee-interest" value="No" checked={answers.committeeInterest === "No"} onChange={() => setAnswers((current) => ({ ...current, committeeInterest: "No", committeeEveryMatchDay: "", committeeNotice24Hours: "", committeeAreas: [], committeeExperience: "" }))} />No, player registration only</label></div>
              </Field>
              {answers.committeeInterest === "Yes" && <div className="registration-committee-details">
                <p className="registration-committee-requirements">Committee members must be available on every match day, arrive at least <strong>1 hour before the match</strong> and remain for at least <strong>30 minutes after it ends</strong>. They must also be able to attend on other days with at least <strong>24 hours' notice</strong>.</p>
                <Field id="reg-committee-match-day" label="Can you commit to every match day, 1 hour before the match and 30 minutes after it?" required error={errors.committeeEveryMatchDay}>
                  <div className="registration-choice-row"><label className={answers.committeeEveryMatchDay === "Yes" ? "is-active" : ""}><input type="radio" name="committee-match-day" value="Yes" checked={answers.committeeEveryMatchDay === "Yes"} onChange={() => update("committeeEveryMatchDay", "Yes")} />Yes</label><label className={answers.committeeEveryMatchDay === "No" ? "is-active" : ""}><input type="radio" name="committee-match-day" value="No" checked={answers.committeeEveryMatchDay === "No"} onChange={() => update("committeeEveryMatchDay", "No")} />No</label></div>
                </Field>
                <Field id="reg-committee-notice" label="Can you be available on another day with at least 24 hours' notice?" required error={errors.committeeNotice24Hours}>
                  <div className="registration-choice-row"><label className={answers.committeeNotice24Hours === "Yes" ? "is-active" : ""}><input type="radio" name="committee-notice" value="Yes" checked={answers.committeeNotice24Hours === "Yes"} onChange={() => update("committeeNotice24Hours", "Yes")} />Yes</label><label className={answers.committeeNotice24Hours === "No" ? "is-active" : ""}><input type="radio" name="committee-notice" value="No" checked={answers.committeeNotice24Hours === "No"} onChange={() => update("committeeNotice24Hours", "No")} />No</label></div>
                </Field>
                <Field id="reg-committee-areas" label="Which areas would you be comfortable helping with?" required help="Select all that apply." error={errors.committeeAreas}>
                  <div className="registration-check-grid">{COMMITTEE_AREAS.map((area) => <label key={area} className={answers.committeeAreas.includes(area) ? "is-active" : ""}><input type="checkbox" checked={answers.committeeAreas.includes(area)} onChange={(event) => update("committeeAreas", event.target.checked ? [...answers.committeeAreas, area] : answers.committeeAreas.filter((item) => item !== area))} />{area}</label>)}</div>
                </Field>
                <Field id="reg-committee-experience" label="Relevant skills or experience" help={`Optional — ${OPEN_TEXT_LIMIT} characters maximum.`}><textarea id="reg-committee-experience" rows="3" value={answers.committeeExperience} onChange={(event) => update("committeeExperience", event.target.value)} placeholder="For example: scoring, event planning, photography, coordination..." maxLength={OPEN_TEXT_LIMIT} /></Field>
              </div>}
            </div>
          </section>

          <section className="registration-section registration-section-policy" aria-labelledby="registration-policy-title">
            <SectionHeading id="registration-policy-title" number="04" kicker="READ BEFORE SUBMITTING" title="Availability & scheduling commitment" description="Read this properly. It matters." mark="!" />
            <div className="registration-policy-card">
              <div className="registration-policy-banner"><span>GLC27 / PLAYER COMMITMENT</span><b>AVAILABILITY & SCHEDULING COMMITMENT - GLC27</b></div>
              <p>Registered players are expected to be available on all scheduled game days within the tournament period. Selecting a date in this form is a <strong>binding commitment, not a casual preference.</strong></p>
              <p>On every game day, you must report to the venue <strong>at least 30 minutes before</strong> your scheduled match and remain available <strong>until at least 30 minutes after</strong> it concludes. This buffer covers check-in, warm-ups, team coordination, match administration, and minor schedule adjustments.</p>
              <h4>Rescheduling Policy</h4>
              <p>GLC27 applies a considerably stricter rescheduling policy than previous editions. Fixtures are built directly around the availability submitted here:</p>
              <ul>
                <li><strong>48-hour minimum notice:</strong> Notify the organising committee as soon as an unavoidable conflict arises, and <strong>at least 48 hours before</strong> the scheduled match.</li>
                <li><strong>Rescheduling fines:</strong> A fine will be levied on <strong>every</strong> rescheduling request filed.</li>
                <li><strong>No automatic approvals:</strong> Every request is reviewed against the fixture, other players' availability, and tournament logistics. Late requests (especially for confirmed fixtures) may not be accommodated.</li>
                <li><strong>Walkovers over delays:</strong> Walkovers will be prioritised over rescheduling or cancelling matches.</li>
                <li><strong>Accountability:</strong> Repeated late changes, late arrivals, or failing to honour declared availability may affect your participation. Any participation decision will be communicated directly by the organisers.</li>
                <li><strong>Final authority:</strong> The organising committee holds the final decision on all scheduling and rescheduling to keep the tournament fair and consistent.</li>
              </ul>
              <p className="registration-policy-final">Please select your dates and times carefully. Accurate availability protects every other player's commitment and keeps the tournament running on schedule.</p>
            </div>
            <label className={`registration-consent-card ${errors.acceptsAvailabilityPolicy ? "has-error" : ""}`}><input type="checkbox" checked={answers.acceptsAvailabilityPolicy} onChange={(event) => update("acceptsAvailabilityPolicy", event.target.checked)} /><span><b>I have read and understood the availability and scheduling commitment.</b><small>I confirm that the dates and times I selected reflect my genuine availability.</small>{errors.acceptsAvailabilityPolicy && <em>{errors.acceptsAvailabilityPolicy}</em>}</span>{errors.acceptsAvailabilityPolicy && <strong className="registration-error-bang" aria-hidden="true">!!!</strong>}</label>
          </section>

          <section className="registration-section registration-section-declaration" aria-labelledby="registration-declaration-title">
            <SectionHeading id="registration-declaration-title" number="05" kicker="FINAL CHECK" title="Confirm and submit" description="Last look, then send it." mark="✓" />
            <div className="registration-declarations">
              <label className={errors.confirmsAccuracy ? "has-error" : ""}><input type="checkbox" checked={answers.confirmsAccuracy} onChange={(event) => update("confirmsAccuracy", event.target.checked)} /><span><b>My registration details are accurate.</b><small>I have checked my personal details, cricket profile and availability.</small>{errors.confirmsAccuracy && <em>{errors.confirmsAccuracy}</em>}</span>{errors.confirmsAccuracy && <strong className="registration-error-bang" aria-hidden="true">!!!</strong>}</label>
              <label className={errors.understandsSelection ? "has-error" : ""}><input type="checkbox" checked={answers.understandsSelection} onChange={(event) => update("understandsSelection", event.target.checked)} /><span><b>I understand that registration does not guarantee selection.</b><small>Participation and final selection remain subject to the organisers' process.</small>{errors.understandsSelection && <em>{errors.understandsSelection}</em>}</span>{errors.understandsSelection && <strong className="registration-error-bang" aria-hidden="true">!!!</strong>}</label>
              <label className={errors.contactConsent ? "has-error" : ""}><input type="checkbox" checked={answers.contactConsent} onChange={(event) => update("contactConsent", event.target.checked)} /><span><b>The organisers may contact me about GLC27.</b><small>This consent covers registration, scheduling and tournament-related communication.</small>{errors.contactConsent && <em>{errors.contactConsent}</em>}</span>{errors.contactConsent && <strong className="registration-error-bang" aria-hidden="true">!!!</strong>}</label>
              {(derivedAge(answers.dob) ?? Number(answers.age)) < 18 && Number(answers.age) >= 10 && <label className={errors.guardianConsent ? "has-error" : ""}><input type="checkbox" checked={answers.guardianConsent} onChange={(event) => update("guardianConsent", event.target.checked)} /><span><b>My parent or guardian is aware of and agrees to this registration.</b><small>Required for applicants under 18.</small>{errors.guardianConsent && <em>{errors.guardianConsent}</em>}</span>{errors.guardianConsent && <strong className="registration-error-bang" aria-hidden="true">!!!</strong>}</label>}
            </div>
            <Field id="reg-other-notes" label="Anything else the organisers should know?" help={`Optional — ${ADDITIONAL_NOTES_LIMIT.toLocaleString("en-IN")} characters maximum.`}><textarea id="reg-other-notes" rows="3" value={answers.otherNotes || ""} onChange={(event) => update("otherNotes", event.target.value)} maxLength={ADDITIONAL_NOTES_LIMIT} placeholder="Additional information (optional)..." /></Field>
          </section>

          {securityIssue && !submitted && <div className="registration-security-warning" role="alert">
            <div><strong>Security check hit a snag</strong><p>{securityIssue}</p></div>
            <button type="button" onClick={retryRegistrationSecurity} disabled={securityRetrying}>{securityRetrying ? "Checking…" : "Try again"}</button>
          </div>}
          {status && <p className="registration-form-status" role="alert">{status}</p>}
          {submission && deliveryStatus && !submitted && <div className="registration-delivery-fallback" role="alert"><p>{deliveryStatus}</p><button type="button" className="comic-button secondary" onClick={downloadPdf}>Download registration PDF ↓</button></div>}
          <div className="registration-submit-bar">
            <div><span>GLC27 / 2027</span><small>Player registration</small></div>
            <button className="comic-button primary registration-submit-button" type="submit" disabled={saving}>{saving ? "Submitting…" : "Submit registration ↗"}</button>
          </div>
        </form>
      </section>}
    </main>
  </SiteFrame>;
}
