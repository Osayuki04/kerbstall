import { demoPhoto } from "@/lib/photos";

type Item = { photo: string; name: string; type: string };

/** One row of real businesses drifting sideways: shows at a glance how many kinds of business run on Kerbstall. */
export function PhotoRail({ items }: { items: Item[] }) {
  return (
    <div className="hx-rail" aria-label="Some of the businesses on Kerbstall">
      <ul className="hx-rail-track">
        {[...items, ...items].map((b, i) => (
          <li key={`${b.name}-${i}`} className="hx-rail-card" aria-hidden={i >= items.length ? true : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demoPhoto(b.photo)} alt="" loading={i < 6 ? undefined : "lazy"} />
            <span className="hx-rail-label">
              <span className="heading">{b.name}</span>
              <span className="small">{b.type}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
