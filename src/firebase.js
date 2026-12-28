const firebaseConfig = {
  apiKey: "AIzaSyAEv5vvanNf2aFbsz8qdcXv0AKZf5Dr1V0",
  authDomain: "glc2k27.firebaseapp.com",
  projectId: "glc2k27",
  storageBucket: "glc2k27.firebasestorage.app",
  messagingSenderId: "992129216745",
  appId: "1:992129216745:web:82f4e8f3793a22db494078",
  databaseURL: "https://glc2k27-default-rtdb.asia-southeast1.firebasedatabase.app"
};

const MATCHES_ROOT = "matches";
const INTERNAL_MATCH_ROOT = "internalMatches";
const LEGACY_INTERNAL_PREFIX = "ITB11-";
const INTERNAL_MATCH_PREFIX = "custom-";
const ADMIN_EMAIL_ADDRESS = "manaansh2@gmail.com";
// Real Firebase is the default. Emulators require explicit opt-in.
const USE_FIREBASE_EMULATORS =
  String(import.meta.env?.VITE_USE_FIREBASE_EMULATORS || "false")
    .trim()
    .toLowerCase() === "true";
const isInternalMatchRecord = (id = "") => {
  const value = String(id);
  return value.startsWith(INTERNAL_MATCH_PREFIX) || value.startsWith(LEGACY_INTERNAL_PREFIX);
};

let firebasePromise;
let firebaseAuthPromise;


function firebaseRestUrl(path = "") {
  const base = firebaseConfig.databaseURL.replace(/\/$/, "");
  return `${base}/${path}.json`;
}

const FIREBASE_READ_TIMEOUT_MS = 7000;
const FIREBASE_POLL_MS = 2500;

async function fetchWithTimeout(url, options = {}, timeoutMs = FIREBASE_READ_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json", ...(options.headers || {}) },
      ...options,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

async function getFirebaseAppCheckHeaders() {
  const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  if (localHost) return {};
  const firebase = await loadFirebase();
  if (!firebase.appCheck || !firebase.getAppCheckToken) return {};
  const token = await firebase.getAppCheckToken(firebase.appCheck);
  if (!token?.token) throw new Error("Firebase App Check could not validate this request.");
  return { "X-Firebase-AppCheck": token.token };
}

async function getFirebaseRest(path = "") {
  const headers = await getFirebaseAppCheckHeaders();
  const response = await fetchWithTimeout(firebaseRestUrl(path), { headers });
  if (!response.ok) {
    throw new Error(`Firebase REST GET failed (${response.status})`);
  }
  return response.json();
}

async function setFirebaseSdk(path, value) {
  // Client-side guard for clearer failures; Realtime Database rules remain the
  // actual security boundary and independently verify the Firebase ID token.
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) {
    throw new Error("Administrator sign-in is required for this action.");
  }
  const { database, ref, set } = await loadFirebase();
  await set(ref(database, path), value);
  return value;
}

async function getFirebaseSdk(path) {
  const { database, ref, get } = await loadFirebase();
  const snapshot = await get(ref(database, path));
  return snapshot.exists() ? snapshot.val() : null;
}

function firebaseMatchPath(matchId) {
  const root = isInternalMatchRecord(matchId) ? INTERNAL_MATCH_ROOT : MATCHES_ROOT;
  return `${root}/${encodeURIComponent(matchId)}`;
}

function isAdminUser(user) {
  return Boolean(
    user &&
    String(user.email || "").toLowerCase() === ADMIN_EMAIL_ADDRESS &&
    user.emailVerified === true
  );
}

export async function signInAdmin(password) {
  if (!String(password || "")) throw new Error("Enter the administrator password.");
  const { auth, signInWithEmailAndPassword, signOut, sendEmailVerification } = await loadFirebaseAuth();
  let credential;

try {
  credential = await signInWithEmailAndPassword(
    auth,
    ADMIN_EMAIL_ADDRESS,
    String(password)
  );
} catch (error) {
  console.error("GLC27 administrator authentication failed:", error);

  if (error?.code === "auth/network-request-failed") {
    throw new Error(
      "Cannot connect to Firebase Authentication. Check your internet connection, browser restrictions and Firebase configuration."
    );
  }

  if (error?.code === "auth/invalid-credential") {
    throw new Error("Incorrect administrator email or password.");
  }

  if (error?.code === "auth/too-many-requests") {
    throw new Error("Too many login attempts. Please wait before trying again.");
  }

  throw error;
}
  await credential.user.reload();
  const user = auth.currentUser || credential.user;
  if (!isAdminUser(user)) {
    if (!user.emailVerified) {
      try { await sendEmailVerification(user); } catch {}
      await signOut(auth);
      throw new Error("Verify the administrator email address using the link we sent, then sign in again.");
    }
    await signOut(auth);
    throw new Error("This account is not authorised for administrator access.");
  }
  await user.getIdToken(true);
  try {
    // Do not unlock the organiser workspace if old test matches could not be
    // moved out of the public-read collection.
    await migrateInternalMatchesFromPublicRoot();
  } catch (migrationError) {
    await signOut(auth);
    console.error("Legacy private-match migration failed.", migrationError);
    throw new Error("Administrator access could not be opened because older test matches could not be secured. Please try again or contact support.");
  }
  return user;
}

