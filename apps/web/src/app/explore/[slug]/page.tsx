import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, BadgeCheck, Star } from "lucide-react";
import type { Schemas } from "@plug/api-client";
import { SiteHeader } from "@/components/SiteHeader";
import { ProfileActions } from "@/components/business/ProfileActions";
import { ProfileTabs } from "@/components/business/ProfileTabs";
import { SitePreview } from "@/components/business/SitePreview";
import { duration, money, when, initials } from "@/lib/format";
import { orNull, publicApi } from "@/lib/server-api";
import { checkedLine, checks, isLookTrade, trackRecord } from "@/lib/trust";
import "../../explore.css";

type Params = { slug: string };
type Profile = Schemas["ProfileServiceProfile"];

const load = async (slug: string) => {
  const api = publicApi(30);
  const [profile, site, trust] = await Promise.all([
    orNull(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } })),
    orNull(api.GET("/v1/sites/{slug}", { params: { path: { slug } } })).catch(() => null),
    orNull(api.GET("/v1/businesses/{idOrSlug}/trust", { params: { path: { idOrSlug: slug } } })).catch(() => null),
  ]);
  return profile ? { profile, site, trust } : null;
};

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) return { title: "Not found" };
  const p = data.profile;
  const description = [p.tagline, p.place?.area, p.place?.city].filter(Boolean).join(" · ");
  return { title: `${p.name} on Kerbstall`, description, openGraph: { title: p.name, description, images: p.coverUrl ? [p.coverUrl] : [] } };
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Every photo the business has, cover first, without repeats. */
function gallery(p: Profile): string[] {
  const all = [
    p.coverUrl,
    ...(p.photos ?? []),
    ...(p.services ?? []).flatMap((g) => (g.services ?? []).map((s) => s.photo)),
    ...(p.products ?? []).map((x) => x.photo),
    ...(p.drops ?? []).map((d) => d.coverUrl),
  ].filter((x): x is string => !!x);
  return [...new Set(all)];
}

function fromPrice(p: Profile): number | undefined {
  const prices = [
    ...(p.services ?? []).flatMap((g) => (g.services ?? []).map((s) => s.price)),
    ...(p.products ?? []).filter((x) => !x.soldOut).map((x) => x.price),
    ...(p.drops ?? []).flatMap((d) => (d.items ?? []).filter((x) => !x.soldOut).map((x) => x.price)),
  ].filter((x): x is number => typeof x === "number" && x > 0);
  return prices.length ? Math.min(...prices) : undefined;
}

function replyLabel(min?: number) {
  if (!min) return null;
  if (min < 60) return `Replies in about ${Math.max(5, Math.round(min / 5) * 5)} mins`;
  const h = Math.round(min / 60);
  return `Replies in about ${h} ${h === 1 ? "hour" : "hours"}`;
}

function policyLines(p: Profile): string[] {
  const out: string[] = [];
  const pol = p.policies;
  if (pol?.freeCancelHours) out.push(`Free to cancel up to ${pol.freeCancelHours} hours before.`);
  if (pol?.keepDepositInside) out.push("Cancel later than that and the deposit is kept.");
  if (pol?.noShowKeepsDeposit) out.push("If you don’t turn up, the deposit is kept.");
  out.push(pol?.cashAccepted ? "Pay the rest by card or cash on the day." : "Pay the rest by card on the day.");
  return out;
}

