const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const LEFT = 44;
const RIGHT = 551;
const BODY_WIDTH = RIGHT - LEFT;

function ascii(value) {
  return String(value ?? "")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, "-")
    .replace(/\r\n?/g, "\n")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E\n]/g, "?");
}

function pdfEscape(value) {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

// Helvetica advance widths (em fractions, AFM) so lines never run off page.
function charEm(ch) {
  if (ch === " ") return 0.278;
  if ("ilj.,:;'|!".includes(ch)) return 0.278;
  if ("ftr()[]{}-".includes(ch)) return 0.333;
  if (ch === "I") return 0.278;
  if (ch === "M") return 0.833;
  if (ch === "W") return 0.944;
  if (ch === "m") return 0.833;
  if (ch === "w") return 0.722;
  if (ch === "@") return 0.975;
  if (/[0-9]/.test(ch)) return 0.556;
  if (/[A-Z]/.test(ch)) return 0.667;
  return 0.5;
}
const textWidth = (value, size) => [...String(value)].reduce((sum, ch) => sum + charEm(ch), 0) * size;
function wrap(value, maxWidth = BODY_WIDTH, size = 10) {
  const paragraphs = ascii(value).split("\n");
  const lines = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(""); continue; }
    let line = "";
    const pushWord = (word) => {
      let rest = word;
      while (textWidth(rest, size) > maxWidth) {
        let cut = rest.length;
        while (cut > 1 && textWidth(rest.slice(0, cut), size) > maxWidth) cut -= 1;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      return rest;
    };
    for (const word of words) {
      if (!line) line = pushWord(word);
      else if (textWidth(`${line} ${word}`, size) <= maxWidth) line += ` ${word}`;
      else { lines.push(line); line = pushWord(word); }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : ["- Empty -"];
}

function dateList(values) {
  return (Array.isArray(values) ? values : []).map((value) => {
    const [year, month, day] = String(value).split("-").map(Number);
    if (!year || !month || !day) return value;
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
  }).join(", ");
}

export function buildRegistrationPdf(submission) {
  const answers = submission?.answers || {};
  const pages = [];
  let commands = [];
  let y = 0;
  let pageNumber = 0;

  const addRaw = (command) => commands.push(command);
  const text = (value, { size = 10, bold = false, color = "0.10 0.09 0.07", x = LEFT, gap = 14 } = {}) => {
    const lines = wrap(value, BODY_WIDTH - (x - LEFT), size);
    for (const line of lines) {
      if (y > 770) newPage();
      addRaw(`${color} rg BT /${bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${x} ${PAGE_HEIGHT - y} Tm (${pdfEscape(line)}) Tj ET`);
      y += gap;
    }
  };
  const newPage = () => {
    if (commands.length) pages.push(commands.join("\n"));
    pageNumber += 1;
    commands = [];
    addRaw("1 1 1 rg 0 0 595 842 re f");
    addRaw("0.09 0.08 0.07 rg 0 782 595 60 re f");
    addRaw("0.96 0.94 0.88 rg BT /F2 20 Tf 1 0 0 1 44 815 Tm (GLC27  |  PLAYER REGISTRATION) Tj ET");
    addRaw("0.95 0.29 0.25 rg 44 773 507 4 re f");
    y = 98;
  };
  const section = (heading) => {
    if (y > 735) newPage();
    y += 5;
    addRaw("0.90 0.88 0.82 RG 1 w 44 " + (PAGE_HEIGHT - y + 5) + " m 551 " + (PAGE_HEIGHT - y + 5) + " l S");
    text(heading.toUpperCase(), { size: 13, bold: true, color: "0.76 0.18 0.15", gap: 17 });
    y += 1;
  };
  const field = (label, value) => {
    if (y > 752) newPage();
    text(label, { size: 8, bold: true, color: "0.38 0.35 0.30", gap: 9 });
    text(value === undefined || value === null || value === "" ? "Not provided" : value, { size: 10, color: "0.10 0.09 0.07", gap: 12 });
    y += 2;
  };
  const paragraph = (value) => {
    text(value, { size: 9, color: "0.16 0.14 0.12", gap: 12 });
    y += 2;
  };

  newPage();
  text("Player registration", { size: 24, bold: true, color: "0.09 0.08 0.07", gap: 31 });
  text("Gala Luxuria Cup 2027", { size: 11, bold: true, color: "0.76 0.18 0.15", gap: 16 });
  text(`Application ID: ${submission?.applicationId || "Pending assignment"}`, { size: 9, bold: true, color: "0.32 0.29 0.25", gap: 13 });
  text(`Registration number: ${submission?.registrationNumber || "Pending assignment"}`, { size: 9, bold: true, color: "0.32 0.29 0.25", gap: 13 });
  text(`Reference: ${submission?.id || "GLC27"}`, { size: 8, color: "0.38 0.35 0.30", gap: 12 });
  text(`Submitted: ${submission?.submittedAt ? new Date(submission.submittedAt).toLocaleString("en-IN") : new Date().toLocaleString("en-IN")}`, { size: 9, color: "0.32 0.29 0.25", gap: 13 });

  section("01 / Personal information");
  field("Full name", answers.name);
  field("Email address", answers.email);
  field("Age", answers.age);
  field("Date of birth", answers.dob);
  field("Gender", answers.gender);
  field("Personal phone", answers.personalPhone);
  field("Guardian phone", answers.guardianPhone);

  section("02 / Club and cricket profile");
  field("Resides in Gala Luxuria", answers.resides);
  field("Cricket position", answers.cricketPosition);
  field("Batting hand", answers.battingHand);
  field("Bowling style", answers.bowlingStyle);
  field("Years playing", answers.yearsPlaying);
  field("Played in GLT10CUP 2026", answers.played2026);
  if (answers.played2026 === "Yes") {
    field("2026 team", answers.teamName);
    field("Feedback / suggestions", answers.tournamentSuggestion);
  }
  field("Cricket experience / achievements", answers.cricketExperience);

  section("03 / Availability and organising committee");
  field("Available dates", dateList(answers.availabilityDates));
  field("Time availability", answers.availabilityTimeMode === "all-day" ? "Available throughout the day" : "Specific time window");
  if (answers.availabilityTimeMode === "time-range") field("Availability by date", answers.dateAvailabilityDetails);
  field("Other availability notes", answers.availabilityNotes);
  field("Apply for the organising committee", answers.committeeInterest);
  if (answers.committeeInterest === "Yes") {
    field("Available every match day (1 hour before to 30 minutes after)", answers.committeeEveryMatchDay);
    field("Available on any day with 24 hours' notice", answers.committeeNotice24Hours);
    field("Preferred committee areas", (answers.committeeAreas || []).join(", "));
    field("Relevant skills / experience", answers.committeeExperience);
  }

  section("04 / Availability and scheduling commitment");
  paragraph("Registered players are expected to be available on all scheduled game days within the tournament period. Selecting a date in this form is a binding commitment, not a casual preference.");
  paragraph("On every game day, you must report to the venue at least 30 minutes before your scheduled match and remain available until at least 30 minutes after it concludes. This buffer covers check-in, warm-ups, team coordination, match administration, and minor schedule adjustments.");
  paragraph("Rescheduling Policy: GLC27 applies a considerably stricter rescheduling policy than previous editions. Fixtures are built directly around the availability submitted here:");
  paragraph("48-hour minimum notice: Notify the organising committee as soon as an unavoidable conflict arises, and at least 48 hours before the scheduled match.");
  paragraph("Rescheduling fines: A fine will be levied on every rescheduling request filed.");
  paragraph("No automatic approvals: Every request is reviewed against the fixture, other players' availability, and tournament logistics. Late requests (especially for confirmed fixtures) may not be accommodated.");
  paragraph("Walkovers over delays: Walkovers will be prioritised over rescheduling or cancelling matches.");
  paragraph("Accountability: Repeated late changes, late arrivals, or failing to honour declared availability may affect your participation. Any participation decision will be communicated directly by the organisers.");
  paragraph("Final authority: The organising committee holds the final decision on all scheduling and rescheduling to keep the tournament fair and consistent.");
  paragraph("Please select your dates and times carefully. Accurate availability protects every other player's commitment and keeps the tournament running on schedule.");
  field("Availability policy accepted", answers.acceptsAvailabilityPolicy ? "Yes" : "No");

  section("05 / Declaration");
  field("Details confirmed accurate", answers.confirmsAccuracy ? "Yes" : "No");
  field("Selection conditions understood", answers.understandsSelection ? "Yes" : "No");
  field("Tournament contact consent", answers.contactConsent ? "Yes" : "No");
  if (Number(answers.age) < 18 && Number(answers.age) >= 10) field("Parent / guardian agreement", answers.guardianConsent ? "Yes" : "No");
  field("Additional notes", answers.otherNotes);

  if (commands.length) pages.push(commands.join("\n"));
  for (let index = 0; index < pages.length; index += 1) {
    pages[index] += `\n0.55 0.52 0.47 RG 0.6 w 44 38 m 551 38 l S\n0.40 0.37 0.33 rg BT /F1 8 Tf 1 0 0 1 44 23 Tm (Gala Luxuria Cup 2027  -  Player Registration) Tj ET\n0.40 0.37 0.33 rg BT /F1 8 Tf 1 0 0 1 515 23 Tm (${index + 1} / ${pages.length}) Tj ET`;
  }

  const objects = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  const pageIds = pages.map((_, index) => 5 + index * 2);
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  pages.forEach((content, index) => {
    const pageId = 5 + index * 2;
    const contentId = pageId + 1;
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  let pdf = "%PDF-1.4\n%GLC27\n";
  const offsets = [0];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = pdf.length;
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index += 1) pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

export const MAX_REGISTRATION_PDF_BYTES = 1024 * 1024;

export function downloadPdfBytes(bytes, filename = "GLC27-Registration.pdf") {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  return bytes;
}

export function registrationPdfFilename(name = "Player") {
  const player = ascii(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "player";
  return `GLC27-Registration-${player}.pdf`;
}


export function pdfBytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}


export function base64ToPdfBytes(base64) {
  const value = String(base64 || "").trim();
  if (!value || value.length > Math.ceil(MAX_REGISTRATION_PDF_BYTES / 3) * 4) {
    throw new Error("The stored PDF data is empty or exceeds the 1 MB limit.");
  }
  if (value.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("The stored PDF data is not valid Base64.");
  }
  let binary;
  try {
    binary = atob(value);
  } catch {
    throw new Error("The stored PDF data is not valid Base64.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let offset = 0; offset < binary.length; offset += 1) bytes[offset] = binary.charCodeAt(offset);
  return bytes;
}

export async function sha256Hex(bytes) {
  if (!globalThis.crypto?.subtle) throw new Error("Secure PDF verification is unavailable in this browser.");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function getVerifiedRegistrationPdf(record) {
  if (record?.pdfEncoding !== "base64" || record?.pdfContentType !== "application/pdf" || !record?.pdfBase64 || !record?.pdfSha256) {
    throw new Error("This registration does not contain a complete PDF archive.");
  }
  const bytes = base64ToPdfBytes(record.pdfBase64);
  if (bytes.byteLength > MAX_REGISTRATION_PDF_BYTES) throw new Error("The stored PDF exceeds the permitted 1 MB size.");
  if (Number(record.pdfSizeBytes) !== bytes.byteLength) throw new Error("PDF size verification failed. The stored file may be damaged.");
  const signature = new TextDecoder("ascii").decode(bytes.subarray(0, 5));
  if (signature !== "%PDF-") throw new Error("The stored file is not a valid PDF.");
  const actualHash = await sha256Hex(bytes);
  if (actualHash !== String(record.pdfSha256).toLowerCase()) throw new Error("PDF integrity verification failed. The stored file may have been altered.");
  return new Blob([bytes], { type: "application/pdf" });
}
