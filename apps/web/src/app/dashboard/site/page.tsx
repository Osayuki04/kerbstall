"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, QrCode } from "lucide-react";
import { ApiError, unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { when } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Builder } from "@/components/site/Builder";
import { SiteMessages, useSiteMessages } from "@/components/site/SiteMessages";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

type Site = Schemas["SiteServiceSiteView"];
type Tab = "design" | "messages" | "settings" | "share";

export default function SitePage() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const [tab, setTab] = useState<Tab>("design");
  const inbox = useSiteMessages();
  const q = useQuery({ queryKey: ["site", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site", { params: { path: { businessId: business.id! } } })) });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError || !q.data) return <ErrorState retry={() => q.refetch()} />;
  const s = q.data;
  return (
    <>
      <PageTitle
        title="Your site"
        action={
          <div className="segmented" role="tablist" aria-label="Site">
            {(["design", "messages", "settings", "share"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
                {t === "design" ? "Design" : t === "messages" ? "Messages" : t === "settings" ? "Settings" : "Share"}
                {t === "messages" && !!inbox.data?.unread && <span className="tab-count" aria-label={`${inbox.data.unread} unread`}>{inbox.data.unread}</span>}
              </button>
            ))}
          </div>
        }
      />
      {tab === "design" && <Builder key={s.businessId} site={s} />}
      {tab === "messages" && <div style={{ maxWidth: 860 }}><SiteMessages /></div>}
      {tab === "settings" && (
        <div className="stack gap-32" style={{ maxWidth: 760 }}>
          <Settings site={s} />
          <Domain site={s} />
        </div>
      )}
      {tab === "share" && <div style={{ maxWidth: 960 }}><Links /></div>}
    </>
  );
}

function Settings({ site }: { site: Site }) {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (body: Schemas["SiteServiceSiteUpdate"]) => unwrap(api.PATCH("/v1/business/{businessId}/site", { params: { path: { businessId: business.id! } }, body })),
    onSuccess: (data) => { setError(null); qc.setQueryData(["site", business.id], data); },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Not saved"),
  });
  return (
    <section className="stack gap-12" aria-labelledby="settings">
      <h2 id="settings" className="title">Settings</h2>
      <label className="row gap-8 body">
        <input type="checkbox" checked={!!site.published} onChange={(e) => save.mutate({ published: e.target.checked })} />
        Site is live at {site.shortUrl}
      </label>
      <label className="row gap-8 body">
        <input type="checkbox" checked={!!site.showPoweredBy} disabled={!site.pro} onChange={(e) => save.mutate({ showPoweredBy: e.target.checked })} />
        Show &quot;Powered by Kerbstall&quot; {site.pro ? "" : "(Pro can hide it)"}
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
    </section>
  );
}

