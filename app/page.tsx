"use client";

import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import AppPreview from "@/components/AppPreview";
import BgIllustration from "@/components/BgIllustration";
import { content, STANDARDS, type Lang } from "./content";

export default function Home() {
  const [lang, setLang] = useState<Lang>("fr");
  const [open, setOpen] = useState<number | null>(0);
  const t = content[lang];

  useEffect(() => {
    try {
      const saved = localStorage.getItem("pathitz-lang");
      if (saved === "fr" || saved === "en") setLang(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("pathitz-lang", lang);
    } catch {}
  }, [lang]);

  useEffect(() => {
    const els = document.querySelectorAll(".reveal");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("in")),
      { threshold: 0.12 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [lang]);

  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <a href="#top" className="brand">
            <Logo size={30} />
            <span>PATHITZ</span>
          </a>
          <nav className="links">
            <a href="#modules">{t.nav.modules}</a>
            <a href="#how">{t.nav.how}</a>
            <a href="#roadmap">{t.nav.roadmap}</a>
            <a href="#faq">{t.nav.faq}</a>
            <a href="/quick" className="nav-quick">{t.nav.quick}</a>
          </nav>
          <div className="nav-right">
            <div className="lang" role="group" aria-label="Language">
              {(["fr", "en"] as Lang[]).map((l) => (
                <button key={l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
            <a href="/app" className="btn btn-sm">{t.nav.launch}</a>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="glow g1" />
          <div className="glow g2" />
          <div className="wrap hero-in">
            <div className="hero-text">
              <span className="pill">
                <span className="pill-in">
                  <span className="ping"><i /></span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>
                  <b>{t.badge.split(" · ")[0]}</b>
                  <em>{t.badge.split(" · ")[1]}</em>
                </span>
              </span>
              <h1>
                {t.hero.title1} <span className="grad">{t.hero.title2}</span>
              </h1>
              <p className="lead">{t.hero.sub}</p>
              <div className="cta">
                <a href="/app" className="btn">{t.hero.cta} →</a>
                <a href="#modules" className="btn ghost">{t.hero.cta2}</a>
              </div>
              <dl className="stats">
                {t.hero.stats.map(([v, l]) => (
                  <div key={v}>
                    <dt>{v}</dt>
                    <dd>{l}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="hero-art" aria-hidden>
              <div className="ring" />
              <Logo size={420} animate />
            </div>
          </div>
        </section>

        <section className="strip">
          <div className="wrap strip-in">
            <span className="strip-label">{t.standards.label}</span>
            <div className="chips">{STANDARDS.map((s) => <span key={s}>{s}</span>)}</div>
            <span className="strip-note">{t.standards.note}</span>
          </div>
        </section>

        <section className="sec preview-sec">
          <div className="wrap">
            <h2 className="reveal">{lang === "fr" ? "Votre espace de conception, en action" : "Your design workspace, in action"}</h2>
            <p className="sub reveal">
              {lang === "fr"
                ? "Dessinez le parcours, affectez les câbles et voyez le remplissage et le statut se mettre à jour."
                : "Draw the route, assign cables and watch fill and status update live."}
            </p>
            <div className="reveal"><AppPreview /></div>
          </div>
        </section>

        <section id="modules" className="sec">
          <div className="wrap">
            <h2 className="reveal">{t.modulesTitle}</h2>
            <p className="sub reveal">{t.modulesSub}</p>
            <div className="grid">
              {t.modules.map(([k, name, desc]) => (
                <article key={k} className="card reveal">
                  <span className="k">{k}</span>
                  <h3>{name}</h3>
                  <p>{desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="quick" className="sec quick-sec">
          <div className="wrap quick-in reveal">
            <div>
              <span className="quick-badge">★ {t.quick.badge}</span>
              <h2>{t.quick.title}</h2>
              <p className="sub" style={{ marginBottom: 20 }}>{t.quick.sub}</p>
              <a href="/quick" className="btn">{t.quick.cta} →</a>
            </div>
            <ul className="quick-list">
              {t.quick.items.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        </section>

        <section id="how" className="sec alt">
          <div className="wrap">
            <h2 className="reveal">{t.howTitle}</h2>
            <p className="sub reveal">{t.howSub}</p>
            <ol className="steps">
              {t.steps.map(([h, p], i) => (
                <li key={h} className="reveal">
                  <span className="num">{i + 1}</span>
                  <div>
                    <h3>{h}</h3>
                    <p>{p}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="trust reveal">
              <h3>{t.trustTitle}</h3>
              <ul>{t.trust.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          </div>
        </section>

        <section id="roadmap" className="sec">
          <div className="wrap">
            <h2 className="reveal">{t.roadmapTitle}</h2>
            <p className="sub reveal">{t.roadmapSub}</p>
            <div className="road">
              {t.roadmap.map(([n, h, w, p]) => (
                <div key={n} className="rstep reveal">
                  <span className="rn">{n}</span>
                  <h3>{h}</h3>
                  <span className="wk">{w}</span>
                  <p>{p}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="sec alt">
          <div className="wrap narrow">
            <h2 className="reveal">{t.faqTitle}</h2>
            <div className="faq">
              {t.faq.map(([q, a], i) => (
                <div key={q} className="reveal">
                  <div className={"qa" + (open === i ? " open" : "")}>
                    <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                      {q}
                      <span>{open === i ? "−" : "+"}</span>
                    </button>
                    {open === i && <p>{a}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="final">
          <BgIllustration />
          <div className="wrap reveal">
            <Logo size={72} />
            <h2>{t.finalTitle}</h2>
            <p className="sub">{t.finalSub}</p>
            <a href="/app" className="btn">{t.hero.cta} →</a>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <div className="brand"><Logo size={24} /><span>PATHITZ</span></div>
          <p>{t.footer}</p>
          <small>{t.rights} · v1.0</small>
        </div>
      </footer>
    </>
  );
}
