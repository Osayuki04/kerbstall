import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page on-bg">
      <div className="state" style={{ marginTop: 80 }}>
        <p className="title" style={{ color: "var(--ink)" }}>We could not find that page</p>
        <p className="body">The link may be old, or the business may have moved.</p>
        <Link className="btn btn-primary" href="/explore" style={{ marginTop: 16 }}>
          Find local businesses
        </Link>
      </div>
    </main>
  );
}
