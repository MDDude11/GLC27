import fs from "node:fs";
import crypto from "node:crypto";
const assert = (c, m) => { if (!c) throw new Error(m); };

// --- Final rules ---
const rules = JSON.parse(fs.readFileSync("database.rules.json", "utf8")).rules;
assert(!rules.registrations[".read"] || String(rules.registrations[".read"]).includes("manaansh2"), "registrations must stay admin-read");
assert(!rules.registrationStatus[".read"], "registrationStatus must not be list-readable");
assert(rules.registrationStatus.$applicationId[".read"] === true, "status per-child read");
const statusChild = rules.registrationStatus.$applicationId;
assert(statusChild[".validate"].includes("'dobVerifier'"), "final rules require dobVerifier");
assert(statusChild.dobVerifier[".validate"].includes("[a-f0-9]{64}"), "dobVerifier must be 64 hex");
assert(!statusChild.emailHash, "final rules drop emailHash from status index");
assert(statusChild.$other[".validate"] === false, "status index rejects unknown fields");
// Email index: create-only for public, no public read (admin read only).
assert(String(rules.registrationEmailIndex[".read"]).includes("manaansh2"), "email index read admin-only");
assert(!rules.registrationEmailIndex.$emailHash[".read"], "email index child not publicly readable");
assert(rules.registrationEmailIndex.$emailHash[".write"].includes("!data.exists()"), "email index public create-only");
// Registration-number lookup node: admin-only now, legacy data untouched.
assert(String(rules.registrationStatusLookup[".read"]).includes("manaansh2"), "statusLookup read admin-only");
assert(!rules.registrationStatusLookup.$registrationNumber[".read"], "statusLookup child not publicly readable");
assert(!rules.registrationStatusLookup.$registrationNumber[".write"].includes("!data.exists()"), "statusLookup no public create");

// --- Transitional rules (published before the site) ---
const transitional = JSON.parse(fs.readFileSync("database.rules.transitional.json", "utf8")).rules;
const tChild = transitional.registrationStatus.$applicationId;
assert(tChild.dobVerifier && tChild.emailHash, "transitional rules accept dobVerifier and emailHash");
assert(tChild[".validate"].includes("hasChild('emailHash') || newData.hasChild('dobVerifier')"), "transitional validate accepts either verifier");

// --- Verifier derivation + normalization (mirrors src/firebase.js) ---
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");
const normalizeApplicationId = (identifier) => {
  const compact = String(identifier || "").replace(/\s+/g, "").toUpperCase();
  const match = /^(?:GLC27-?APP-?|APP-?)?([A-Z0-9]{8,20})$/.exec(compact);
  return match ? `GLC27-APP-${match[1]}` : "";
};
const normalizeDateOfBirth = (dob) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob || "").trim());
  if (!match) return "";
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "";
  return `${match[1]}-${match[2]}-${match[3]}`;
};
const dobVerifier = (applicationId, dob) => {
  const id = normalizeApplicationId(applicationId);
  const born = normalizeDateOfBirth(dob);
  return id && born ? sha256(`${id}|${born}`) : "";
};

assert(normalizeApplicationId("GLC27-APP-FFEAD181B5") === "GLC27-APP-FFEAD181B5", "full ID");
assert(normalizeApplicationId("glc27-app-ffead181b5") === "GLC27-APP-FFEAD181B5", "lowercase ID");
assert(normalizeApplicationId("FFEAD181B5") === "GLC27-APP-FFEAD181B5", "bare suffix");
assert(normalizeApplicationId("app ffead1 81b5") === "GLC27-APP-FFEAD181B5", "prefix + spaces");
assert(normalizeApplicationId("GLC27 APP FFEAD181B5") === "GLC27-APP-FFEAD181B5", "spaced full ID");
assert(normalizeApplicationId("GLCAB201327-AV-021") === "", "registration number rejected");
assert(normalizeApplicationId("GLC27-2027-MXVVH30C-FFEAD181B5") === "", "long reference rejected");
assert(normalizeApplicationId("short") === "", "short suffix rejected");
assert(normalizeDateOfBirth("2013-05-14") === "2013-05-14", "valid DOB");
assert(normalizeDateOfBirth("2013-02-30") === "", "impossible DOB rejected");
assert(normalizeDateOfBirth("14-05-2013") === "", "non-ISO DOB rejected");

const stored = dobVerifier("GLC27-APP-FFEAD181B5", "2013-05-14");
assert(/^[a-f0-9]{64}$/.test(stored), "verifier is 64 hex");
assert(stored === sha256("GLC27-APP-FFEAD181B5|2013-05-14"), "verifier derivation");
assert(dobVerifier("ffead181b5", "2013-05-14") === stored, "normalized ID gives same verifier");
// Wrong DOB / wrong ID: no match, nothing revealed.
assert(dobVerifier("GLC27-APP-FFEAD181B5", "2013-05-15") !== stored, "wrong DOB no match");
assert(dobVerifier("GLC27-APP-9397D3DB90", "2013-05-14") !== stored, "wrong ID no match");
assert(dobVerifier("GLC27-APP-FFEAD181B5", "") === "", "missing DOB no verifier");

// --- Source wiring ---
const fb = fs.readFileSync("src/firebase.js", "utf8");
for (const needle of ["registrationStatus/", "registrationEmailIndex/", "lookupRegistrationStatus", "syncRegistrationIndexes", "registrationDobVerifier", "normalizeApplicationId", "normalizeDateOfBirth"]) {
  assert(fb.includes(needle), `firebase.js missing ${needle}`);
}
assert(!fb.includes("registrationStatusLookup/"), "firebase.js must not write/read registrationStatusLookup");
assert(!fb.includes("checkRegistrationDuplicate"), "no public duplicate pre-read");
assert(!fb.includes("value.emailHash"), "lookup must not check email hash");
const questionnaire = fs.readFileSync("src/questionnaire.jsx", "utf8");
assert(questionnaire.includes("date of birth you registered with"), "lookup UI asks DOB");
assert(!questionnaire.includes("registration number, plus the email"), "lookup UI drops email/reg-number");
console.log("status-index ok: App ID + DOB verifier, rules final+transitional");
