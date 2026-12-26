import Link from "next/link";
import { ParticleWordmark } from "./ParticleWordmark";

const COLUMNS: { title: string; links: [string, string][] }[] = [
  { title: "Customers", links: [["/explore", "Find a business"], ["/explore?category=braids", "Hair and braids"], ["/explore?category=home_cooking", "Food near you"], ["/sign-in", "Sign in"]] },
  { title: "Businesses", links: [["/start", "Sell on Kerbstall"], ["/start/setup", "Set up your business"], ["/pricing", "Pricing"], ["/dashboard", "Dashboard"]] },
  { title: "Kerbstall", links: [["/about", "About us"], ["mailto:admin@kerbstall.com", "Contact"], ["/terms", "Terms"], ["/privacy", "Privacy"]] },
];

export function MarketingFooter() {
  return (
    <footer className="mk-footer">
      <div className="wide mk-footer-grid">
        <div className="stack gap-12">
          <span className="logo">kerbstall</span>
          <p className="small muted" style={{ maxWidth: 280 }}>
            Book and buy from student businesses near you, or run your own on Kerbstall.
          </p>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} className="stack gap-8" aria-label={c.title}>
            <p className="label-like">{c.title}</p>
            {c.links.map(([href, label]) => (
              <Link key={href} href={href} className="small muted mk-footer-link">
                {label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="wide mk-footer-base">
        <p className="caption faint">© {new Date().getFullYear()} Kerbstall. Made in the UK.</p>
        <a className="caption faint" href="mailto:admin@kerbstall.com">admin@kerbstall.com</a>
      </div>
      <div className="wide pw-wrap" aria-hidden="true">
        <ParticleWordmark text="kerbstall" />
      </div>
    </footer>
  );
}