export async function signOutAdmin() {
  const { auth, signOut } = await loadFirebaseAuth();
  if (auth.currentUser) await signOut(auth);
}

export async function observeAdminAuth(onChange) {
  const { auth, onAuthStateChanged } = await loadFirebaseAuth();
  return onAuthStateChanged(auth, (user) => onChange(isAdminUser(user) ? user : null));
}

function pollFirebaseMatch(matchId, onMatch, interval = FIREBASE_POLL_MS) {
  let active = true;
  let timer = 0;
  const poll = async () => {
    if (!active) return;
    try {
      const value = isInternalMatchRecord(matchId)
        ? await getFirebaseSdk(firebaseMatchPath(matchId))
        : await getFirebaseRest(firebaseMatchPath(matchId));
      if (active) onMatch(value ?? null);
    } catch (error) {
      if (active) console.warn(`Firebase REST polling failed for ${matchId}.`, error);
    } finally {
      if (active) timer = window.setTimeout(poll, interval);
    }
  };
  void poll();
  return () => {
    active = false;
    if (timer) window.clearTimeout(timer);
  };
}

function pollFirebaseMatches(onMatches, interval = FIREBASE_POLL_MS) {
  let active = true;
  let timer = 0;
  const poll = async () => {
    if (!active) return;
    try {
      const value = await getFirebaseRest(MATCHES_ROOT);
      if (active) onMatches(value || {});
    } catch (error) {
      if (active) console.warn("Firebase REST match polling failed.", error);
    } finally {
      if (active) timer = window.setTimeout(poll, interval);
    }
  };
  void poll();
  return () => {
    active = false;
    if (timer) window.clearTimeout(timer);
  };
}

async function loadFirebase() {
  if (!firebasePromise) {
    let timeoutId = 0;
    const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    const siteKey = String(import.meta.env?.VITE_FIREBASE_APPCHECK_SITE_KEY || "").trim();
    const sdkImports = Promise.all([
      import("https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/12.18.0/firebase-database.js"),
      !localHost && siteKey
        ? import("https://www.gstatic.com/firebasejs/12.18.0/firebase-app-check.js")
        : Promise.resolve(null)
    ]);
    const sdkTimeout = new Promise((_, reject) => {
      timeoutId = window.setTimeout(() => reject(new Error("Firebase SDK load timed out.")), FIREBASE_READ_TIMEOUT_MS);
    });
    firebasePromise = Promise.race([sdkImports, sdkTimeout]).finally(() => {
      if (timeoutId) window.clearTimeout(timeoutId);
    }).then(([appModule, databaseModule, appCheckModule]) => {
      const app = appModule.initializeApp(firebaseConfig);
      let appCheck = null;
      if (appCheckModule && siteKey) {
        appCheck = appCheckModule.initializeAppCheck(app, {
          provider: new appCheckModule.ReCaptchaEnterpriseProvider(siteKey),
          isTokenAutoRefreshEnabled: true
        });
      }
      const database = databaseModule.getDatabase(app, firebaseConfig.databaseURL);
      if (localHost && USE_FIREBASE_EMULATORS) {
  databaseModule.connectDatabaseEmulator(database, "127.0.0.1", 9000);
}

      return {
        app,
        appCheck,
        getAppCheckToken: appCheckModule?.getToken || null,
        database,
        ref: databaseModule.ref,
        onValue: databaseModule.onValue,
        get: databaseModule.get,
        set: databaseModule.set,
        update: databaseModule.update
      };
    }).catch((error) => {
      firebasePromise = undefined;
      throw error;
    });
  }

  return firebasePromise;
}

async function loadFirebaseAuth() {
  if (!firebaseAuthPromise) {
    firebaseAuthPromise = Promise.all([
      loadFirebase(),
      import("https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js")
    ]).then(([firebase, authModule]) => {
      const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
      const auth = authModule.getAuth(firebase.app);
      if (localHost && USE_FIREBASE_EMULATORS) {
  authModule.connectAuthEmulator(
    auth,
    "http://127.0.0.1:9099",
    { disableWarnings: true }
  );
}
      return {
        ...firebase,
        auth,
        signInWithEmailAndPassword: authModule.signInWithEmailAndPassword,
        signOut: authModule.signOut,
        sendEmailVerification: authModule.sendEmailVerification,
        onAuthStateChanged: authModule.onAuthStateChanged
      };
    }).catch((error) => {
      firebaseAuthPromise = undefined;
      throw error;
    });
  }
  return firebaseAuthPromise;
}


