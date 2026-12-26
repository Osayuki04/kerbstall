import { demoPhoto } from "@/lib/photos";

type Item = { photo: string; name: string; type: string };

/** Real businesses on Kerbstall, food first, used on the home page and the business page. */
export const RAIL: Item[] = [
  { photo: "prepbydami/cover.jpg", name: "Prep by Dami", type: "Meal prep" },
  { photo: "fadefactory/cover.jpg", name: "Fade Factory", type: "Barber" },
  { photo: "sugarrushbakes/cover.jpg", name: "Sugar Rush Bakes", type: "Cakes" },
  { photo: "glosstheory/cover.jpg", name: "Gloss Theory", type: "Nails" },
  { photo: "topmarkstutoring/cover.jpg", name: "Top Marks", type: "Tutoring" },
  { photo: "spiceroute/cover.jpg", name: "Spice Route", type: "Home cooking" },
  { photo: "northstitch/cover.jpg", name: "Northstitch", type: "Clothing" },
  { photo: "framebytobi/1.jpg", name: "Frame by Tobi", type: "Photography" },
  { photo: "curlhouse/cover.jpg", name: "Curl House", type: "Hair" },
  { photo: "fixitcampus/cover.jpg", name: "FixIt Campus", type: "Phone repair" },
  { photo: "liftlab/cover.jpg", name: "Lift Lab", type: "Personal training" },
  { photo: "kikigems/cover.jpg", name: "Kiki Gems", type: "Jewellery" },
  { photo: "lashedbyzara/cover.jpg", name: "Lashed by Zara", type: "Lashes" },
  { photo: "wickandwhim/cover.jpg", name: "Wick & Whim", type: "Candles" },
];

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
