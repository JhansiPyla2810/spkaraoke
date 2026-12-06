import nodemailer from "nodemailer";

// Sends an alert email to the admins over Gmail SMTP (app password).
// Returns false if alert email isn't configured, so callers never throw.
export async function sendAlertEmail(subject: string, text: string): Promise<boolean> {
  const user = process.env.ALERT_SMTP_USER;
  const pass = process.env.ALERT_SMTP_PASS;
  const to = process.env.ALERT_EMAIL_TO;
  if (!user || !pass || !to) return false;
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  await transport.sendMail({ from: `Satya Pyla Karaoke <${user}>`, to, subject, text });
  return true;
}