let registrationAppCheckInFlight = null;

function registrationAppCheckFailure(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  console.error("[GLC27] App Check verification failed.", {
    code: code || "unknown",
    message,
    host: window.location.hostname,
    provider: "reCAPTCHA Enterprise"
  }, error);

  if (code === "appCheck/throttled") {
    return new Error("Secure verification has been temporarily paused after an earlier failure. Reopen the form and try again, or use another browser or device.");
  }
  if (code === "appCheck/recaptcha-error") {
    return new Error("Secure verification could not complete in this browser. Your application has not been submitted. Try opening the form directly in Chrome or Safari and temporarily disable content blockers or VPN.");
  }
  if (code === "appCheck/fetch-status-error" || /recaptcha|site.?key|domain/i.test(message)) {
    return new Error("Google could not verify this website. Your application has not been submitted. Please retry; if the problem continues, contact the organisers.");
  }
  return new Error(message || "The secure registration check could not be completed. Please try again.");
}

async function ensureRegistrationAppCheck() {
  const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  if (localHost) return null;

  const siteKey = String(import.meta.env?.VITE_FIREBASE_APPCHECK_SITE_KEY || "").trim();
  if (!siteKey) {
    throw new Error("Registration security is not configured for this website. Please contact the organisers.");
  }

  try {
    const firebase = await loadFirebase();
    if (!firebase.appCheck || !firebase.getAppCheckToken) {
      throw new Error("Firebase App Check could not be initialised. Please contact the organisers.");
    }
    const token = await firebase.getAppCheckToken(firebase.appCheck);
    if (!token?.token) throw new Error("Firebase returned an empty App Check token.");
    return token.token;
  } catch (error) {
    throw registrationAppCheckFailure(error);
  }
}

// Warm the App Check token while the applicant fills in the form. Simultaneous
// preflight calls share one request; Firebase SDK auto-refresh remains enabled.
export function prepareRegistrationSecurity() {
  const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  if (localHost) return Promise.resolve(null);
  if (registrationAppCheckInFlight) return registrationAppCheckInFlight;

  const pending = ensureRegistrationAppCheck();
  registrationAppCheckInFlight = pending;
  return pending.finally(() => {
    if (registrationAppCheckInFlight === pending) registrationAppCheckInFlight = null;
  });
}

function registrationPath(registrationId) {
  const id = String(registrationId || "");
  if (!/^[A-Z0-9-]{8,80}$/.test(id)) throw new Error("Invalid registration reference.");
  return `registrations/${id}`;
}


