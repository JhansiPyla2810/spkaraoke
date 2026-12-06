import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | Satya Pyla Karaoke",
  description: "How Satya Pyla Karaoke handles your information.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  const h2: React.CSSProperties = { fontSize: "1.2rem", marginTop: 28 };
  const p: React.CSSProperties = { color: "var(--muted)", marginTop: 10, maxWidth: "68ch", lineHeight: 1.6 };
  return (
    <div className="wrap" style={{ padding: "56px 24px 80px" }}>
      <h1 style={{ fontSize: "clamp(1.8rem,3.5vw,2.4rem)" }}>Privacy Policy</h1>
      <p style={p}>Last updated: 1 December 2026</p>
      <p style={p}>
        This policy explains what information Satya Pyla Karaoke (&ldquo;we&rdquo;) collects through
        this website and our desktop app, and how we use it.
      </p>

      <h2 style={h2}>What we collect</h2>
      <p style={p}>
        When you sign in with Google to watch videos or use the app, we receive your email address
        and name from Google so we can check that you have access. For the desktop app we also
        record a device identifier and the dates of your subscription. Videos you download for
        offline use are stored encrypted on your device.
      </p>

      <h2 style={h2}>How we use it</h2>
      <p style={p}>
        Only to give you access to the karaoke videos you are entitled to, to manage your
        subscription, and to prevent the content from being shared outside your access. We do not
        sell your information and we do not share it with advertisers.
      </p>

      <h2 style={h2}>Google user data</h2>
      <p style={p}>
        Our use of information received from Google is limited to identifying you at sign-in. The
        site also connects to the Google Drive account that stores our own videos; it does not
        access your Google Drive.
      </p>

      <h2 style={h2}>Storage and retention</h2>
      <p style={p}>
        Your information is kept in our secured database for as long as you have access or a
        subscription, and removed on request.
      </p>

      <h2 style={h2}>Your choices</h2>
      <p style={p}>
        You can ask us to delete your information at any time by contacting us using the details on
        our homepage.
      </p>

      <h2 style={h2}>Changes</h2>
      <p style={p}>We may update this policy; the date above shows the latest version.</p>
    </div>
  );
}
