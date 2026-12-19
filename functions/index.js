import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAppCheck } from "firebase-admin/app-check";
import nodemailer from "nodemailer";

if (!getApps().length) initializeApp();

const SMTP_HOST = defineSecret("GLC27_SMTP_HOST");
const SMTP_PORT = defineSecret("GLC27_SMTP_PORT");
const SMTP_USER = defineSecret("GLC27_SMTP_USER");
const SMTP_PASSWORD = defineSecret("GLC27_SMTP_PASSWORD");
const ADMIN_EMAIL = "manaansh2@gmail.com";

const recentRequests = new Map();
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const RATE_WINDOW_MS = 30 * 60 * 1000;
const RATE_LIMIT = 4;

function emailLooksValid(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isRateLimited(ip) {
  const now = Date.now();
  for (const [key, times] of recentRequests.entries()) {
    if (!times.some((time) => now - time < RATE_WINDOW_MS)) recentRequests.delete(key);
  }
  const recent = (recentRequests.get(ip) || []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    recentRequests.set(ip, recent);
    return true;
  }
  recent.push(now);
  recentRequests.set(ip, recent);
  return false;
}

const ALLOWED_ORIGINS = [
  "https://mddude11.github.io",
  "https://glc2k27.web.app",
  "https://glc2k27.firebaseapp.com",
  /^http:\/\/localhost(?::\d+)?$/,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/
];

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return ALLOWED_ORIGINS.some((allowed) => (allowed instanceof RegExp ? allowed.test(origin) : allowed === origin));
}

export const sendRegistrationEmail = onRequest({
  region: "asia-southeast1",
  cors: ALLOWED_ORIGINS,
  secrets: [SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD],
  maxInstances: 2,
  concurrency: 10,
  memory: "256MiB",
  timeoutSeconds: 30
}, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).json({ message: "This request method is not supported." });
    return;
  }

  const origin = String(req.get("origin") || "");
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ message: "This registration request is not permitted from this website." });
    return;
  }

  if (process.env.FUNCTIONS_EMULATOR !== "true") {
    const appCheckToken = String(req.get("X-Firebase-AppCheck") || "");
    if (!appCheckToken) {
      res.status(401).json({ message: "The registration security check is missing. Refresh the page and try again." });
      return;
    }
    try {
      const claims = await getAppCheck().verifyToken(appCheckToken, { consume: true });
      if (claims?.alreadyConsumed) {
        res.status(401).json({ message: "This registration request has already been used. Please submit again." });
        return;
      }
    } catch (error) {
      console.warn("Registration App Check verification failed.", error?.message || error);
      res.status(401).json({ message: "The registration security check could not be verified. Refresh the page and try again." });
      return;
    }
  }

  const body = req.body || {};
  if (body.website) {
    res.status(200).json({ ok: true });
    return;
  }

  const ip = String(req.ip || req.socket?.remoteAddress || "unknown");
  if (isRateLimited(ip)) {
    res.status(429).json({ message: "Too many email requests. Please try again later." });
    return;
  }

  const playerName = String(body.playerName || "").trim().slice(0, 100);
  const playerEmail = String(body.playerEmail || "").trim().toLowerCase();
  const submissionId = String(body.submissionId || "").trim().slice(0, 80);
  const pdfBase64 = String(body.pdfBase64 || "");

  if (!playerName || !emailLooksValid(playerEmail) || !/^GLC27-2027-[A-Z0-9]+$/.test(submissionId) || !pdfBase64) {
    res.status(400).json({ message: "Some registration details are missing or invalid." });
    return;
  }
  if (pdfBase64.length > Math.ceil(MAX_PDF_BYTES * 4 / 3) + 16) {
    res.status(413).json({ message: "The registration PDF is too large to email." });
    return;
  }

  let pdf;
  try {
    pdf = Buffer.from(pdfBase64, "base64");
  } catch {
    res.status(400).json({ message: "The registration PDF could not be read." });
    return;
  }
  if (!pdf.length || pdf.length > MAX_PDF_BYTES || pdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
    res.status(400).json({ message: "The registration PDF is invalid." });
    return;
  }

  try {
    const port = Number(SMTP_PORT.value() || 465);
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST.value(),
      port,
      secure: port === 465,
      auth: { user: SMTP_USER.value(), pass: SMTP_PASSWORD.value() }
    });
    const adminEmail = ADMIN_EMAIL;

    const attachment = {
      filename: `GLC27-Registration-${submissionId}.pdf`,
      content: pdf,
      contentType: "application/pdf"
    };
    const from = `GLC27 Registrations <${SMTP_USER.value()}>`;
    const safeName = playerName.replace(/[\r\n<>]/g, " ");

    await transporter.sendMail({
      from,
      to: adminEmail,
      replyTo: playerEmail,
      subject: `GLC27 registration - ${safeName}`,
      text: `A GLC27 registration has been submitted.\n\nPlayer: ${safeName}\nPlayer email: ${playerEmail}\nReference: ${submissionId}\n\nThe completed registration PDF is attached.`,
      attachments: [attachment]
    });

    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("GLC27 registration email delivery failed:", error?.message || error);
    res.status(503).json({ message: "Email delivery is temporarily unavailable. Please download the PDF and try again later." });
  }
});