export function normalizeRegistrationEmail(email) { return String(email || "").normalize("NFKC").trim().toLowerCase(); }
async function sha256HexText(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function registrationEmailHash(email) {
  return sha256HexText(normalizeRegistrationEmail(email));
}
// Application ID accepted with or without the GLC27-APP- prefix, any case,
// with spaces anywhere (e.g. "glc27 app ab12 cd34" or just the suffix).
export function normalizeApplicationId(identifier) {
  const compact = String(identifier || "").replace(/\s+/g, "").toUpperCase();
  const match = /^(?:GLC27-?APP-?|APP-?)?([A-Z0-9]{8,20})$/.exec(compact);
  return match ? `GLC27-APP-${match[1]}` : "";
}
// Strict YYYY-MM-DD (what the date input and stored answers use), real dates only.
export function normalizeDateOfBirth(dob) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob || "").trim());
  if (!match) return "";
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "";
  return `${match[1]}-${match[2]}-${match[3]}`;
}
// v23.9.14: the SHA-256 of applicationId|dob is the status node KEY itself
// (registrationStatusByKey/<key>); no verifier/DOB hash is stored in the
// record, so knowing an Application ID alone reveals nothing. DOB alone is
// low-entropy; it only works combined with the random Application ID.
export async function registrationStatusKey(applicationId, dob) {
  const id = normalizeApplicationId(applicationId);
  const born = normalizeDateOfBirth(dob);
  if (!id || !born) return "";
  return sha256HexText(`${id}|${born}`);
}
function statusRecord({ applicationId, registrationNumber, status, submittedAt, temporaryPlayerId = "", playerId = "" }) {
  const out = { applicationId, registrationNumber, status, submittedAt: Number(submittedAt) || Date.now() };
  if (temporaryPlayerId) out.temporaryPlayerId = temporaryPlayerId;
  if (playerId) out.playerId = playerId;
  return out;
}
export async function lookupRegistrationStatus(identifier, dob) {
  const applicationId = normalizeApplicationId(identifier);
  if (!applicationId) throw new Error("Enter your Application ID.");
  if (!normalizeDateOfBirth(dob)) throw new Error("Enter your date of birth.");
  await prepareRegistrationSecurity();
  const { database, ref, get } = await loadFirebase();
  const key = await registrationStatusKey(applicationId, dob);
  const snap = await get(ref(database, `registrationStatusByKey/${key}`));
  if (snap.exists()) {
    const value = snap.val();
    if ((value.applicationId || applicationId) !== applicationId) return null;
    return {
      applicationId,
      registrationNumber: value.registrationNumber || "",
      status: value.status || "pending",
      submittedAt: value.submittedAt || null,
      temporaryPlayerId: value.temporaryPlayerId || "",
      playerId: value.playerId || ""
    };
  }
  // Transitional fallback (pre-23.9.14 records not yet backfilled): legacy
  // node is removed by final rules, so a permission error here is a no-match.
  try {
    const legacy = await get(ref(database, `registrationStatus/${applicationId}`));
    if (!legacy.exists()) return null;
    const value = legacy.val();
    if (!value.dobVerifier || value.dobVerifier !== key) return null;
    return {
      applicationId: value.applicationId || applicationId,
      registrationNumber: value.registrationNumber || "",
      status: value.status || "pending",
      submittedAt: value.submittedAt || null,
      temporaryPlayerId: value.temporaryPlayerId || "",
      playerId: value.playerId || ""
    };
  } catch { return null; }
}
// Admin-only backfill/repair (v23.9.14 migration): writes the re-keyed
// registrationStatusByKey/<sha256(appId|dob)> record (no verifier stored)
// and deletes the legacy registrationStatus/<appId> entry for that record.
// Only real differences are written. Legacy registrationStatusLookup
// entries are left untouched; nothing writes that node any more.
export async function syncRegistrationIndexes(records) {
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) return 0;
  await prepareRegistrationSecurity();
  const { database, ref, get, update } = await loadFirebase();
  const updates = {};
  for (const r of Object.values(records || {})) {
    if (!r?.id) continue;
    const applicationId = normalizeApplicationId(r.applicationId)
      || `GLC27-APP-${String(r.id).split("-").filter(Boolean).at(-1)}`;
    const email = r.playerEmail || r.answers?.email || "";
    const statusKey = await registrationStatusKey(applicationId, r.answers?.dob || "");
    if (!statusKey || !r.registrationNumber) continue;
    const wanted = statusRecord({ applicationId, registrationNumber: r.registrationNumber, status: r.status || "pending", submittedAt: r.submittedAt, temporaryPlayerId: r.temporaryPlayerId || "", playerId: r.playerId || "" });
    const currentSnap = await get(ref(database, `registrationStatusByKey/${statusKey}`));
    const current = currentSnap.exists() ? currentSnap.val() : null;
    const statusStale = !current
      || Object.keys(wanted).some((key) => current[key] !== wanted[key])
      || Object.keys(current).some((key) => !(key in wanted));
    if (statusStale) updates[`registrationStatusByKey/${statusKey}`] = wanted;
    // Remove the legacy publicly-readable entry once the re-keyed one exists.
    try {
      const legacySnap = await get(ref(database, `registrationStatus/${applicationId}`));
      if (legacySnap.exists()) updates[`registrationStatus/${applicationId}`] = null;
    } catch { /* final rules already deny legacy reads; nothing to clean */ }
    if (email) {
      const hash = await registrationEmailHash(email);
      const indexSnap = await get(ref(database, `registrationEmailIndex/${hash}`));
      if (!indexSnap.exists() || indexSnap.val() !== applicationId) {
        updates[`registrationEmailIndex/${hash}`] = applicationId;
      }
    }
  }
  if (Object.keys(updates).length) await update(ref(database), updates);
  return Object.keys(updates).length;
}

