"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, ExternalLink, Monitor, Plus, Smartphone, Trash2 } from "lucide-react";
import { ApiError, unwrap, type Schemas } from "@plug/api-client";
import { authSession, useAuth } from "@/lib/auth";
import { when } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { SiteRenderer, type Block, type Profile, type SiteDoc } from "./SiteRenderer";

type Site = Schemas["SiteServiceSiteView"];
type BlockType = Schemas["SiteDocumentBlockType"];
type Field = Schemas["SiteDocumentField"];

const SAVE_AFTER_MS = 700;
const DESKTOP_WIDTH = 1280;

/**
 * The site builder: templates, a colour, sections to add, reorder, hide and edit, and a live preview drawn by the
 * same renderer as the public site. Edits save to a draft as you type; Publish puts the draft live.
 */
export function Builder({ site }: { site: Site }) {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const params = { path: { businessId: business.id! } };
  const [doc, setDoc] = useState<SiteDoc>(() => site.draft as SiteDoc);
  const [open, setOpen] = useState<string | null>(null);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    // Whole pixels only, so a scrollbar appearing cannot start a resize loop.
    const ro = new ResizeObserver(([e]) => setFrameWidth((w) => (Math.abs(w - e.contentRect.width) < 2 ? w : Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pending = useRef<SiteDoc | null>(null);

  const profile = useQuery({
    queryKey: ["profile-preview", business.slug],
    queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: business.slug! } } })),
    retry: false,
  });
  const preview: Profile = profile.data ?? { name: business.name, slug: business.slug, type: business.type };

  const done = (data: Site) => {
    qc.setQueryData(["site", business.id], data);
    setError(null);
  };
  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : "That did not work. Try again.");

  const saveDraft = useMutation({
    mutationFn: (d: SiteDoc) => unwrap(api.PUT("/v1/business/{businessId}/site/draft", { params, body: d as Schemas["SiteDocumentDoc"] })),
    onMutate: () => setSaveState("saving"),
    onSuccess: (data) => { done(data); if (!pending.current) setSaveState("saved"); },
    onError: (e) => { setSaveState("error"); fail(e); },
  });

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const d = pending.current;
    pending.current = null;
    return d ? saveDraft.mutateAsync(d) : Promise.resolve(null);
  };

  // Save what is waiting before the page goes away.
  useEffect(() => () => { if (pending.current) void flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (next: SiteDoc) => {
    setDoc(next);
    pending.current = next;
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
  };

  const template = useMutation({
    mutationFn: async (body: { template: string; reset: boolean }) => {
      await flush();
      return unwrap(api.POST("/v1/business/{businessId}/site/template", { params, body }));
    },
    onSuccess: (data) => { done(data); setDoc(data.draft as SiteDoc); setSaveState("saved"); },
    onError: fail,
  });

  const publish = useMutation({
    mutationFn: async () => {
      await flush();
      return unwrap(api.POST("/v1/business/{businessId}/site/publish", { params }));
    },
    onSuccess: async (data) => {
      done(data);
      // Refresh the live site's cache so the new version shows at once.
      const token = await authSession().accessToken();
      await fetch("/api/site-published", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ businessId: business.id }),
      }).catch(() => undefined);
    },
    onError: fail,
  });

  const discard = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/site/discard", { params })),
    onSuccess: (data) => {
      if (timer.current) clearTimeout(timer.current);
      pending.current = null;
      done(data);
      setDoc(data.draft as SiteDoc);
      setSaveState("saved");
    },
    onError: fail,
  });

  const blocks = doc.blocks ?? [];
  const types = (site.blockTypes ?? []) as BlockType[];
  const typeOf = (t?: string) => types.find((x) => x.type === t);
  const setBlocks = (next: Block[]) => change({ ...doc, blocks: next });
  const setBlock = (i: number, b: Block) => setBlocks(blocks.map((x, j) => (j === i ? b : x)));
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 1 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    setBlocks(next);
  };
  const addable = types.filter((t) => t.type !== "hero" && (t.repeatable || !blocks.some((b) => b.type === t.type)));
  const add = (type: string) => {
    const id = blocks.some((b) => b.id === type) ? `${type}-${Math.random().toString(36).slice(2, 6)}` : type;
    setBlocks([...blocks, { id, type, enabled: true, props: {} }]);
    setOpen(id);
  };

  const changed = site.unpublishedChanges || saveState !== "saved";
  const palette = Object.entries((site.palette ?? {}) as Record<string, string>);
  const photos = useMemo(() => [preview.coverUrl, ...(preview.photos ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i), [preview.coverUrl, preview.photos]);

  return (
    <div className="builder">
      <div className="builder-bar">
        <div className="stack gap-2">
          <span className="small muted" role="status" aria-live="polite">
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved" : changed ? "Draft saved. Not live yet." : site.publishedAt ? `Live. Published ${when(site.publishedAt)}` : "Live"}
          </span>
          <a className="small row gap-4" href={site.url} target="_blank" rel="noreferrer">{site.shortUrl} <ExternalLink size={13} strokeWidth={1.6} aria-hidden="true" /></a>
        </div>
        <div className="row gap-8">
          {site.unpublishedChanges && (
            <button className="btn btn-ghost btn-small" onClick={() => window.confirm("Throw away the changes you have not published?") && discard.mutate()} disabled={discard.isPending}>
              Discard changes
            </button>
          )}
          <button className="btn btn-primary btn-small" data-testid="publish" onClick={() => publish.mutate()} disabled={publish.isPending || !changed}>
            {publish.isPending ? "Publishing…" : changed ? "Publish" : "Published"}
          </button>
        </div>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}

      <div className="builder-grid">
        <aside className="builder-side" aria-label="Edit your site">
          <section className="stack gap-12">
            <h2 className="label-strong">Template</h2>
            <div className="tpl-grid">
              {site.templates?.map((t) => (
                <button key={t.key} className="tpl" aria-pressed={doc.template === t.key} onClick={() => doc.template !== t.key && template.mutate({ template: t.key!, reset: false })} disabled={template.isPending}>
                  <span className={`tpl-swatch tpl-${t.key}`} aria-hidden="true"><span /></span>
                  <strong>{t.name}</strong>
                  <span className="caption muted">{t.description}</span>
                </button>
              ))}
            </div>
            <button className="link-btn small" onClick={() => window.confirm("Start again from this template? Your sections and their text are replaced.") && template.mutate({ template: doc.template ?? "studio", reset: true })}>
              Start again from this template
            </button>
          </section>

          <section className="stack gap-12">
            <h2 className="label-strong">Colour</h2>
            <div className="row gap-8" style={{ flexWrap: "wrap" }}>
              {palette.map(([name, hex]) => (
                <button key={name} className="swatch" style={{ background: hex }} aria-label={name} title={name} aria-pressed={doc.brandColour?.toUpperCase() === hex.toUpperCase()} onClick={() => change({ ...doc, brandColour: hex })} />
              ))}
              {site.pro ? (
                <label className="swatch swatch-custom" title="Any colour">
                  <span className="sr-only">Any colour</span>
                  <input type="color" value={doc.brandColour ?? "#0B0B0B"} onChange={(e) => change({ ...doc, brandColour: e.target.value.toUpperCase() })} />
                </label>
              ) : (
                <span className="caption muted">Any colour with Pro</span>
              )}
            </div>
          </section>

          <section className="stack gap-8">
            <h2 className="label-strong">Sections</h2>
            <ol className="blocks">
              {blocks.map((b, i) => {
                const t = typeOf(b.type);
                const isOpen = open === b.id;
                return (
                  <li key={b.id} className={`block ${b.enabled === false ? "off" : ""}`}>
                    <div className="block-head">
                      <button className="block-name" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.id!)}>
                        <ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" style={{ transform: isOpen ? "rotate(180deg)" : undefined }} />
                        <span>{(b.props?.title as string) || t?.name || b.type}</span>
                      </button>
                      {i > 0 && (
                        <div className="row gap-2">
                          <button className="icon-btn" aria-label={`Move ${t?.name} up`} onClick={() => move(i, -1)} disabled={i === 1}><ArrowUp size={15} strokeWidth={1.6} /></button>
                          <button className="icon-btn" aria-label={`Move ${t?.name} down`} onClick={() => move(i, 1)} disabled={i === blocks.length - 1}><ArrowDown size={15} strokeWidth={1.6} /></button>
                          <button className="icon-btn" aria-label={b.enabled === false ? `Show ${t?.name}` : `Hide ${t?.name}`} aria-pressed={b.enabled === false} onClick={() => setBlock(i, { ...b, enabled: b.enabled === false })}>
                            {b.enabled === false ? <EyeOff size={15} strokeWidth={1.6} /> : <Eye size={15} strokeWidth={1.6} />}
                          </button>
                          {t?.repeatable || !["services", "drops", "shop"].includes(b.type ?? "") ? (
                            <button className="icon-btn" aria-label={`Remove ${t?.name}`} onClick={() => setBlocks(blocks.filter((_, j) => j !== i))}><Trash2 size={15} strokeWidth={1.6} /></button>
                          ) : null}
                        </div>
                      )}
                    </div>
                    {isOpen && t && (
                      <div className="block-body">
                        {t.description && <p className="caption muted">{t.description}</p>}
                        {t.fields?.map((f) => (
                          <FieldEditor key={f.key} field={f} block={b} photos={photos} onChange={(props) => setBlock(i, { ...b, props })} />
                        ))}
                        {!t.fields?.length && <p className="small muted">Nothing to set. This section fills itself from your details.</p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            {addable.length > 0 && (
              <label className="add-block">
                <Plus size={16} strokeWidth={1.6} aria-hidden="true" />
                <select className="select" value="" onChange={(e) => e.target.value && add(e.target.value)} aria-label="Add a section">
                  <option value="">Add a section</option>
                  {addable.map((t) => <option key={t.type} value={t.type}>{t.name}</option>)}
                </select>
              </label>
            )}
          </section>
        </aside>

        <div className="builder-preview">
          <div className="preview-bar">
            <span className="caption muted">Preview</span>
            <div className="segmented" role="group" aria-label="Preview size">
              <button className={device === "desktop" ? "on" : ""} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}><Monitor size={15} strokeWidth={1.6} aria-hidden="true" /> Computer</button>
              <button className={device === "phone" ? "on" : ""} aria-pressed={device === "phone"} onClick={() => setDevice("phone")}><Smartphone size={15} strokeWidth={1.6} aria-hidden="true" /> Phone</button>
            </div>
          </div>
          <div ref={frame} className={`preview-frame ${device}`} onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}>
            {/* A computer preview is drawn at full desktop width and scaled to fit, so it looks as it will on a laptop. */}
            <div style={device === "desktop" && frameWidth ? { width: DESKTOP_WIDTH, zoom: frameWidth / DESKTOP_WIDTH } : undefined}>
              <SiteRenderer profile={preview} doc={doc} slug={business.slug!} preview showPoweredBy={site.showPoweredBy} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldEditor({ field: f, block, photos, onChange }: { field: Field; block: Block; photos: string[]; onChange: (props: Record<string, unknown>) => void }) {
  const props = block.props ?? {};
  const id = `${block.id}-${f.key}`;
  const set = (v: unknown) => {
    const next = { ...props };
    if (v === undefined || v === "") delete next[f.key!];
    else next[f.key!] = v;
    onChange(next);
  };
  const value = props[f.key!];
  switch (f.kind) {
    case "text":
      return (
        <div className="field">
          <label htmlFor={id}>{f.label}</label>
          <input id={id} className="input" maxLength={f.max} value={(value as string) ?? ""} placeholder="Uses your details" onChange={(e) => set(e.target.value)} />
        </div>
      );
    case "longtext":
      return (
        <div className="field">
          <label htmlFor={id}>{f.label}</label>
          <textarea id={id} className="input textarea" maxLength={f.max} rows={4} value={(value as string) ?? ""} placeholder="Uses your details" onChange={(e) => set(e.target.value)} />
        </div>
      );
    case "choice":
      return (
        <div className="field">
          <span className="label-like">{f.label}</span>
          <div className="segmented" role="group" aria-label={f.label}>
            {f.options?.map((o) => (
              <button key={o} className={(value ?? f.options?.[0]) === o ? "on" : ""} aria-pressed={(value ?? f.options?.[0]) === o} onClick={() => set(o)}>
                {o[0].toUpperCase() + o.slice(1)}
              </button>
            ))}
          </div>
        </div>
      );
    case "image":
      return (
        <div className="field">
          <span className="label-like">{f.label}</span>
          {photos.length ? (
            <div className="pick-photos">
              <button className={!value ? "on" : ""} aria-pressed={!value} onClick={() => set(undefined)}>Auto</button>
              {photos.slice(0, 11).map((src) => (
                <button key={src} className={value === src ? "on" : ""} aria-pressed={value === src} aria-label="Use this photo" onClick={() => set(src)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          ) : (
            <p className="caption muted">Add photos in the Kerbstall app under Details to choose one here.</p>
          )}
        </div>
      );
    case "faq": {
      const items = (Array.isArray(value) ? value : []) as { q?: string; a?: string }[];
      const put = (next: { q?: string; a?: string }[]) => set(next.length ? next : undefined);
      return (
        <div className="stack gap-12">
          {items.map((it, k) => (
            <div key={k} className="stack gap-6 faq-edit">
              <input className="input" aria-label={`Question ${k + 1}`} placeholder="Question" maxLength={160} value={it.q ?? ""} onChange={(e) => put(items.map((x, j) => (j === k ? { ...x, q: e.target.value } : x)))} />
              <textarea className="input textarea" aria-label={`Answer ${k + 1}`} placeholder="Answer" maxLength={1000} rows={3} value={it.a ?? ""} onChange={(e) => put(items.map((x, j) => (j === k ? { ...x, a: e.target.value } : x)))} />
              <button className="link-btn small" onClick={() => put(items.filter((_, j) => j !== k))}>Remove question</button>
            </div>
          ))}
          {items.length < (f.max ?? 12) && (
            <button className="btn btn-secondary btn-small" onClick={() => put([...items, { q: "", a: "" }])}><Plus size={15} strokeWidth={1.6} aria-hidden="true" /> Add a question</button>
          )}
        </div>
      );
    }
    default:
      return null;
  }
}
