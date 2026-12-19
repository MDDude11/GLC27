import { ComicTitle, SiteFrame } from "./components.jsx";
import { sitePath } from "./data.js";

export default function AboutPage() {
  return <SiteFrame active="about">
    <main className="section-wrap page-section utility-page">
      <div className="page-heading"><div><p className="eyebrow">GALA LUXURIA CUP / 2027</p><ComicTitle>About the <i>season.</i></ComicTitle></div></div>
      <section className="about-stack">
        <article className="comic-panel paper-panel about-hero">
          <span className="panel-kicker">GALA LUXURIA CUP 2027</span>
          <ComicTitle as="h2">A tournament built around the game.</ComicTitle>
          <p>GLC27 brings players together for another edition of the Gala Luxuria Cup. Find tournament information, follow match updates and register your availability through the official website.</p>
          <a className="comic-button primary" href={sitePath("/questionnaire.html")}>Player registration <span>→</span></a>
        </article>
        <div className="about-columns">
          <article className="comic-panel dark-panel">
            <span className="panel-kicker">THE TOURNAMENT</span>
            <h3>Play. Compete. Represent.</h3>
            <p>Keep an eye on the website for tournament announcements, fixtures and match updates.</p>
          </article>
          <article className="comic-panel paper-panel">
            <span className="panel-kicker">PLAYER REGISTRATION</span>
            <h3>Register for GLC27.</h3>
            <p>Complete the registration form with your cricket profile and availability so the organisers can plan the tournament.</p>
            <a className="text-link" href={sitePath("/questionnaire.html")}>Open registration ↗</a>
          </article>
        </div>
      </section>
    </main>
  </SiteFrame>;
}
