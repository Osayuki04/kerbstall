import { demoPhoto } from "@/lib/photos";

type Item = { photo: string; name: string; type: string };

/** Two rows of real businesses drifting in opposite directions: shows at a glance how many kinds of business run on Kerbstall. */
export function PhotoRail({ top, bottom }: { top: Item[]; bottom: Item[] }) {
  return (
    <div className="hx-rail" aria-label="Some of the businesses on Kerbstall">
      {[top, bottom].map((row, r) => (
        <div key={r} className={`hx-rail-row${r ? " reverse" : ""}`}>
          <ul className="hx-rail-track">
            {[...row, ...row].map((b, i) => (
              <li key={`${b.name}-${i}`} className="hx-rail-card" aria-hidden={i >= row.length ? true : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto(b.photo)} alt="" loading={r ? "lazy" : undefined} />
                <span className="hx-rail-label">
                  <span className="heading">{b.name}</span>
                  <span className="caption">{b.type}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