function Domain({ site }: { site: Site }) {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const [domain, setDomain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const params = { path: { businessId: business.id! } };
  const done = (data: Site) => { setError(null); qc.setQueryData(["site", business.id], data); };
  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : "That did not work");
  const connect = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/site/domain", { params, body: { domain: domain.trim().toLowerCase() } })), onSuccess: done, onError: fail });
  const check = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/site/domain/check", { params })), onSuccess: done, onError: fail });
  const remove = useMutation({ mutationFn: () => unwrap(api.DELETE("/v1/business/{businessId}/site/domain", { params })), onSuccess: done, onError: fail });
  const d = site.domain;
  return (
    <section className="stack gap-12" aria-labelledby="domain">
      <h2 id="domain" className="title">Your own domain</h2>
      {!site.pro && <p className="note">Custom domains come with Pro. Upgrade in the Kerbstall app under Money.</p>}
      {d?.domain ? (
        <>
          <div className="row between">
            <strong className="heading">{d.domain}</strong>
            <span className={d.status === "active" ? "badge" : d.status === "failed" ? "badge danger" : "badge warn"}>{d.status === "active" ? "Connected" : d.status === "failed" ? "Problem" : "Waiting for DNS"}</span>
          </div>
          {d.status !== "active" && (
            <>
              <p className="body muted">Add these records where you bought the domain. It usually connects within an hour; we keep checking.</p>
              <table className="table">
                <thead><tr><th>Type</th><th>Name</th><th>Value</th></tr></thead>
                <tbody>{d.records?.map((r) => <tr key={`${r.type}${r.name}`}><td>{r.type}</td><td style={{ wordBreak: "break-all" }}>{r.name}</td><td style={{ wordBreak: "break-all" }}><code>{r.value}</code></td></tr>)}</tbody>
              </table>
            </>
          )}
          {d.error && <p className="field-error">{d.error}</p>}
          {d.checkedAt && <p className="caption faint">Last checked {when(d.checkedAt)}</p>}
          <div className="row gap-8">
            {d.status !== "active" && <button className="btn btn-secondary btn-small" onClick={() => check.mutate()} disabled={check.isPending}>Check now</button>}
            <button className="btn btn-danger btn-small" onClick={() => window.confirm(`Disconnect ${d.domain}?`) && remove.mutate()} disabled={remove.isPending}>Disconnect</button>
          </div>
        </>
      ) : (
        <form className="row gap-8" onSubmit={(e) => { e.preventDefault(); connect.mutate(); }}>
          <label htmlFor="domain-input" className="sr-only">Domain</label>
          <input id="domain-input" className="input" placeholder="yourname.co.uk" value={domain} onChange={(e) => setDomain(e.target.value)} disabled={!site.pro} />
          <button className="btn btn-primary" disabled={!site.pro || !domain || connect.isPending}>Connect</button>
        </form>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
    </section>
  );
}

function Links() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const params = { path: { businessId: business.id! } };
  const links = useQuery({ queryKey: ["links", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/story-links", { params })) });
  const qr = useQuery({ queryKey: ["qr", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/qr", { params })) });
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string) => { await navigator.clipboard.writeText(text); setCopied(text); setTimeout(() => setCopied(null), 1500); };
  return (
    <section className="stack gap-12" aria-labelledby="links">
      <h2 id="links" className="title">Share links</h2>
      <p className="body muted">Each link counts clicks and the sales it brings in. Make story links from the Kerbstall app.</p>
      {qr.data && (
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          <QrCode size={18} strokeWidth={1.75} aria-hidden="true" />
          <span className="small">QR poster:</span>
          {Object.entries((qr.data.posterUrls ?? {}) as Record<string, string>).map(([f, url]) => (
            <a key={f} className="chip" href={url} target="_blank" rel="noreferrer">{f === "a4" ? "A4" : f === "a5" ? "A5" : "Sticker"}</a>
          ))}
        </div>
      )}
      {links.isLoading && <ListSkeleton rows={2} />}
      {links.isError && <ErrorState retry={() => links.refetch()} />}
      {links.data?.length === 0 && <Empty title="No links yet" />}
      {links.data && links.data.length > 0 && (
        <table className="table">
          <thead><tr><th>Link</th><th>Where</th><th>Clicks</th><th>Sales</th><th>Made</th><th><span className="sr-only">Copy</span></th></tr></thead>
          <tbody>
            {links.data.map((l) => (
              <tr key={l.id}>
                <td><code>{l.shortUrl}</code><br /><span className="caption faint">{l.target}{l.template && l.template !== "profile" ? ` · ${l.template.replace(/_/g, " ")}` : ""}</span></td>
                <td>{l.channel}</td>
                <td>{l.clicks}</td>
                <td>{(l.orders ?? 0) + (l.bookings ?? 0)}{l.revenue ? <span className="faint"> · {l.revenueLabel}</span> : null}</td>
                <td className="small muted">{when(l.createdAt)}</td>
                <td><button className="icon-btn" aria-label={`Copy ${l.shortUrl}`} onClick={() => copy(l.url!)}><Copy size={16} strokeWidth={1.75} /></button>{copied === l.url && <span className="caption" role="status"> Copied</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
