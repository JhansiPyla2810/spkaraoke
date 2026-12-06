import { endedNotice, type EndedCode } from "@/lib/accessEnded";

// Shown when the app has signed someone out because their access ended,
// so they're told why instead of just landing on a sign-in button.
export default function AccessEndedNotice({ code, action }: { code: EndedCode; action?: React.ReactNode }) {
  const { title, body } = endedNotice(code);
  return (
    <div
      role="alert"
      style={{
        maxWidth: 640,
        margin: "20px auto",
        padding: "18px 20px",
        borderRadius: 12,
        border: "1px solid var(--line)",
        background: "var(--surface)",
        color: "var(--ink)",
        textAlign: "center",
      }}
    >
      <h3 style={{ marginBottom: 8 }}>{title}</h3>
      <p style={{ color: "var(--muted)", fontSize: ".92rem", lineHeight: 1.5 }}>{body}</p>
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}
