import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy", description: "What Trivium stores, what it sends and what it does not collect." };

export default function Privacy() {
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Privacy</p>
        <h1>Privacy policy</h1>
        <p className="lede">Last updated 25 November 2026.</p>
      </header>
      <section className="section">
        <h2>What the app shows</h2>
        <p>Trivium shows tactical profiles of national teams at team and tournament level. It contains no information about individual players: no names, dates of birth, shirt numbers or player profiles.</p>
      </section>
      <section className="section">
        <h2>What stays on your device</h2>
        <p>The view you choose (coach, analyst, fan or federation), the teams you follow, and saved copies of pages for offline use. This stays on your device and is never sent to us. Clearing the app’s storage removes it.</p>
      </section>
      <section className="section">
        <h2>What is sent when you use the app</h2>
        <ul className="stack" style={{ paddingLeft: 18 }}>
          <li>To show data, the app asks our data service for team, match and tournament tables. These requests carry no account or personal details.</li>
          <li>If you use Ask, the text of your question is sent to our data service. Do not type personal details. The question is not stored or written to logs. A shortened, salted code made from your connection is used only to limit how many questions one device can send.</li>
          <li>When the shared monthly limit allows it, an answer may be written by a language model from Anthropic. In that case the question and a small summary table of team-level results are sent to Anthropic to produce the answer. No other data is sent.</li>
          <li>Our hosting providers keep standard technical logs of requests, such as the address a request came from, for security and to keep the service running.</li>
        </ul>
      </section>
      <section className="section">
        <h2>What we do not do</h2>
        <p>There are no accounts, no advertising, no analytics or tracking tools, and no sale or sharing of data. The app does not use your location, contacts, camera or microphone.</p>
      </section>
      <section className="section">
        <h2>Children</h2>
        <p>The app is not directed at children and collects no personal information from anyone. The data it shows is aggregated to teams.</p>
      </section>
      <section className="section">
        <h2>Contact</h2>
        <p>For privacy questions, contact the project owner at the address listed on the store page.</p>
      </section>
    </div>
  );
}
