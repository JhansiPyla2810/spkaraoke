"use client";

import { useLang } from "@/lib/LangProvider";
import Reveal from "./Reveal";

export default function About({ isApp = false }: { isApp?: boolean }) {
  const { t } = useLang();
  const steps = [
    [t.tstep1h, t.tstep1p],
    [t.tstep2h, t.tstep2p],
    [t.tstep3h, t.tstep3p],
    [t.tstep4h, t.tstep4p],
  ];
  return (
    <section id="about">
      <Reveal className="wrap about-grid">
        <div>
          <span className="eyebrow">{t.aboutEyebrow}</span>
          <h2 style={{ marginTop: 10 }}>{t.aboutH2}</h2>
          <p style={{ color: "var(--muted)", marginTop: 14 }}>{t.aboutP}</p>
          <div className="lang-cloud">
            <span className="lang-pill">{t.langTeluguPill} <b>5,000+</b></span>
            <span className="lang-pill">{t.langHindiPill} <b>1,000+</b></span>
          </div>
          {/* Subscription + desktop app. Hidden inside the app itself.
             Payments will be added here later. */}
          {!isApp && (
            <div
              style={{
                marginTop: 24,
                padding: "18px 20px",
                border: "1px solid var(--line)",
                borderRadius: 12,
                background: "var(--surface)",
              }}
            >
              <h3 style={{ fontSize: "1.1rem" }}>Our app — all songs, one monthly subscription</h3>
              <p style={{ color: "var(--muted)", marginTop: 8, fontSize: ".95rem" }}>
                Subscribe monthly to access our entire karaoke library through the Satya Pyla
                Karaoke desktop app, and download songs to sing offline.
              </p>
              <a
                className="btn btn-ghost"
                style={{ marginTop: 14, display: "inline-block" }}
                href="https://github.com/JhansiPyla2810/spkaraoke-releases/releases/latest"
                target="_blank"
                rel="noopener noreferrer"
              >
                Download for Windows
              </a>
            </div>
          )}
        </div>
        <div className="timeline">
          {steps.map(([h, p], i) => (
            <div className="tstep" key={i}>
              <div className="num">{i + 1}</div>
              <div>
                <h4>{h}</h4>
                <p>{p}</p>
              </div>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
