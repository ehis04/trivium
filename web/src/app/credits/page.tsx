/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import credits from "@/lib/credits.json";

export const metadata: Metadata = { title: "Photo credits", description: "The photographers and licences behind the pictures used in Trivium." };

export default function Credits() {
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Credits</p>
        <h1>Photo credits</h1>
        <p className="lede">Photographs from Wikimedia Commons, resized, cropped by the layout and darkened behind text. Changed versions of share-alike photographs are shared under the same licence. Flags are from the flag-icons project (MIT).</p>
      </header>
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
