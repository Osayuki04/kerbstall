"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, ExternalLink, Eye, EyeOff, Monitor, Plus, Redo2, Smartphone, Trash2, Undo2 } from "lucide-react";
import { ApiError, unwrap, type Schemas } from "@plug/api-client";
import { authSession, useAuth } from "@/lib/auth";
import { when } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { SiteRenderer, hasContent, type Block, type EditApi, type Profile, type SiteDoc } from "./SiteRenderer";
import {
  History, addBlock, addMedia, blocksOf, duplicateBlock, findBlock, moveBlock, removeBlock, setProp, updateBlock, type PageRef,
} from "@plug/api-client";
import { DesignPanel, Inspector, PagesPanel, PhotosPanel, SectionsPanel, type Change } from "./builder/Panels";
import { uploadSitePhoto } from "./builder/upload";
import { TemplateGallery, TemplatesPanel, type TemplatePreview } from "./builder/Templates";
import { Checklist, type Step } from "./builder/Checklist";

type Site = Schemas["SiteServiceSiteView"] & {
  styleOptions?: Record<string, string[]>;
  blockStyleOptions?: Record<string, string[]>;
  pageLimit?: number;
  reservedSlugs?: string[];
};
type BlockType = Schemas["SiteDocumentBlockType"];
type Tab = "templates" | "sections" | "design" | "photos";

const SAVE_AFTER_MS = 700;
const DESKTOP_WIDTH = 1280;
const TABS: { key: Tab; label: string }[] = [
  { key: "templates", label: "Templates" },
  { key: "sections", label: "Edit" },
  { key: "design", label: "Style" },
  { key: "photos", label: "Photos" },
];
const FALLBACK_STYLE_OPTIONS = {
  font: ["clean", "editorial", "classic", "bold", "friendly", "modern"],
  palette: ["light", "cream", "stone", "dark", "night"],
  corners: ["square", "soft", "round"],
  buttons: ["solid", "outline", "soft", "pill", "underline"],
};
const FALLBACK_BLOCK_STYLE = { background: ["default", "muted", "brand", "dark", "image"], spacing: ["compact", "normal", "roomy"], align: ["left", "center"] };

/** Where an empty section's content comes from, so the owner knows how to fill it. */
const EMPTY_NOTES: Record<string, string> = {
  services: "Your services and prices show here. Add them under Services.",
  drops: "This week's menu shows here while a drop is taking orders.",
  shop: "Your products show here. Add them under Products.",
  gallery: "Your photos show here. Add photos to your business details.",
  reviews: "Reviews from your clients show here once you have some.",
  about: "Your story shows here. Click to write it, or add a bio to your business.",
  team: "The people who work with you show here. Add them under Team.",
  location: "Your area and opening hours show here.",
  faq: "Add questions and answers in the panel.",
  text: "Click to add a title and some text.",
  links: "Add your links in the panel: socials, playlists, anything.",
  pricing: "Add prices in the panel.",
  video: "Paste a YouTube, Vimeo or TikTok link in the panel.",
  beforeafter: "Choose a before photo and an after photo in the panel.",
  countdown: "Pick the date and time to count down to in the panel.",
};

/**
 * The site builder: pages with their own sections, a canvas you click to select a section and type over its text,
 * a design panel for the look of the whole site, and a photo library. Edits save to a draft as you go and can be
 * undone; Publish puts the draft live.
 */
