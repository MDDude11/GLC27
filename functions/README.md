# GLC27 registration email function

The browser creates a PDF copy of each registration. The server sends that PDF **only to the organiser mailbox `manaansh2@gmail.com`**. The applicant's email address is used as the reply-to address; no copy is sent to the applicant. The form offers the applicant a local PDF download after successful submission.

Set these SMTP secrets in the `glc2k27` Firebase project before deploying the function:

```bash
firebase functions:secrets:set GLC27_SMTP_HOST
firebase functions:secrets:set GLC27_SMTP_PORT
firebase functions:secrets:set GLC27_SMTP_USER
firebase functions:secrets:set GLC27_SMTP_PASSWORD
```

Use an SMTP provider and an app-specific password/token. Do not use an ordinary mailbox password. The recipient address is fixed in the server-side function and is not accepted from the browser.

Deploy the email function:

```bash
firebase deploy --only functions:sendRegistrationEmail
```

The Hosting rewrite in `firebase.json` exposes it at `/api/send-registration-email`. The endpoint enforces an allowed-origin check, Firebase App Check with a consumed single-use token, input validation, PDF signature/size validation, a honeypot field and a basic per-instance rate limit. The per-instance rate limit is supplemental and should not be treated as a distributed abuse-control system.


Register the production web app with Firebase App Check using reCAPTCHA v3. Add `mddude11.github.io`, `glc2k27.web.app` or the actual production hostname to the reCAPTCHA domain list. Set `VITE_FIREBASE_APPCHECK_SITE_KEY` as a GitHub Actions repository variable so it is embedded at build time. The function rejects production requests without a valid, unused App Check token. Grant the function's default compute service account the Firebase App Check Token Verifier role.
