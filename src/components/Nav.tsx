"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/LangProvider";
import AppSignInLink from "./AppSignInLink";
import type { EndedCode } from "@/lib/accessEnded";
import AppSignOutButton from "./AppSignOutButton";
import AppDownloadsLink from "./AppDownloadsLink";

const SECTIONS = ["home", "about", "events", "contact"] as const;

export default function Nav({
  isApp = false,
  signedIn = false,
  sessionToken,
  accessPausedCode,
}: {
  isApp?: boolean;
  signedIn?: boolean;
  sessionToken?: string;
  // Still signed in, but the subscription is paused/ended (see HomeClient).
  accessPausedCode?: EndedCode;
}) {
  const { lang, setLang, t } = useLang();
  const [active, setActive] = useState<string>("home");

  useEffect(() => {
    function updateActive() {
      const probe = window.scrollY + window.innerHeight * 0.3;
      let current: (typeof SECTIONS)[number] = SECTIONS[0];
      for (const id of SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= probe) current = id;
      }
      setActive(current);
    }
    let ticking = false;
    function onScroll() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          updateActive();
          ticking = false;
        });
      }
    }
    updateActive();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav>
      <div className="navrow">
        <div className="brand">
          <img className="brand-logo" src="/assets/logo-sm.png" alt="" width={34} height={34} />
          Satya Pyla Karaoke
        </div>
        <div className="navlinks">
          <a href="#home" className={active === "home" ? "active" : ""}>{t.navHome}</a>
          <a href="#about" className={active === "about" ? "active" : ""}>{t.navAbout}</a>
          <a href="#events" className={active === "events" ? "active" : ""}>{t.navEvents}</a>
          <a href="#contact" className={active === "contact" ? "active" : ""}>{t.navContact}</a>
        </div>
        <div className="navactions">
          <div className="lang-toggle" role="group" aria-label="Language">
            <button type="button" className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>EN</button>
            <button type="button" className={lang === "te" ? "active" : ""} onClick={() => setLang("te")}>తె</button>
          </div>
          {isApp ? (
            // Only ever rendered inside the desktop/Mac app (detected
            // server-side via its user-agent marker) - same spot and look
            // as the website's own "Get Access" CTA, which is hidden here
            // since subscribed app members already have access this way.
            <AppSignInLink
              isApp={isApp}
              signedIn={signedIn}
              sessionToken={sessionToken}
              fallbackHref="#contact"
              fallbackLabel={t.navGetAccess}
              className="navcta"
              accessPausedLabel={
                accessPausedCode === "expired"
                  ? "Subscription ended"
                  : accessPausedCode === "suspended"
                    ? "Subscription paused"
                    : accessPausedCode
                      ? "Subscription inactive"
                      : undefined
              }
            />
          ) : (
            <a className="navcta" href="#contact">{t.navGetAccess}</a>
          )}
          {isApp && (signedIn || !!accessPausedCode) && <AppDownloadsLink className="navcta" />}
          {isApp && (signedIn || !!accessPausedCode) && <AppSignOutButton className="navcta" />}
        </div>
      </div>
    </nav>
  );
}
