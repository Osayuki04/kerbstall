export const metadata = { title: "Domain not connected", robots: { index: false } };

export default function DomainNotFound() {
  return (
    <main className="page on-bg">
      <div className="state" style={{ marginTop: 80 }}>
        <p className="title" style={{ color: "var(--ink)" }}>This domain is not connected yet</p>
        <p className="body">If this is your domain, finish connecting it in Kerbstall under Site, then Domain.</p>
      </div>
    </main>
  );
}