export function Builder({ site }: { site: Site }) {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const params = { path: { businessId: business.id! } };
  const [doc, setDocState] = useState<SiteDoc>(() => site.draft as SiteDoc);
  const docRef = useRef(doc);
  const history = useRef(new History<SiteDoc>());
  const [, bump] = useState(0);
  const [page, setPage] = useState<PageRef>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // A site nobody has edited yet opens on its templates.
  const [tab, setTab] = useState<Tab>(site.draftSavedAt ? "sections" : "templates");
  const [focusedTemplate, setFocusedTemplate] = useState<string | null>(null);
  // Choosing a kind of section to add (after the selected one, or at the end), and managing pages, take over the Edit panel.
  const [adding, setAdding] = useState(false);
  const [managingPages, setManagingPages] = useState(false);
  const colourKey = `ks-colour-picked:${business.id}`;
  const hideKey = `ks-checklist-hidden:${business.id}`;
  const [colourPicked, setColourPicked] = useState(false);
  const [checklistHidden, setChecklistHidden] = useState(false);
  useEffect(() => {
    setColourPicked(localStorage.getItem(colourKey) === "1");
    setChecklistHidden(localStorage.getItem(hideKey) === "1");
  }, [colourKey, hideKey]);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<SiteDoc | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  const [frameWidth, setFrameWidth] = useState(0);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    // Whole pixels only, so a scrollbar appearing cannot start a resize loop.
    const ro = new ResizeObserver(([e]) => setFrameWidth((w) => (Math.abs(w - e!.contentRect.width) < 2 ? w : Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const profile = useQuery({
    queryKey: ["profile-preview", business.slug],
    queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: business.slug! } } })),
    retry: false,
  });
  const preview: Profile = profile.data ?? { name: business.name, slug: business.slug, type: business.type };

  const templatePreviews = useQuery({
    queryKey: ["site-templates", business.id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site/templates", { params })) as Promise<TemplatePreview[]>,
    enabled: tab === "templates",
    staleTime: 5 * 60_000,
  });

  const done = (data: Site) => {
    qc.setQueryData(["site", business.id], data);
    setError(null);
  };
  const fail = (e: unknown) => setError(e instanceof ApiError || e instanceof Error ? e.message : "That did not work. Try again.");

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

  const show = (next: SiteDoc) => {
    docRef.current = next;
    setDocState(next);
  };
  const queueSave = (next: SiteDoc) => {
    pending.current = next;
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
  };

  const change: Change = useCallback((next, key) => {
    if (next === docRef.current) return;
    if (next.brandColour !== docRef.current.brandColour) { localStorage.setItem(colourKey, "1"); setColourPicked(true); }
    history.current.record(docRef.current, key);
    show(next);
    queueSave(next);
    bump((n) => n + 1);
  }, [colourKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = useCallback((dir: "undo" | "redo") => {
    const h = history.current;
    const next = dir === "undo" ? h.undo(docRef.current) : h.redo(docRef.current);
    if (!next) return;
    show(next);
    queueSave(next);
    bump((n) => n + 1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Undo and redo from the keyboard, except while typing in a field, which has its own undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); step(e.shiftKey ? "redo" : "undo"); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); step("redo"); }
      else if (e.key === "Escape") { setAdding(false); setSelected(null); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  const replaceFromServer = (data: Site) => {
    done(data);
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    show(data.draft as SiteDoc);
    setSaveState("saved");
  };

  const template = useMutation({
    mutationFn: async (body: { template: string; reset: boolean }) => {
      await flush();
      return unwrap(api.POST("/v1/business/{businessId}/site/template", { params, body }));
    },
    onSuccess: (data, body) => {
      history.current.record(docRef.current);
      replaceFromServer(data);
      if (body.reset) { setTab("sections"); setFocusedTemplate(null); }
      if (page && !(data.draft as SiteDoc).pages?.some((p) => p.id === page)) setPage(null);
      setSelected(null);
      bump((n) => n + 1);
    },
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
      replaceFromServer(data);
      history.current.clear();
      setPage(null);
      setSelected(null);
      bump((n) => n + 1);
    },
    onError: fail,
  });

  const types = (site.blockTypes ?? []) as BlockType[];
  const typeOf = (t?: string) => types.find((x) => x.type === t);
  const styleOptions = site.styleOptions ?? FALLBACK_STYLE_OPTIONS;
  const blockStyleOptions = site.blockStyleOptions ?? FALLBACK_BLOCK_STYLE;
  const reserved = site.reservedSlugs ?? ["book", "drops", "shop"];
  const pageSlug = page === null ? null : doc.pages?.find((p) => p.id === page)?.slug ?? null;
  const pageTitle = page === null ? "Home" : doc.pages?.find((p) => p.id === page)?.title ?? "Page";
  const businessPhotos = useMemo(
    () => [preview.coverUrl, ...(preview.photos ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i),
    [preview.coverUrl, preview.photos],
  );
  const photos = useMemo(() => [...(doc.media ?? []), ...businessPhotos].filter((x, i, a) => a.indexOf(x) === i), [doc.media, businessPhotos]);

  // A selected section that is no longer on this page (after undo, or a page switch) is let go.
  const sel = selected ? findBlock(doc, selected) : null;
  useEffect(() => {
    if (selected && (!sel || sel.page !== page)) setSelected(null);
  }, [selected, sel, page]);

  const select = (id: string | null, scroll = false) => {
    setSelected(id);
    if (id) setTab("sections");
    if (id && scroll) requestAnimationFrame(() => {
      // Scroll the canvas only. scrollIntoView would also scroll the dashboard page, sliding the panel away.
      const f = frame.current;
      const el = f?.querySelector<HTMLElement>(`[data-block="${CSS.escape(id)}"]`);
      if (!f || !el) return;
      const box = el.getBoundingClientRect();
      const top = box.top - f.getBoundingClientRect().top + f.scrollTop - Math.max(0, (f.clientHeight - box.height) / 2);
      f.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    });
  };

  const openPage = (p: PageRef) => {
    setPage(p);
    setSelected(null);
    setAdding(false);
    frame.current?.scrollTo({ top: 0 });
  };

  const onUpload = async (files: File[]): Promise<string[]> => {
    const urls: string[] = [];
    for (const f of files.slice(0, 12)) {
      try {
        urls.push(await uploadSitePhoto(api, f));
      } catch (e) {
        fail(e);
      }
    }
    if (urls.length) change(addMedia(docRef.current, urls));
    return urls;
  };

  const blocks = blocksOf(doc, page);
  /** Opens the section picker; the new section goes after this one. */
  const addAfter = (id: string | null) => {
    setSelected(id);
    setTab("sections");
    setManagingPages(false);
    setAdding(true);
  };
  const removable = (b: Block) => !(page === null && b.type === "hero");

  const edit: EditApi = {
    selected,
    setText: (blockId, key, value) => {
      const at = findBlock(docRef.current, blockId);
      const max = typeOf(at?.block.type)?.fields?.find((f) => f.key === key)?.max;
      change(setProp(docRef.current, blockId, key, max ? value.slice(0, max) : value));
    },
    emptyNote: (b) => EMPTY_NOTES[b.type ?? ""] ?? "Nothing to show here yet.",
    toolbar: (b) => {
      const i = blocks.findIndex((x) => x.id === b.id);
      const first = page === null ? 1 : 0;
      const t = typeOf(b.type);
      return (
        <div className="canvas-tools" role="toolbar" aria-label={`${t?.name ?? "Section"} tools`}>
          <span className="canvas-tools-name">{t?.name ?? b.type}</span>
          <button className="canvas-tools-text" onClick={() => addAfter(b.id!)} data-testid="add-below"><Plus size={14} strokeWidth={2} aria-hidden="true" /> Add below</button>
          {removable(b) && (
            <>
              <button aria-label="Move up" title="Move up" disabled={i <= first} onClick={() => change(moveBlock(doc, page, i, i - 1))}><ArrowUp size={15} strokeWidth={1.8} /></button>
              <button aria-label="Move down" title="Move down" disabled={i >= blocks.length - 1} onClick={() => change(moveBlock(doc, page, i, i + 1))}><ArrowDown size={15} strokeWidth={1.8} /></button>
            </>
          )}
          {t?.repeatable && (
            <button aria-label="Duplicate" title="Duplicate" onClick={() => { const r = duplicateBlock(doc, b.id!); if (r) { change(r.doc); select(r.id, true); } }}><Copy size={15} strokeWidth={1.8} /></button>
          )}
          {b.type !== "hero" && (
            <button aria-label={b.enabled === false ? "Show" : "Hide"} title={b.enabled === false ? "Show on the site" : "Hide from the site"}
              onClick={() => change(updateBlock(doc, b.id!, (x) => ({ ...x, enabled: x.enabled === false })))}>
              {b.enabled === false ? <EyeOff size={15} strokeWidth={1.8} /> : <Eye size={15} strokeWidth={1.8} />}
            </button>
          )}
          {removable(b) && (
            <button aria-label="Delete" title="Delete" onClick={() => { change(removeBlock(doc, b.id!)); setSelected(null); }}><Trash2 size={15} strokeWidth={1.8} /></button>
          )}
        </div>
      );
    },
  };

  /** Clicks on the canvas select sections and switch pages; links and buttons on the site never navigate away. */
  const onCanvasClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest(".e-tools")) return;
    const link = target.closest("a");
    if (link) {
      e.preventDefault();
      const toPage = link.getAttribute("data-page");
      if (toPage !== null && !target.closest(".e-text")) {
        openPage(toPage === "" ? null : doc.pages?.find((p) => p.slug === toPage)?.id ?? null);
        return;
      }
    }
    const block = target.closest<HTMLElement>("[data-block]");
    if (block?.dataset.block) select(block.dataset.block);
  };

  const changed = site.unpublishedChanges || saveState !== "saved";
  const hero = doc.blocks?.[0];
  const steps: Step[] = [
    { key: "template", title: "Choose a template", hint: "A whole site made for your kind of business",
      done: !!site.publishedAt || !!site.templates?.some((t) => t.key === doc.template && t.group === "template"), go: () => setTab("templates") },
    { key: "colour", title: "Pick your brand colour", hint: "Used on buttons and highlights",
      done: colourPicked || (doc.brandColour ?? "#0B0B0B").toUpperCase() !== "#0B0B0B", go: () => setTab("templates") },
    { key: "header", title: "Write your header", hint: "The first words people read",
      done: !!(hero?.props?.headline as string | undefined)?.trim(), go: () => { openPage(null); if (hero?.id) select(hero.id, true); } },
    { key: "photos", title: "Add your own photos", hint: "Your work sells it",
      done: (doc.media?.length ?? 0) > 0, go: () => setTab("photos") },
    { key: "publish", title: "Publish", hint: "Put it live for everyone",
      done: !!site.publishedAt, go: () => publish.mutate() },
  ];
  const showChecklist = !checklistHidden && steps.some((x) => !x.done);
  const palette = Object.entries((site.palette ?? {}) as Record<string, string>);
  const selectedBlock = sel?.block;
  /** One section drawn on its own, for the pictures of designs and of sections to add. */
  const renderOne = (b: Block) => !hasContent(b, preview) ? null : (
    <SiteRenderer profile={preview} doc={{ ...doc, blocks: [{ ...b, enabled: true }], pages: [] }} slug={business.slug!} preview bare showPoweredBy={false} />
  );
  const liveUrl = pageSlug ? `${site.url}/${pageSlug}` : site.url;

  return (
    <div className="builder">
      <div className="builder-bar">
        <div className="row gap-16">
          <div className="row gap-2" role="group" aria-label="Undo">
            <button className="icon-btn" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.current.canUndo} onClick={() => step("undo")}><Undo2 size={17} strokeWidth={1.6} /></button>
            <button className="icon-btn" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!history.current.canRedo} onClick={() => step("redo")}><Redo2 size={17} strokeWidth={1.6} /></button>
          </div>
          <div className="stack gap-2">
            <span className="small muted" role="status" aria-live="polite">
              {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved" : changed ? "Draft saved. Not live yet." : site.publishedAt ? `Live. Published ${when(site.publishedAt)}` : "Live"}
            </span>
            <a className="small row gap-4" href={liveUrl} target="_blank" rel="noreferrer">{site.shortUrl}{pageSlug ? `/${pageSlug}` : ""} <ExternalLink size={13} strokeWidth={1.6} aria-hidden="true" /></a>
          </div>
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
      {error && <p className="field-error" role="alert">{error} <button className="link-btn small" onClick={() => setError(null)}>Dismiss</button></p>}

      <div className="builder-grid">
        <aside className="builder-side" aria-label="Edit your site">
          <div className="segmented seg-fill builder-tabs" role="tablist" aria-label="Builder">
            {TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>{t.label}</button>
            ))}
          </div>

          {tab === "templates" && (
            <TemplatesPanel previews={templatePreviews.data ?? []} current={doc.template} focused={focusedTemplate} onFocus={setFocusedTemplate}
              palette={palette} brandColour={doc.brandColour} onColour={(hex, key) => change({ ...doc, brandColour: hex }, key)} pro={!!site.pro}
              familyName={site.familyName ?? "Small business"} />
          )}
          {tab === "sections" && (
            adding ? (
              <SectionsPanel doc={doc} page={page} types={types} selected={selected} onSelect={(id) => select(id, true)} change={change}
                picking onPicking={setAdding} renderBlock={renderOne}
                onAdd={(type) => { const r = addBlock(doc, page, type, selected); change(r.doc); setAdding(false); select(r.id, true); }} />
            ) : managingPages ? (
              <div className="stack gap-12">
                <button className="link-btn small row gap-4" onClick={() => setManagingPages(false)}><ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" /> Back to editing</button>
                <h2 className="label-strong">Pages</h2>
                <PagesPanel doc={doc} current={page} onOpen={(p) => { openPage(p); setManagingPages(false); }} change={change} reserved={reserved}
                  pageLimit={site.pageLimit ?? 2} pro={!!site.pro} businessType={business.type} />
              </div>
            ) : selectedBlock ? (
              <Inspector
                key={selectedBlock.id}
                doc={doc}
                block={selectedBlock}
                type={typeOf(selectedBlock.type)}
                photos={photos}
                change={change}
                onBack={() => setSelected(null)}
                onDuplicate={typeOf(selectedBlock.type)?.repeatable ? () => { const r = duplicateBlock(doc, selectedBlock.id!); if (r) { change(r.doc); select(r.id, true); } } : undefined}
                onRemove={() => { change(removeBlock(doc, selectedBlock.id!)); setSelected(null); }}
                onAddBelow={() => addAfter(selectedBlock.id!)}
                removable={removable(selectedBlock)}
                styleOptions={blockStyleOptions}
                onUpload={onUpload}
                typeNames={Object.fromEntries(types.map((t) => [t.type!, t.name!]))}
                renderBlock={renderOne}
              />
            ) : (
              <div className="stack gap-20">
                {showChecklist && (
                  <Checklist steps={steps} onHide={() => { localStorage.setItem(hideKey, "1"); setChecklistHidden(true); }} />
                )}
                <div className="field">
                  <label htmlFor="edit-page" className="label-like">Page</label>
                  <div className="row gap-8">
                    <select id="edit-page" className="select" value={page ?? ""} onChange={(e) => openPage(e.target.value || null)} data-testid="edit-page">
                      <option value="">Home</option>
                      {doc.pages?.map((p) => <option key={p.id} value={p.id!}>{p.title}</option>)}
                    </select>
                    <button className="btn btn-secondary btn-small" onClick={() => setManagingPages(true)} data-testid="manage-pages">Add or edit pages</button>
                  </div>
                </div>
                <SectionsPanel doc={doc} page={page} types={types} selected={selected} onSelect={(id) => select(id, true)} change={change}
                  picking={false} onPicking={(on) => on && addAfter(blocks.at(-1)?.id ?? null)} renderBlock={renderOne}
                  onAdd={() => undefined} />
              </div>
            )
          )}
          {tab === "design" && (
            <DesignPanel doc={doc} change={change} templates={site.templates ?? []} onTemplate={(key, reset) => template.mutate({ template: key, reset })}
              templateBusy={template.isPending} palette={palette} pro={!!site.pro} styleOptions={styleOptions} />
          )}
          {tab === "photos" && <PhotosPanel doc={doc} change={change} businessPhotos={businessPhotos} onUpload={onUpload} />}
        </aside>

        {tab === "templates" ? (
          <div className="builder-preview">
            <TemplateGallery previews={templatePreviews.data ?? []} loading={templatePreviews.isLoading} profile={preview} slug={business.slug!}
              brandColour={doc.brandColour} current={doc.template} focused={focusedTemplate} onFocus={setFocusedTemplate} busy={template.isPending}
              familyName={site.familyName ?? "Small business"}
              onUse={(key) => window.confirm("Use this template? Your pages, sections and their words are replaced. Your photos stay, and you can undo this.")
                && template.mutate({ template: key, reset: true })} />
            {templatePreviews.isError && <p className="field-error">The templates did not load. <button className="link-btn small" onClick={() => void templatePreviews.refetch()}>Try again</button></p>}
          </div>
        ) : (
        <div className="builder-preview">
          <div className="preview-bar">
            <p className="small muted">
              <strong style={{ color: "var(--ink)" }}>{pageTitle}</strong> · Click a section to change it, or click any words to type over them.
            </p>
            <div className="segmented" role="group" aria-label="Preview size">
              <button className={device === "desktop" ? "on" : ""} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}><Monitor size={15} strokeWidth={1.6} aria-hidden="true" /> Computer</button>
              <button className={device === "phone" ? "on" : ""} aria-pressed={device === "phone"} onClick={() => setDevice("phone")}><Smartphone size={15} strokeWidth={1.6} aria-hidden="true" /> Phone</button>
            </div>
          </div>
          <div ref={frame} className={`preview-frame ${device}`} onClickCapture={onCanvasClick} data-testid="canvas">
            {/* A computer preview is drawn at full desktop width and scaled to fit, so it looks as it will on a laptop. */}
            <div style={device === "desktop" && frameWidth ? ({ width: DESKTOP_WIDTH, zoom: frameWidth / DESKTOP_WIDTH, "--canvas-zoom": frameWidth / DESKTOP_WIDTH } as React.CSSProperties) : undefined}>
              <SiteRenderer profile={preview} doc={doc} page={pageSlug} slug={business.slug!} preview showPoweredBy={site.showPoweredBy} edit={edit} />
            </div>
            <div className="canvas-add">
              <button className="btn btn-secondary" onClick={() => addAfter(blocks.at(-1)?.id ?? null)} data-testid="canvas-add">
                <Plus size={16} strokeWidth={1.6} aria-hidden="true" /> Add a section to {pageTitle === "Home" ? "this page" : pageTitle}
              </button>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