export async function submitFirebaseRegistration(record) {
  if (!record?.id || record.id !== String(record.id).toUpperCase()) throw new Error("Invalid registration reference.");
  if (record.status !== "pending" || record.schemaVersion !== 1) throw new Error("Invalid registration record.");
  if (!record.pdfBase64 || !record.pdfSha256 || !record.pdfSizeBytes) throw new Error("The registration PDF archive is incomplete.");
  if (!/^GLC27-APP-[A-Z0-9]{8,20}$/.test(String(record.applicationId || ""))) throw new Error("Invalid application identifier.");
  await prepareRegistrationSecurity();
  const email = record.playerEmail || record.answers?.email || "";
  const emailHash = await registrationEmailHash(email);
  const statusKey = await registrationStatusKey(record.applicationId, record.answers?.dob || "");
  if (!statusKey) throw new Error("A valid date of birth is required.");
  const { database, ref, update } = await loadFirebase();
  const { pdfBase64, ...metadata } = record;
  const pdfRecord = {
    id: record.id,
    registrationNumber: record.registrationNumber,
    pdfEncoding: record.pdfEncoding,
    pdfContentType: record.pdfContentType,
    pdfSizeBytes: record.pdfSizeBytes,
    pdfSha256: record.pdfSha256,
    pdfBase64
  };
  // A single multi-location update keeps the metadata and PDF archive in sync.
  if (!/^GLC[A-Z]{2}[0-9]{4}27-[A-Z]{2}-[0-9]{3}$/.test(String(record.registrationNumber || ""))) throw new Error("Invalid registration number.");
  try {
  await update(ref(database), {
    [registrationPath(record.id)]: metadata,
    [`registrationPdfs/${record.id}`]: pdfRecord,
    [`registrationNumberIndex/${record.registrationNumber}`]: record.id,
    [`registrationStatusByKey/${statusKey}`]: statusRecord({ applicationId: record.applicationId, registrationNumber: record.registrationNumber, status: "pending", submittedAt: record.submittedAt }),
    [`registrationEmailIndex/${emailHash}`]: record.applicationId
  });
  } catch (submitError) {
    // The email index is create-only and not publicly readable, so a
    // permission failure on this atomic write is how a duplicate email
    // (or a squatted index entry) shows up. Nothing was written.
    if (/permission/i.test(String(submitError?.code || submitError?.message || ""))) {
      const dup = new Error("This email is already registered. Check your status at the top of this page with your Application ID and date of birth, or message the organisers if something's wrong.");
      dup.code = "duplicate-email";
      throw dup;
    }
    throw submitError;
  }
  return { id: record.id, saved: true };
}

export async function getFirebaseRegistrationPdf(registrationId) {
  const id = String(registrationId || "");
  if (!/^[A-Z0-9-]{8,80}$/.test(id)) throw new Error("Invalid registration reference.");
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) throw new Error("Administrator sign-in is required to access registration PDFs.");
  await prepareRegistrationSecurity();
  const { database, ref, get } = await loadFirebase();
  const snapshot = await get(ref(database, `registrationPdfs/${id}`));
  if (!snapshot.exists()) throw new Error("The original PDF is not present in the registration archive.");
  const value = snapshot.val();
  if (value?.id !== id) throw new Error("The PDF archive reference does not match this registration.");
  return value;
}

export async function listFirebaseRegistrations() {
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) throw new Error("Administrator sign-in is required to view registrations.");
  await prepareRegistrationSecurity();
  const { database, ref, get } = await loadFirebase();
  const snapshot = await get(ref(database, "registrations"));
  return snapshot.exists() ? (snapshot.val() || {}) : {};
}

export async function subscribeFirebaseRegistrations(onRegistrations, onError) {
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) throw new Error("Administrator sign-in is required to view registrations.");
  await prepareRegistrationSecurity();
  const { database, ref, onValue } = await loadFirebase();
  return onValue(
    ref(database, "registrations"),
    (snapshot) => onRegistrations(snapshot.exists() ? (snapshot.val() || {}) : {}),
    (error) => onError?.(error)
  );
}

export async function getFirebaseRegistrationAuditLogs(registrationId) {
  const id = String(registrationId || "");
  if (!/^[A-Z0-9-]{8,80}$/.test(id)) throw new Error("Invalid registration reference.");
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) throw new Error("Administrator sign-in is required to view audit history.");
  await prepareRegistrationSecurity();
  const { database, ref, get } = await loadFirebase();
  const snapshot = await get(ref(database, `registrationAuditLogs/${id}`));
  return snapshot.exists() ? (snapshot.val() || {}) : {};
}

function applicationSuffix(applicationId) {
  const suffix = String(applicationId || "").split("-").filter(Boolean).at(-1) || "";
  if (!/^[A-Z0-9]{8,20}$/.test(suffix)) throw new Error("A valid Application ID is required before issuing a Player ID.");
  return suffix;
}
function createPlayerId(applicationId) { return `GLC27-PLY-${applicationSuffix(applicationId)}`; }
function createTemporaryPlayerId(applicationId) { return `GLC27-TMP-${applicationSuffix(applicationId)}`; }

