// Why a subscriber was sent back to sign-in, and what to tell them. The
// codes travel in a URL (?ended=...), so only known ones are ever accepted.
export type EndedCode = "expired" | "suspended" | "revoked" | "none" | "invalid_session";

const CODES: EndedCode[] = ["expired", "suspended", "revoked", "none", "invalid_session"];

export function parseEnded(value: string | null | undefined): EndedCode | undefined {
  return CODES.find((c) => c === value);
}

export function endedNotice(code: EndedCode): { title: string; body: string } {
  switch (code) {
    case "expired":
      return {
        title: "Your subscription has ended",
        body: "Your access to all songs has expired. Please renew your subscription to keep singing. Songs you downloaded will play again once you renew.",
      };
    case "suspended":
      return {
        title: "Your subscription is paused",
        body: "Your access has been paused. Please contact us to resume it. Songs you downloaded will play again once it's resumed.",
      };
    case "revoked":
    case "none":
      return {
        title: "Your subscription isn't active",
        body: "Your access to the app has ended. Please contact us to renew or if you think this is a mistake.",
      };
    case "invalid_session":
      return {
        title: "You've been signed out",
        body: "This happens when you sign in on another device or your access changes. Please sign in again. If that doesn't work, your subscription may have ended, so please contact us to renew.",
      };
  }
}