export default async function BusinessPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { profile: p, site, trust } = data;

  const photos = gallery(p);
  const facts = trackRecord(p, trust);
  const checked = checks(p, trust);
  const look = isLookTrade(p) && photos.length >= 3;
  // Photos of past work, named after the service they show when we know it.
  const serviceOf = new Map<string, string>();
  for (const g of p.services ?? []) for (const sv of g.services ?? []) if (sv.photo) serviceOf.set(sv.photo, sv.name!);
  const services = (p.services ?? []).filter((g) => g.services?.length);
  const products = p.products ?? [];
  const drops = (p.drops ?? []).filter((d) => d.takingOrders || d.status === "live" || d.status === "published");
  const packages = (p.packages ?? []).filter((x) => x.active !== false);
  const memberships = (p.memberships ?? []).filter((x) => x.active !== false);
  const reviews = p.reviews?.reviews ?? [];
  const summary = p.reviews?.summary;
  const from = fromPrice(p);
  const books = services.length > 0;
  const where = [p.place?.area, p.place?.city].filter(Boolean).join(", ");
  const today = DAYS[new Date().getDay()];
  const hoursToday = p.hours?.find((h) => h.day === today);
  const reply = replyLabel(p.replyMinutes);

  const tabs = [
    look && { id: "work", label: "Their work" },
    books && { id: "book", label: "Book" },
    (products.length > 0 || drops.length > 0) && { id: "shop", label: p.type === "food" ? "Menu" : "Shop" },
    (packages.length > 0 || memberships.length > 0) && { id: "packages", label: "Packages" },
    checked.length > 0 && { id: "checks", label: "Checks" },
    { id: "reviews", label: "Reviews" },
    site && { id: "website", label: "Website" },
    { id: "about", label: "About" },
  ].filter(Boolean) as { id: string; label: string }[];

  const primary = books
    ? { label: "Book a time", href: "#book" }
    : drops[0]
      ? { label: "Order now", href: `/${slug}/drops/${drops[0].id}` }
      : { label: "Shop now", href: "#shop" };

  return (
    <>
      <SiteHeader />
      <main className="bp">
        <div className="wide">
          <Link href="/explore" className="bp-back"><ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" /> Explore</Link>

          {photos.length > 0 && (
            <div className={`bp-gallery n${Math.min(photos.length, 5)}`}>
              {photos.slice(0, 5).map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt={i === 0 ? `${p.name}` : ""} loading={i === 0 ? undefined : "lazy"} />
              ))}
            </div>
          )}

          <header className="bp-head">
            <div className="bp-id">
              {p.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="bp-logo" src={p.logoUrl} alt="" />
              )}
              <div>
                <h1>
                  {p.name}
                  {p.verified && <BadgeCheck size={24} strokeWidth={2} aria-label="Verified" className="bp-tick" />}
                </h1>
                <p className="bp-tag">{[p.tagline, where].filter(Boolean).join(" · ")}</p>
                <p className="bp-meta">
                  {p.ratingCount ? (
                    <a href="#reviews" className="bp-rate">
                      <Star size={14} strokeWidth={0} fill="currentColor" aria-hidden="true" />
                      <strong className="num">{(summary?.average ?? p.rating ?? 0).toFixed(1)}</strong>
                      <span>{p.ratingCount} {p.ratingCount === 1 ? "review" : "reviews"}</span>
                    </a>
                  ) : facts.length === 0 ? (
                    <span>New on Kerbstall</span>
                  ) : null}
                  {p.place?.mobile && <span>Comes to you</span>}
                  {reply && <span>{reply}</span>}
                  {!!p.followers && <span>{p.followers} followers</span>}
                </p>
              </div>
            </div>
            <ProfileActions businessId={p.id!} name={p.name!} following={!!p.following} saved={!!p.favourite} />
          </header>
          {facts.length > 0 && (
            <dl className="bp-record" style={{ gridTemplateColumns: `repeat(${facts.length}, minmax(0, 1fr))` }}>
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd className="num">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <ProfileTabs tabs={tabs} />

        <div className="wide bp-body">
          <div className="bp-main">
            {look && (
              <section id="work" className="bp-section">
                <h2>Their work</h2>
                <p className="bp-lede">Photos of {p.team?.[0]?.split(" ")[0] ?? p.name}’s work.</p>
                <div className="bp-work">
                  {photos.map((src) => (
                    <figure key={src}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={serviceOf.get(src) ?? ""} loading="lazy" />
                      {serviceOf.get(src) && <figcaption>{serviceOf.get(src)}</figcaption>}
                    </figure>
                  ))}
                </div>
              </section>
            )}

            {books && (
              <section id="book" className="bp-section">
                <h2>Book</h2>
                {services.map((g) => (
                  <div key={g.name} className="bp-group">
                    {services.length > 1 && <h3>{g.name}</h3>}
                    {g.services!.map((sv) => (
                      <Link key={sv.id} href={`/${slug}/book/${sv.id}`} className="bp-svc">
                        {sv.photo && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={sv.photo} alt="" loading="lazy" />
                        )}
                        <div className="bp-svc-copy">
                          <p className="bp-svc-name">{sv.name}</p>
                          {sv.description && <p className="bp-svc-desc">{sv.description}</p>}
                          <p className="bp-svc-meta">
                            {[duration(sv.durationMin), sv.deposit ? `${money(sv.deposit, sv.currency)} deposit` : null].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <div className="bp-svc-end">
                          <p className="num">{sv.priceFrom ? "From " : ""}{money(sv.price, sv.currency)}</p>
                          <span className="bp-btn">Book</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ))}
              </section>
            )}

            {(products.length > 0 || drops.length > 0) && (
              <section id="shop" className="bp-section">
                <h2>{p.type === "food" ? "Menu" : "Shop"}</h2>
                {drops.map((d) => (
                  <Link key={d.id} href={`/${slug}/drops/${d.id}`} className="bp-drop">
                    {d.coverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.coverUrl} alt="" loading="lazy" />
                    )}
                    <div>
                      <p className="bp-svc-name">{d.title}</p>
                      <p className="bp-svc-desc">
                        {[d.dropDate && `Collect ${when(d.collectionStart ?? d.dropDate)}`, d.orderCutoff && `Order by ${when(d.orderCutoff)}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className="bp-btn">Order</span>
                  </Link>
                ))}
                {drops.flatMap((d) => (d.items ?? []).map((it) => ({ d, it }))).length > 0 && (
                  <div className="bp-products">
                    {drops.flatMap((d) => (d.items ?? []).map((it) => (
                      <Link key={`${d.id}-${it.id}`} href={`/${slug}/drops/${d.id}`} className={`bp-product${it.soldOut ? " sold" : ""}`}>
                        <div className="bp-product-photo">
                          {it.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={it.photo} alt="" loading="lazy" />
                          ) : (
                            <span className="bp-product-name">{it.name}</span>
                          )}
                          {it.soldOut ? <span className="bp-flag">Sold out</span> : it.qtyLeft !== undefined && it.qtyLeft <= 5 ? <span className="bp-flag">{it.qtyLeft} left</span> : null}
                        </div>
                        <p className="bp-svc-name">{it.name}</p>
                        <p className="num">{money(it.price, d.currency)}</p>
                        <p className="bp-allergens">
                          {it.allergens?.length ? `Contains ${it.allergens.join(", ")}` : "No listed allergens"}
                          {it.dietary?.length ? ` · ${it.dietary.join(", ")}` : ""}
                        </p>
                      </Link>
                    )))}
                  </div>
                )}
                {products.length > 0 && (
                  <div className="bp-products">
                    {products.map((x) => (
                      <Link key={x.id} href={`/${slug}/shop/${x.id}`} className={`bp-product${x.soldOut ? " sold" : ""}`}>
                        <div className="bp-product-photo">
                          {x.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={x.photo} alt="" loading="lazy" />
                          ) : (
                            <span className="bp-product-name">{x.name}</span>
                          )}
                          {x.soldOut ? <span className="bp-flag">Sold out</span> : x.left !== undefined && x.left <= 5 ? <span className="bp-flag">{x.left} left</span> : null}
                        </div>
                        <p className="bp-svc-name">{x.name}</p>
                        <p className="num">{money(x.price, x.currency)}</p>
                        {(x.kind === "food" || p.type === "food" || p.foodRegistered || !!x.allergens?.length) && (
                          <p className="bp-allergens">
                            {x.allergens?.length ? `Contains ${x.allergens.join(", ")}` : "No listed allergens"}
                            {x.dietary?.length ? ` · ${x.dietary.join(", ")}` : ""}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )}

            {(packages.length > 0 || memberships.length > 0) && (
              <section id="packages" className="bp-section">
                <h2>Packages</h2>
                <div className="bp-packs">
                  {packages.map((x) => (
                    <Link key={x.id} href={x.serviceId ? `/${slug}/book/${x.serviceId}` : "#book"} className="bp-pack">
                      <p className="bp-svc-name">{x.name}</p>
                      <p className="bp-pack-price num">{money(x.price, x.currency)}</p>
                      <p className="bp-svc-desc">
                        {[x.sessions && `${x.sessions} sessions`, x.perSession && `${money(x.perSession, x.currency)} each`, x.saving && `save ${money(x.saving, x.currency)}`].filter(Boolean).join(" · ")}
                      </p>
                      {x.description && <p className="bp-svc-desc">{x.description}</p>}
                    </Link>
                  ))}
                  {memberships.map((x) => (
                    <div key={x.id} className="bp-pack">
                      <p className="bp-svc-name">{x.name}</p>
                      <p className="bp-pack-price num">{money(x.price, x.currency)}<span> a {x.interval === "year" ? "year" : "month"}</span></p>
                      {x.description && <p className="bp-svc-desc">{x.description}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}


            {checked.length > 0 && (
              <section id="checks" className="bp-section">
                <h2>Checked by Kerbstall</h2>
                <p className="bp-lede">What we checked before {p.name} could take bookings and payments here.</p>
                <div className="bp-checks">
                  {checked.map((c) => (
                    <div key={c.title}>
                      <p className="bp-svc-name">{c.title}</p>
                      <p>{c.body}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section id="reviews" className="bp-section">
              <h2>Reviews</h2>
              <p className="bp-lede">Only people who {books ? "booked" : "ordered"} through Kerbstall can leave a review, so every one is from a real customer.</p>
              {summary?.count ? (
                <div className="bp-reviews">
                  <div className="bp-score">
                    <p className="num">{summary.average?.toFixed(1)}</p>
                    <p className="bp-stars" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={16} strokeWidth={0} fill={n <= Math.round(summary.average ?? 0) ? "currentColor" : "var(--line)"} />
                      ))}
                    </p>
                    <p className="bp-svc-desc">{summary.count} {summary.count === 1 ? "review" : "reviews"}</p>
                    <div className="bp-bars">
                      {[5, 4, 3, 2, 1].map((n) => {
                        const c = (summary as { stars?: Record<string, number> }).stars?.[n] ?? 0;
                        return (
                          <div key={n} className="bp-bar">
                            <span className="num">{n}</span>
                            <i><b style={{ width: `${(c / summary.count!) * 100}%` }} /></i>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <ul className="bp-review-list">
                    {reviews.map((r) => (
                      <li key={r.id}>
                        <div className="bp-review-who">
                          <span className="bp-initials">{r.initials ?? initials(r.author)}</span>
                          <div>
                            <p className="bp-svc-name">{r.author}</p>
                            <p className="bp-svc-desc">
                              {"★".repeat(r.rating ?? 0)}
                              {r.about ? ` · ${r.about}` : ""}
                              {r.createdAt ? ` · ${new Date(r.createdAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}` : ""}
                            </p>
                          </div>
                        </div>
                        {r.body && <p className="bp-review-body">{r.body}</p>}
                        {!!r.photos?.length && (
                          <div className="bp-review-photos">
                            {r.photos.map((ph) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img key={ph} src={ph} alt="" loading="lazy" />
                            ))}
                          </div>
                        )}
                        {r.reply && (
                          <div className="bp-reply">
                            <p className="bp-svc-name">Reply from {p.name}</p>
                            <p>{r.reply}</p>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="bp-lede">No reviews yet. {books ? "Book" : "Order"} with {p.name} and be the first.</p>
              )}
            </section>

            {site && (
              <section id="website" className="bp-section">
                <h2>Website</h2>
                <p className="bp-lede">{p.name}’s own website, right here. Scroll it, tap around, {books ? "book" : "order"} from it.</p>
                <SitePreview slug={slug} name={p.name!} />
              </section>
            )}

            <section id="about" className="bp-section">
              <h2>About</h2>
              {p.bio && <p className="bp-bio">{p.bio}</p>}
              <div className="bp-facts">
                {!!p.hours?.length && (
                  <div>
                    <h3>Hours</h3>
                    <dl className="bp-hours">
                      {p.hours.map((h) => (
                        <div key={h.day} className={h.day === today ? "today" : undefined}>
                          <dt>{h.day}</dt>
                          <dd>{h.periods?.length ? h.periods.join(", ") : "Closed"}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                <div>
                  <h3>Where</h3>
                  <p>{p.place?.mobile ? `Comes to you${p.place.travelRadiusKm ? ` within ${p.place.travelRadiusKm} km` : ""} around ${where}.` : `${where}${p.place?.postcode ? `, ${p.place.postcode}` : ""}. The exact address is in your booking.`}</p>
                  {books && (
                    <>
                      <h3>Good to know</h3>
                      {policyLines(p).map((l) => <p key={l}>{l}</p>)}
                    </>
                  )}
                  {p.foodRegistered && <p>Registered with the council as a food business{p.hygieneRating ? `, hygiene rating ${p.hygieneRating}` : ""}.</p>}
                  {!!p.team?.length && (
                    <>
                      <h3>Run by</h3>
                      <p>{p.team.join(", ")}</p>
                    </>
                  )}
                  {p.instagram && (
                    <>
                      <h3>Instagram</h3>
                      <p><a href={`https://instagram.com/${p.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer">@{p.instagram.replace(/^@/, "")}</a></p>
                    </>
                  )}
                </div>
              </div>
            </section>
          </div>

          <aside className="bp-aside">
            <div className="bp-card">
              {from !== undefined && (
                <p className="bp-from">From <strong className="num">{money(from, p.currency)}</strong></p>
              )}
              {p.nextAvailable && books && <p className="bp-next">Next free {when(p.nextAvailable)}</p>}
              <a href={primary.href} className="btn btn-primary bp-cta">{primary.label}</a>
              {checkedLine(p, trust) && <a href="#checks" className="bp-checked">{checkedLine(p, trust)}</a>}
              <dl className="bp-card-facts">
                {hoursToday && (
                  <div><dt>Today</dt><dd>{hoursToday.periods?.length ? hoursToday.periods.join(", ") : "Closed"}</dd></div>
                )}
                {where && <div><dt>Where</dt><dd>{p.place?.mobile ? `Comes to you, ${p.place?.city}` : where}</dd></div>}
                {books && p.policies?.freeCancelHours ? <div><dt>Cancel</dt><dd>Free up to {p.policies.freeCancelHours} hrs before</dd></div> : null}
              </dl>
            </div>
          </aside>
        </div>

        <div className="bp-bar-mobile">
          {from !== undefined && <p>From <strong className="num">{money(from, p.currency)}</strong></p>}
          <a href={primary.href} className="btn btn-primary">{primary.label}</a>
        </div>
      </main>
    </>
  );
}