function createAuditEventId() {
  if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random generation is unavailable in this browser.");
  const random = [...globalThis.crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${Date.now()}-${random}`;
}

export async function updateFirebaseRegistrationReview(registrationId, { status, adminNotes = "" } = {}) {
  const id = String(registrationId || "");
  if (!/^[A-Z0-9-]{8,80}$/.test(id)) throw new Error("Invalid registration reference.");
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) throw new Error("Administrator sign-in is required to update registrations.");
  if (!["pending", "approved", "accepted", "rejected", "changes_requested"].includes(status)) throw new Error("Invalid registration status.");
  if (String(adminNotes).length > 1000) throw new Error("Admin notes must be 1,000 characters or fewer.");
  await prepareRegistrationSecurity();
  const { database, ref, get, update } = await loadFirebase();
  const recordRef = ref(database, registrationPath(id));
  const snapshot = await get(recordRef);
  if (!snapshot.exists()) throw new Error("This application no longer exists in the registration archive.");
  const current = snapshot.val() || {};
  const applicationId = current.applicationId || `GLC27-APP-${String(id).split("-").filter(Boolean).at(-1) || "LEGACY"}`;
  const previousStatus = current.status || "pending";
  const allowed = {
    pending: ["pending", "approved", "changes_requested", "rejected"],
    approved: ["approved", "accepted", "changes_requested", "rejected", "pending"],
    changes_requested: ["changes_requested", "approved", "rejected", "pending"],
    accepted: ["accepted"],
    rejected: ["rejected", "pending", "approved"]
  }[previousStatus] || [status];
  if (!allowed.includes(status)) throw new Error(`Cannot move a ${previousStatus} application to ${status}.`);
  const now = Date.now();
  // Two-step decision: approval issues a temporary ID; acceptance issues the permanent one.
  // Legacy records approved under v23.9.0 already hold a permanent playerId; keep it.
  const temporaryPlayerId = current.temporaryPlayerId
    || (["approved", "accepted"].includes(status) && !current.playerId ? createTemporaryPlayerId(applicationId) : "");
  const playerId = current.playerId || (status === "accepted" ? createPlayerId(applicationId) : "");
  const eventId = createAuditEventId();
  const eventAction = status === "accepted" ? "accepted" : status === "approved" ? "approved" : status === "rejected" ? "rejected" : status === "changes_requested" ? "changes_requested" : "reviewed";
  const updates = {
    [`${registrationPath(id)}/applicationId`]: applicationId,
    [`${registrationPath(id)}/status`]: status,
    [`${registrationPath(id)}/adminNotes`]: String(adminNotes).trim(),
    [`${registrationPath(id)}/reviewedAt`]: now,
    [`${registrationPath(id)}/reviewedBy`]: ADMIN_EMAIL_ADDRESS,
    [`registrationAuditLogs/${id}/${eventId}`]: {
      eventId,
      applicationId,
      playerId: playerId || current.playerId || "",
      temporaryPlayerId: temporaryPlayerId || current.temporaryPlayerId || "",
      action: eventAction,
      fromStatus: previousStatus,
      toStatus: status,
      actor: ADMIN_EMAIL_ADDRESS,
      timestamp: now,
      adminNotes: String(adminNotes).trim()
    }
  };
  if (temporaryPlayerId) updates[`${registrationPath(id)}/temporaryPlayerId`] = temporaryPlayerId;
  if (playerId) {
    updates[`${registrationPath(id)}/playerId`] = playerId;
    if (!current.playerId) {
      updates[`playerIdIndex/${playerId}`] = {
        playerId,
        applicationId,
        registrationId: id,
        playerName: current.playerName || current.answers?.name || "",
        playerEmail: current.playerEmail || current.answers?.email || "",
        issuedAt: now,
        issuedBy: ADMIN_EMAIL_ADDRESS
      };
    }
  }
  const reviewEmail = current.playerEmail || current.answers?.email || "";
  if (current.registrationNumber) {
    const statusKey = await registrationStatusKey(applicationId, current.answers?.dob || "");
    if (statusKey) {
      updates[`registrationStatusByKey/${statusKey}`] = statusRecord({ applicationId, registrationNumber: current.registrationNumber, status, submittedAt: current.submittedAt, temporaryPlayerId: temporaryPlayerId || current.temporaryPlayerId || "", playerId: playerId || current.playerId || "" });
      updates[`registrationStatus/${applicationId}`] = null;
    }
    if (reviewEmail) {
      const hash = await registrationEmailHash(reviewEmail);
      updates[`registrationEmailIndex/${hash}`] = applicationId;
    }
  }
  await update(ref(database), updates);
  return { saved: true, applicationId, temporaryPlayerId: temporaryPlayerId || current.temporaryPlayerId || "", playerId: playerId || current.playerId || "" };
}

const NOTIFICATIONS_ROOT = "notifications";
const FIREBASE_NOTIFICATION_POLL_MS = 4000;

function pollFirebaseNotifications(onNotifications, interval = FIREBASE_NOTIFICATION_POLL_MS) {
  let active = true;
  let timer = 0;
  const poll = async () => {
    if (!active) return;
    try {
      const value = await getFirebaseRest(NOTIFICATIONS_ROOT);
      if (active) onNotifications(value || {});
    } catch (error) {
      if (active) console.warn("Firebase notification polling failed.", error);
    } finally {
      if (active) timer = window.setTimeout(poll, interval);
    }
  };
  void poll();
  return () => {
    active = false;
    if (timer) window.clearTimeout(timer);
  };
}

export async function subscribeFirebaseNotifications(onNotifications, onError) {
  try {
    const { database, ref, onValue } = await loadFirebase();
    let fallbackUnsubscribe = null;
    const sdkUnsubscribe = onValue(
      ref(database, NOTIFICATIONS_ROOT),
      (snapshot) => onNotifications(snapshot.exists() ? (snapshot.val() || {}) : {}),
      (error) => {
        console.warn("Firebase notification subscription failed; switching to REST polling.", error);
        onError?.(error);
        fallbackUnsubscribe ||= pollFirebaseNotifications(onNotifications);
      }
    );
    return () => {
      sdkUnsubscribe?.();
      fallbackUnsubscribe?.();
    };
  } catch (error) {
    console.warn("Firebase notification subscription unavailable; using REST polling.", error);
    onError?.(error);
    return pollFirebaseNotifications(onNotifications);
  }
}

export async function writeFirebaseNotification({ title, body, kind = "admin", createdAt = Date.now(), id = "" }) {
  const notificationId = id || `${createdAt}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = {
    id: notificationId,
    title: String(title || "GLC27 notification").slice(0, 120),
    body: String(body || "").slice(0, 500),
    kind,
    createdAt
  };
  return setFirebaseSdk(`${NOTIFICATIONS_ROOT}/${encodeURIComponent(notificationId)}`, payload);
}

export async function watchFirebaseConnection(onChange) {
  try {
    const { database, ref, onValue } = await loadFirebase();

    return onValue(
      ref(database, ".info/connected"),
      (snapshot) => onChange(snapshot.val() === true)
    );
  } catch (error) {
    console.warn("Firebase realtime connection monitor unavailable; using browser connectivity as fallback.", error);
    onChange(navigator.onLine !== false);
    return () => {};
  }
}

/* -------------------------------------------------------------------------- */
/* Public matches use matches/{id}; custom/admin matches use internalMatches/{id}. */
/* -------------------------------------------------------------------------- */

export async function subscribeFirebaseMatch(matchId, onMatch, onError) {
  try {
    const { database, ref, onValue } = await loadFirebase();

    let fallbackUnsubscribe = null;
    const sdkUnsubscribe = onValue(
      ref(database, firebaseMatchPath(matchId)),
      (snapshot) => {
        onMatch(snapshot.exists() ? snapshot.val() : null);
      },
      (error) => {
        console.warn(
          `Firebase realtime match subscription failed for ${matchId}; switching to REST polling.`,
          error
        );
        onError?.(error);
        fallbackUnsubscribe ||= pollFirebaseMatch(matchId, onMatch);
      }
    );
    return () => {
      sdkUnsubscribe?.();
      fallbackUnsubscribe?.();
    };
  } catch (error) {
    console.warn(
      `Firebase realtime subscription unavailable for ${matchId}; using REST polling.`,
      error
    );
    onError?.(error);
    return pollFirebaseMatch(matchId, onMatch);
  }
}

export async function getFirebaseMatch(matchId) {
  return getFirebaseSdk(`${MATCHES_ROOT}/${encodeURIComponent(matchId)}`);
}

export async function writeFirebaseMatch(matchId, match) {
  return setFirebaseSdk(`${MATCHES_ROOT}/${encodeURIComponent(matchId)}`, match);
}

export async function seedFirebaseMatch(matchId, match) {
  const path = `${MATCHES_ROOT}/${encodeURIComponent(matchId)}`;
  const { database, ref, get, set } = await loadFirebase();
  const matchRef = ref(database, path);
  const snapshot = await get(matchRef);
  if (snapshot.exists()) return snapshot.val();
  const { auth } = await loadFirebaseAuth();
  if (!isAdminUser(auth.currentUser)) return null;
  await set(matchRef, match);
  const verified = await get(matchRef);
  if (!verified.exists()) throw new Error(`Firebase did not persist ${matchId}.`);
  return verified.val();
}

export async function listFirebaseMatches() {
  try {
    return (await getFirebaseRest(MATCHES_ROOT)) || {};
  } catch (restError) {
    console.warn("Firebase REST match-list read failed; trying SDK.", restError);
    const { database, ref, get } = await loadFirebase();
    const snapshot = await get(ref(database, MATCHES_ROOT));
    return snapshot.exists() ? (snapshot.val() || {}) : {};
  }
}

export async function subscribeFirebaseMatches(onMatches, onError) {
  try {
    const { database, ref, onValue } = await loadFirebase();

    let fallbackUnsubscribe = null;
    const sdkUnsubscribe = onValue(
      ref(database, MATCHES_ROOT),
      (snapshot) => onMatches(snapshot.exists() ? (snapshot.val() || {}) : {}),
      (error) => {
        console.warn("Firebase realtime match collection failed; switching to REST polling.", error);
        onError?.(error);
        fallbackUnsubscribe ||= pollFirebaseMatches(onMatches);
      }
    );
    return () => {
      sdkUnsubscribe?.();
      fallbackUnsubscribe?.();
    };
  } catch (error) {
    console.warn("Firebase realtime match collection unavailable; using REST polling.", error);
    onError?.(error);
    return pollFirebaseMatches(onMatches);
  }
}

export async function deleteFirebaseMatch(matchId) {
  await setFirebaseSdk(`${MATCHES_ROOT}/${encodeURIComponent(matchId)}`, null);
  return true;
}

/* -------------------------------------------------------------------------- */
/* Private administrator-only match store.                                  */
/* Older builds placed custom matches in the public matches collection.      */
/* They are moved here during the first authenticated administrator load.   */
/* -------------------------------------------------------------------------- */

export async function migrateInternalMatchesFromPublicRoot() {
  const { database, ref, get, set } = await loadFirebase();
  const [publicSnapshot, privateSnapshot] = await Promise.all([
    get(ref(database, MATCHES_ROOT)),
    get(ref(database, INTERNAL_MATCH_ROOT))
  ]);
  const publicMatches = publicSnapshot.exists() ? (publicSnapshot.val() || {}) : {};
  const privateMatches = privateSnapshot.exists() ? (privateSnapshot.val() || {}) : {};
  const migrated = { ...privateMatches };

  for (const [id, publicMatch] of Object.entries(publicMatches)) {
    if (!isInternalMatchRecord(id) || publicMatch == null) continue;
    const privateMatch = privateMatches[id];
    const publicUpdated = Date.parse(publicMatch.updatedAt || publicMatch.createdAt || 0) || 0;
    const privateUpdated = Date.parse(privateMatch?.updatedAt || privateMatch?.createdAt || 0) || 0;
    const source = !privateMatch || publicUpdated > privateUpdated ? publicMatch : privateMatch;
    await set(ref(database, `${INTERNAL_MATCH_ROOT}/${encodeURIComponent(id)}`), source);
    await set(ref(database, `${MATCHES_ROOT}/${encodeURIComponent(id)}`), null);
    migrated[id] = source;
  }
  return migrated;
}

export async function subscribeFirebaseInternalMatch(matchId, onMatch, onError) {
  try {
    await getFirebaseInternalMatch(matchId);
  } catch (error) {
    onError?.(error);
  }
  return subscribeFirebaseMatch(matchId, onMatch, onError);
}

export async function writeFirebaseInternalMatch(matchId, match) {
  return setFirebaseSdk(`${INTERNAL_MATCH_ROOT}/${encodeURIComponent(matchId)}`, match);
}

export async function seedFirebaseInternalMatch(matchId, match) {
  const existing = await getFirebaseInternalMatch(matchId);
  if (existing) return existing;
  await writeFirebaseInternalMatch(matchId, match);
  return getFirebaseInternalMatch(matchId);
}

export async function getFirebaseInternalMatch(matchId) {
  const path = `${INTERNAL_MATCH_ROOT}/${encodeURIComponent(matchId)}`;
  const existing = await getFirebaseSdk(path);
  if (existing != null) return existing;

  // One-time migration fallback for internal records written by v23.8.3.
  const oldPublicPath = `${MATCHES_ROOT}/${encodeURIComponent(matchId)}`;
  const legacy = await getFirebaseSdk(oldPublicPath);
  if (legacy == null) return null;
  await setFirebaseSdk(path, legacy);
  await setFirebaseSdk(oldPublicPath, null);
  return legacy;
}

export async function listFirebaseInternalMatches() {
  return migrateInternalMatchesFromPublicRoot();
}

export async function subscribeFirebaseInternalMatches(onMatches, onError) {
  try {
    const { database, ref, onValue } = await loadFirebase();
    let fallbackUnsubscribe = null;
    const sdkUnsubscribe = onValue(
      ref(database, INTERNAL_MATCH_ROOT),
      (snapshot) => onMatches(snapshot.exists() ? (snapshot.val() || {}) : {}),
      (error) => {
        console.warn("Private match subscription failed.", error);
        onError?.(error);
      }
    );
    return () => {
      sdkUnsubscribe?.();
      fallbackUnsubscribe?.();
    };
  } catch (error) {
    onError?.(error);
    throw error;
  }
}

export async function deleteFirebaseInternalMatch(matchId) {
  const encoded = encodeURIComponent(matchId);
  await setFirebaseSdk(`${INTERNAL_MATCH_ROOT}/${encoded}`, null);
  // Remove a stale public copy left by older builds, if one still exists.
  await setFirebaseSdk(`${MATCHES_ROOT}/${encoded}`, null);
  return true;
}

export async function writeFirebaseInternalPlayerStats(stats) {
  return setFirebaseSdk("internalPlayerStats", stats);
}


