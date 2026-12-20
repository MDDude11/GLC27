import { ComicTitle, SiteFrame } from "./components.jsx";
import { sitePath } from "./data.js";

export default function AboutPage() {
  return <SiteFrame active="about">
    <main className="section-wrap page-section utility-page">
      <div className="page-heading"><div><ComicTitle>About <i>GLC27.</i></ComicTitle></div></div>
      <section className="about-stack">
        <article className="comic-panel paper-panel about-hero">
          <ComicTitle as="h2">Back for another season.</ComicTitle>
          <p>Fixtures, scores, registrations. All here.</p>
          <a className="comic-button primary" href={sitePath("/questionnaire.html")}>Register to play <span aria-hidden="true">→</span></a>
        </article>
        <div className="about-columns">
          <article className="comic-panel dark-panel">
            <h3>Play hard. Talk louder.</h3>
            <p>Fixtures and match updates land here first.</p>
          </article>
          <article className="comic-panel paper-panel">
            <h3>Want in?</h3>
            <p>Fill in your cricket profile and availability. That's it.</p>
            <a className="text-link" href={sitePath("/questionnaire.html")}>Open registration <span aria-hidden="true">↗</span></a>
          </article>
        </div>
      </section>
    </main>
  </SiteFrame>;
}
