import assert from "node:assert/strict";
import {
  buildRegistrationPdf,
  pdfBytesToBase64,
  base64ToPdfBytes,
  sha256Hex,
  getVerifiedRegistrationPdf,
  MAX_REGISTRATION_PDF_BYTES
} from "../src/registration-pdf.js";

const dates = [];
for (let date = new Date(Date.UTC(2027, 4, 1)); date <= new Date(Date.UTC(2027, 6, 20)); date.setUTCDate(date.getUTCDate() + 1)) {
  dates.push(date.toISOString().slice(0, 10));
}
const openText = "A".repeat(500);
const submission = {
  id: "GLC27-2027-TEST-1234567890",
  submittedAt: "2026-12-19T00:00:00.000Z",
  answers: {
    name: "Test Player",
    email: "test@example.com",
    age: "18",
    dob: "2008-01-01",
    gender: "Male",
    personalPhone: "+91 9876543210",
    guardianPhone: "+91 9876543210",
    resides: "Yes",
    cricketPosition: "All-rounder",
    battingHand: "Right",
    bowlingStyle: "Right arm medium",
    yearsPlaying: "5 years",
    played2026: "Yes",
    teamName: "MAP",
    tournamentSuggestion: openText,
    cricketExperience: openText,
    availabilityDates: dates,
    availabilityTimeMode: "time-range",
    dateAvailabilityDetails: openText,
    availabilityNotes: openText,
    committeeInterest: "Yes",
    committeeEveryMatchDay: "Yes",
    committeeNotice24Hours: "Yes",
    committeeAreas: ["Scoring", "Photography / media"],
    committeeExperience: openText,
    otherNotes: "B".repeat(1000),
    acceptsAvailabilityPolicy: true,
    confirmsAccuracy: true,
    understandsSelection: true,
    contactConsent: true,
    guardianConsent: true
  }
};

const originalBytes = buildRegistrationPdf(submission);
assert.ok(originalBytes.byteLength > 0);
assert.ok(originalBytes.byteLength <= MAX_REGISTRATION_PDF_BYTES, "Generated PDF must fit the 1 MiB limit");
assert.equal(new TextDecoder("ascii").decode(originalBytes.subarray(0, 5)), "%PDF-");

const base64 = pdfBytesToBase64(originalBytes);
const restoredBytes = base64ToPdfBytes(base64);
assert.deepEqual(Buffer.from(restoredBytes), Buffer.from(originalBytes), "Base64 round-trip must preserve every PDF byte");

const hash = await sha256Hex(originalBytes);
const verifiedBlob = await getVerifiedRegistrationPdf({
  pdfEncoding: "base64",
  pdfContentType: "application/pdf",
  pdfBase64: base64,
  pdfSizeBytes: originalBytes.byteLength,
  pdfSha256: hash
});
assert.equal(verifiedBlob.size, originalBytes.byteLength);

await assert.rejects(
  () => getVerifiedRegistrationPdf({
    pdfEncoding: "base64",
    pdfContentType: "application/pdf",
    pdfBase64: `${base64.slice(0, -4)}AAAA`,
    pdfSizeBytes: originalBytes.byteLength,
    pdfSha256: hash
  }),
  /integrity verification failed|size verification failed/
);

console.log(`Registration PDF tests passed (${originalBytes.byteLength.toLocaleString("en-US")} bytes, ${dates.length} availability dates, SHA-256 round-trip and tamper detection).`);
