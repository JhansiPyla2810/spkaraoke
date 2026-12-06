"use client";

import { LangProvider } from "@/lib/LangProvider";
import Nav from "./Nav";
import Hero from "./Hero";
import About from "./About";
import Events from "./Events";
import Contact from "./Contact";
import FooterAndLegends from "./FooterAndLegends";
import AccessEndedNotice from "./AccessEndedNotice";
import AccessRefresher from "./AccessRefresher";
import type { EndedCode } from "@/lib/accessEnded";

export default function HomeClient({
  isApp = false,
  signedIn = false,
  sessionToken,
  endedCode,
}: {
  isApp?: boolean;
  signedIn?: boolean;
  sessionToken?: string;
  endedCode?: EndedCode;
}) {
  return (
    <LangProvider>
      {isApp && <AccessRefresher />}
      <Nav
        isApp={isApp}
        signedIn={signedIn}
        sessionToken={sessionToken}
        accessPausedCode={endedCode && endedCode !== "invalid_session" ? endedCode : undefined}
      />
      {endedCode && (
        <div style={{ position: "relative", zIndex: 5, padding: "88px 16px 0" }}>
          <AccessEndedNotice code={endedCode} />
        </div>
      )}
      <Hero isApp={isApp} />
      <About isApp={isApp} />
      <Events />
      <Contact />
      <FooterAndLegends />
    </LangProvider>
  );
}
