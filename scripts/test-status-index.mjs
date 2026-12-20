import fs from "node:fs";
import crypto from "node:crypto";
const rules = JSON.parse(fs.readFileSync("database.rules.json", "utf8")).rules;
const assert = (c, m) => { if (!c) throw new Error(m); };
assert(!rules.registrations[".read"] || String(rules.registrations[".read"]).includes("manaansh2"), "registrations must stay admin-read");
for (const node of ["registrationStatus", "registrationEmailIndex", "registrationStatusLookup"]) {
  assert(rules[node], `${node} missing`);
  assert(!rules[node][".read"], `${node} must not be list-readable`);
}
assert(rules.registrationStatus.$applicationId[".read"] === true, "status per-child read");
const hash = crypto.createHash("sha256").update("test@example.com").digest("hex");
assert(/^[a-f0-9]{64}$/.test(hash), "email hash shape");
const fb = fs.readFileSync("src/firebase.js", "utf8");
for (const needle of ["registrationStatus/", "registrationEmailIndex/", "registrationStatusLookup/", "checkRegistrationDuplicate", "lookupRegistrationStatus", "syncRegistrationIndexes"]) assert(fb.includes(needle), `firebase.js missing ${needle}`);
console.log("status-index sanity ok");
