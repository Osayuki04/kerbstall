import Link from "next/link";
import { demoPhoto } from "@/lib/photos";

/** Two ways in, shown on the home page and the business page: sign up to book, or list a business. */
export function GetStarted() {
  return (
    <section className="wide hx-block" aria-labelledby="join">
      <div className="hx-head">
        <div className="stack gap-12">
          <h2 id="join" className="hx-h2">Get started</h2>
          <p className="hx-sub">Free to join. Pick how you want to use Kerbstall.</p>
        </div>
      </div>
      <div className="hx-join">
        <Link href="/sign-in?role=customer&mode=sign-up" className="hx-join-card">
          <div className="hx-join-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demoPhoto("prepbydami/cover.jpg")} alt="A meal prep bowl" loading="lazy" />
          </div>
          <div className="hx-join-copy">
            <h3>Sign up as a customer</h3>
            <p>Book haircuts, nails and tutoring, and order food and products from student businesses near you.</p>
            <span className="btn btn-secondary">Create an account</span>
          </div>
        </Link>
        <Link href="/start/setup" className="hx-join-card dark">
          <div className="hx-join-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demoPhoto("fadefactory/1.jpg")} alt="A barber at work" loading="lazy" />
          </div>
          <div className="hx-join-copy">
            <h3>List your business</h3>
            <p>Take bookings and orders, get your own website and get paid to your bank. Set up in about five minutes.</p>
            <span className="btn btn-inverse">List your business free</span>
          </div>
        </Link>
      </div>
    </section>
  );
}
