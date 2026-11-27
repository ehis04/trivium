/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import credits from "@/lib/credits.json";

export const metadata: Metadata = { title: "Credits", description: "The data sources, photographers and licences behind Trivium." };

const DATA: Array<[string, string, string]> = [
  ["StatsBomb open data", "Event data for ten senior tournaments.", "https://github.com/hudl/open-data"],
  ["Wyscout public event data", "Euro 2016 and a cross-check on the 2018 World Cup. Pappalardo, L. et al. (2019), A public data set of spatio-temporal match events in soccer competitions, Scientific Data 6, 236. CC BY 4.0; converted and summarised to team level.", "https://doi.org/10.6084/m9.figshare.c.4415000"],
  ["FIFA Training Centre", "Published post-match reports for the 2022 and 2026 men's and 2023 women's World Cups.", "https://www.fifatrainingcentre.com/"],
  ["UEFA reports", "Published technical and physical reports.", "https://www.uefa.com/"],
  ["International results", "Public results list used for team ratings (martj42).", "https://github.com/martj42/international_results"],
  ["openfootball", "Public-domain 2026 results used as a check.", "https://github.com/openfootball/worldcup.json"],
];

export default function Credits() {
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Credits</p>
        <h1>Data and photo credits</h1>
        <p className="lede">Photographs from Wikimedia Commons, resized, cropped by the layout and darkened behind text. Changed versions of share-alike photographs are shared under the same licence. Flags are from the flag-icons project (MIT).</p>
      </header>
      <section aria-label="Data sources">
        <div className="section tight"><h2>Data</h2></div>
        <div className="sheet c3">{DATA.map(([name, text, url]) => <div key={name} className="cell"><h3>{name}</h3><p className="small">{text}</p><a className="more" href={url} rel="noreferrer" target="_blank">Source</a></div>)}</div>
      </section>
      <div className="section tight"><h2>Photographs</h2></div>
      <div className="sheet c3">
        {credits.map((c) => (
          <figure key={c.file} className="cell">
            <img src={`/photos/${c.file}.webp`} alt={c.title} loading="lazy" width={480} height={270} style={{ width: "100%", height: 200, objectFit: "cover", borderRadius: 10 }} />
            <figcaption className="stack" style={{ gap: 4 }}>
              <strong>{c.title}</strong>
              <span className="small">{c.author} · {c.licenceUrl ? <a href={c.licenceUrl} rel="noreferrer" target="_blank">{c.licence}</a> : c.licence} · <a href={c.source} rel="noreferrer" target="_blank">Source</a></span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
