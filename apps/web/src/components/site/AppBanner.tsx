export function AppBanner() {
  return (
    <aside className="row gap-12" style={{ padding: "12px 20px", borderTop: "1px solid var(--line)", background: "var(--white)" }} aria-label="Get the Plug app">
      <span className="avatar" style={{ width: 36, height: 36, borderRadius: 8, background: "var(--accent)", color: "var(--white)", fontSize: 18 }} aria-hidden="true">
        p
      </span>
      <div className="grow stack">
        <span className="small" style={{ fontWeight: 600, color: "var(--ink)" }}>Get the Plug app</span>
        <span className="caption faint">Track orders and find more local food</span>
      </div>
      <a className="btn btn-quiet btn-small" href="https://plug.to/app">
        Open
      </a>
    </aside>
  );
}
