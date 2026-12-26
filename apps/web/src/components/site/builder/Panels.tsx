"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowLeft, Copy, Eye, EyeOff, FileText, GripVertical, Home, ImagePlus, Lock, Plus, Trash2, Upload, X } from "lucide-react";
import type { Schemas } from "@plug/api-client";
import type { Block, SiteDoc } from "../SiteRenderer";
import { styleOf, videoEmbed } from "../SiteRenderer";
import { Scaled } from "./Templates";
import {
  BUTTON_STYLES, DESIGN_NAMES, buttonTargets, PAGE_PRESETS, addMedia, addPage, blocksOf, canAdd, moveBlock, movePage, removePage, setBlockStyle, setProp, slugProblem, slugify, updatePage,
  type PageRef, type PresetKey,
} from "@plug/api-client";

type BlockType = Schemas["SiteDocumentBlockType"];
type Field = Schemas["SiteDocumentField"];

/** Every edit goes through here: key groups quick edits to one field into a single undo step. */
export type Change = (next: SiteDoc, key?: string) => void;

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function Segmented({ label, options, value, onChange, names }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void; names?: Record<string, string> }) {
  return (
    <div className="field">
      <span className="label-like">{label}</span>
      <div className="segmented seg-fill" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" className={value === o ? "on" : ""} aria-pressed={value === o} onClick={() => onChange(o)}>
            {names?.[o] ?? cap(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- pages ----

export function PagesPanel({ doc, current, onOpen, change, reserved, pageLimit, pro, businessType }: {
  doc: SiteDoc; current: PageRef; onOpen: (page: PageRef) => void; change: Change; reserved: readonly string[]; pageLimit: number; pro: boolean; businessType?: string;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const pages = doc.pages ?? [];
  const full = pages.length >= pageLimit;
  return (
    <div className="stack gap-12">
      <p className="caption muted">Each page has its own sections. Pages in the menu show at the top of your site.</p>
      <ul className="pages" aria-label="Pages">
        <li className={`page-row ${current === null ? "on" : ""}`}>
          <button className="page-open" onClick={() => onOpen(null)} aria-current={current === null || undefined}>
            <Home size={16} strokeWidth={1.6} aria-hidden="true" />
            <span className="stack gap-2"><strong>Home</strong><span className="caption muted">/</span></span>
          </button>
        </li>
        {pages.map((p, i) => (
          <li key={p.id} className={`page-row ${current === p.id ? "on" : ""}`}>
            <div className="page-line">
              <button className="page-open" onClick={() => onOpen(p.id!)} aria-current={current === p.id || undefined}>
                <FileText size={16} strokeWidth={1.6} aria-hidden="true" />
                <span className="stack gap-2"><strong>{p.title}</strong><span className="caption muted">/{p.slug}{p.inNav ? "" : " · not in menu"}</span></span>
              </button>
              <button className="link-btn small" onClick={() => setEditing(editing === p.id ? null : p.id!)} aria-expanded={editing === p.id}>
                {editing === p.id ? "Done" : "Settings"}
              </button>
            </div>
            {editing === p.id && (
              <PageSettings
                doc={doc}
                id={p.id!}
                reserved={reserved}
                change={change}
                index={i}
                onRemoved={() => { setEditing(null); if (current === p.id) onOpen(null); }}
              />
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="stack gap-8 preset-list">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <strong className="small">Start the page from</strong>
            <button className="icon-btn" aria-label="Close" onClick={() => setAdding(false)}><X size={16} strokeWidth={1.6} /></button>
          </div>
          {PAGE_PRESETS.map((p) => (
            <button
              key={p.key}
              className="preset"
              onClick={() => {
                const r = addPage(doc, p.key as PresetKey, businessType, reserved);
                change(r.doc);
                setAdding(false);
                onOpen(r.id);
              }}
            >
              <strong>{p.title === "New page" ? "Blank page" : p.title}</strong>
              <span className="caption muted">{p.description}</span>
            </button>
          ))}
        </div>
      ) : full ? (
        <p className="caption muted row gap-6"><Lock size={14} strokeWidth={1.6} aria-hidden="true" />{pro ? `Sites can have ${pageLimit} pages after Home.` : `Free sites have ${pageLimit} pages after Home. Kerbstall Pro gives you more.`}</p>
      ) : (
        <button className="btn btn-secondary btn-small" onClick={() => setAdding(true)}><Plus size={15} strokeWidth={1.6} aria-hidden="true" /> Add a page</button>
      )}
    </div>
  );
}

function PageSettings({ doc, id, reserved, change, index, onRemoved }: { doc: SiteDoc; id: string; reserved: readonly string[]; change: Change; index: number; onRemoved: () => void }) {
  const page = doc.pages!.find((p) => p.id === id)!;
  const [slug, setSlug] = useState(page.slug ?? "");
  const problem = slugProblem(doc, slugify(slug), reserved, id);
  const count = doc.pages?.length ?? 0;
  return (
    <div className="stack gap-12 page-settings">
      <div className="field">
        <label htmlFor={`title-${id}`}>Title</label>
        <input id={`title-${id}`} className="input" maxLength={40} value={page.title ?? ""} onChange={(e) => change(updatePage(doc, id, { title: e.target.value }), `page-title-${id}`)} />
      </div>
      <div className="field">
        <label htmlFor={`slug-${id}`}>Address</label>
        <div className="input-prefix"><span>/</span>
          <input id={`slug-${id}`} className="input" maxLength={40} value={slug} aria-invalid={!!problem}
            onChange={(e) => setSlug(e.target.value)}
            onBlur={() => { const s = slugify(slug); setSlug(s); if (!slugProblem(doc, s, reserved, id)) change(updatePage(doc, id, { slug: s })); }} />
        </div>
        {problem ? <p className="field-error">{problem}</p> : <p className="caption faint">Letters, numbers and dashes</p>}
      </div>
      <label className="check">
        <input type="checkbox" checked={!!page.inNav} onChange={(e) => change(updatePage(doc, id, { inNav: e.target.checked }))} />
        <span>Show in the menu</span>
      </label>
      <div className="row gap-8" style={{ flexWrap: "wrap" }}>
        <button className="btn btn-ghost btn-small" disabled={index === 0} onClick={() => change(movePage(doc, index, index - 1))}>Move up</button>
        <button className="btn btn-ghost btn-small" disabled={index === count - 1} onClick={() => change(movePage(doc, index, index + 1))}>Move down</button>
        <button className="btn btn-ghost btn-small danger" onClick={() => { if (window.confirm(`Delete the ${page.title} page and its sections?`)) { change(removePage(doc, id)); onRemoved(); } }}>
          <Trash2 size={14} strokeWidth={1.6} aria-hidden="true" /> Delete page
        </button>
      </div>
    </div>
  );
}

// ---- sections ----

/** A section's name in the list: the title the owner gave it, otherwise its type. */
function label(b: Block, t?: BlockType): string {
  return (b.props?.title as string) || (b.props?.headline as string) || t?.name || b.type || "Section";
}

export function SectionsPanel({ doc, page, types, selected, onSelect, change, onAdd, picking, onPicking, renderBlock }: {
  doc: SiteDoc; page: PageRef; types: BlockType[]; selected: string | null; onSelect: (id: string) => void; change: Change; onAdd: (type: string) => void;
  /** Showing the kinds of section to add, in place of the list. */
  picking: boolean; onPicking: (on: boolean) => void;
  renderBlock?: (b: Block) => ReactNode;
}) {
  const blocks = blocksOf(doc, page);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const typeOf = (t?: string) => types.find((x) => x.type === t);
  const lockedHero = (i: number) => page === null && i === 0 && blocks[0]?.type === "hero";
  const drop = (e: DragEvent, to: number) => {
    e.preventDefault();
    if (drag !== null) change(moveBlock(doc, page, drag, to));
    setDrag(null);
    setOver(null);
  };
  const addable = types.filter((t) => !(page === null && t.type === "hero") && canAdd(doc, page, t.type!, !!t.repeatable));
  if (picking) {
    const after = selected ? blocks.find((b) => b.id === selected) : undefined;
    return <SectionPicker types={addable} renderBlock={renderBlock} after={after ? label(after, typeOf(after.type)) : undefined}
      onPick={onAdd} onClose={() => onPicking(false)} />;
  }
  return (
    <div className="stack gap-12">
      <div className="stack gap-2">
        <h2 className="label-strong">Sections</h2>
        <p className="caption muted">Top to bottom, as on the page. Drag to reorder; click one to change it.</p>
      </div>
      <ol className="layers" aria-label="Sections on this page">
        {blocks.map((b, i) => {
          const t = typeOf(b.type);
          return (
            <li
              key={b.id}
              className={`layer ${selected === b.id ? "on" : ""} ${b.enabled === false ? "off" : ""} ${over === i && drag !== null && drag !== i ? "drop-here" : ""}`}
              draggable={!lockedHero(i)}
              onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.id ?? ""); }}
              onDragOver={(e) => { if (drag !== null && !lockedHero(i)) { e.preventDefault(); setOver(i); } }}
              onDragLeave={() => setOver((o) => (o === i ? null : o))}
              onDrop={(e) => drop(e, i)}
              onDragEnd={() => { setDrag(null); setOver(null); }}
            >
              <span className="layer-grip" aria-hidden="true">{lockedHero(i) ? <Lock size={13} strokeWidth={1.6} /> : <GripVertical size={15} strokeWidth={1.6} />}</span>
              <button className="layer-name" onClick={() => onSelect(b.id!)} aria-pressed={selected === b.id}>
                <span>{label(b, t)}</span>
                {label(b, t) !== t?.name && <span className="caption muted">{t?.name}</span>}
              </button>
              {b.enabled === false && <EyeOff size={14} strokeWidth={1.6} aria-label="Hidden" />}
            </li>
          );
        })}
      </ol>
      <button className="btn btn-secondary btn-small" onClick={() => onPicking(true)} data-testid="add-section"><Plus size={15} strokeWidth={1.6} aria-hidden="true" /> Add a section</button>
    </div>
  );
}

/** Made-up words so sections that start empty still show what they look like. Never saved. */
const EXAMPLE: Record<string, Record<string, unknown>> = {
  text: { title: "A few words from us", body: "Say what makes you different, what to expect on the day, or anything people always ask about." },
  links: { items: [{ label: "Instagram", url: "https://instagram.com" }, { label: "TikTok", url: "https://tiktok.com" }, { label: "WhatsApp", url: "https://wa.me" }] },
  faq: { items: [{ q: "Do I need to pay a deposit?", a: "Yes, a small deposit holds your slot." }, { q: "Can I bring a friend?", a: "Of course." }] },
  pricing: { items: [{ name: "Starter", price: "£20", note: "The basics" }, { name: "Full", price: "£45", note: "Everything" }, { name: "Deluxe", price: "£60", note: "Plus extras" }] },
  countdown: { title: "Opening soon", until: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10) },
};

/** The kinds of section to add, each drawn with the business's own details so the owner sees what they get. */
function SectionPicker({ types, onPick, onClose, renderBlock, after }: {
  types: BlockType[]; onPick: (type: string) => void; onClose: () => void; renderBlock?: (b: Block) => ReactNode; after?: string;
}) {
  return (
    <div className="stack gap-12" role="region" aria-label="Add a section">
      <button className="link-btn small row gap-4" onClick={onClose}><ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" /> Back</button>
      <div className="stack gap-2">
        <h2 className="label-strong">Add a section</h2>
        <p className="caption muted">{after ? `It goes after “${after}”.` : "It goes at the end of the page."} You can change the words and design after.</p>
      </div>
      {types.length ? (
        <div className="add-grid">
          {types.map((t) => {
            const art = renderBlock?.({ id: `pick-${t.type}`, type: t.type, enabled: true, props: EXAMPLE[t.type!] ?? {} });
            return (
              <div key={t.type} className="add-card">
                {art ? <Scaled height={620}>{art}</Scaled> : <div className="add-card-blank" aria-hidden="true"><span>Fills in from your details</span></div>}
                <button className="add-card-text" onClick={() => onPick(t.type!)} data-testid={`add-${t.type}`}>
                  <strong>{t.name}</strong>
                  <span className="caption muted">{t.description}</span>
                </button>
              </div>
            );
          })}
        </div>
      ) : <p className="caption muted">This page has every section it can take.</p>}
    </div>
  );
}

// ---- the selected section ----

export function Inspector({ doc, block, type, photos, change, onBack, onDuplicate, onRemove, onAddBelow, removable, styleOptions, onUpload, renderBlock, typeNames }: {
  doc: SiteDoc; block: Block; type?: BlockType; photos: string[]; change: Change; onBack: () => void; onDuplicate?: () => void; onRemove?: () => void; onAddBelow?: () => void;
  removable: boolean; styleOptions: Record<string, string[]>; onUpload: (files: File[]) => Promise<string[]>;
  /** Draws one section on its own, for the pictures of each design. */
  renderBlock?: (b: Block) => ReactNode;
  typeNames?: Record<string, string>;
}) {
  const layoutField = type?.fields?.find((f) => f.key === "layout" && f.kind === "choice");
  const id = block.id!;
  const st = block.style ?? {};
  const bg = (st.background as string) ?? "default";
  return (
    <div className="stack gap-20">
      <div className="stack gap-4">
        <button className="link-btn small row gap-4" onClick={onBack}><ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" /> All sections</button>
        <h2 className="label-strong">{type?.name ?? block.type}</h2>
        {type?.description && <p className="caption muted">{type.description}</p>}
      </div>

      {layoutField && (
        <section className="stack gap-12" aria-label="Design">
          <h3 className="overline">Design</h3>
          <DesignPicker block={block} options={layoutField.options ?? []} renderBlock={renderBlock}
            onPick={(v) => change(setProp(doc, id, "layout", v))} />
        </section>
      )}

      <section className="stack gap-14" aria-label="Content">
        <h3 className="overline">Content</h3>
        <p className="caption faint">You can also click any text on the page and type over it.</p>
        {type?.fields?.filter((f) => f !== layoutField).map((f) => (
          <FieldEditor key={f.key} field={f} block={block} photos={photos} onUpload={onUpload} targets={buttonTargets(doc, id, typeNames ?? {})}
            onChange={(v) => change(setProp(doc, id, f.key!, v), `${id}.${f.key}`)} />
        ))}
        {!type?.fields?.length && <p className="small muted">This section fills itself from your details.</p>}
      </section>

      <details className="more" open={bg !== "default" || !!st.spacing || !!st.align || undefined}>
        <summary>Background and spacing</summary>
        <div className="stack gap-14">
        <Segmented label="Background" options={styleOptions.background ?? []} value={bg} names={{ default: "None", image: "Photo" }}
          onChange={(v) => change(setBlockStyle(doc, id, "background", v))} />
        {bg === "image" && (
          <PhotoPicker value={st.backgroundImage as string | undefined} photos={photos} onUpload={onUpload} auto={false}
            onPick={(u) => change(setBlockStyle(doc, id, "backgroundImage", u))} />
        )}
        <Segmented label="Space around" options={styleOptions.spacing ?? []} value={(st.spacing as string) ?? "normal"} onChange={(v) => change(setBlockStyle(doc, id, "spacing", v))} />
        <Segmented label="Text" options={styleOptions.align ?? []} value={(st.align as string) ?? "left"} names={{ left: "Left", center: "Centre" }} onChange={(v) => change(setBlockStyle(doc, id, "align", v))} />
        </div>
      </details>

      <div className="row gap-8" style={{ flexWrap: "wrap" }}>
        {block.type !== "hero" && (
          <button className="btn btn-ghost btn-small" onClick={() => change({ ...updateEnabled(doc, id, block.enabled === false) })}>
            {block.enabled === false ? <><Eye size={14} strokeWidth={1.6} aria-hidden="true" /> Show</> : <><EyeOff size={14} strokeWidth={1.6} aria-hidden="true" /> Hide</>}
          </button>
        )}
        {onAddBelow && <button className="btn btn-ghost btn-small" onClick={onAddBelow}><Plus size={14} strokeWidth={1.6} aria-hidden="true" /> Add below</button>}
        {onDuplicate && <button className="btn btn-ghost btn-small" onClick={onDuplicate}><Copy size={14} strokeWidth={1.6} aria-hidden="true" /> Duplicate</button>}
        {removable && onRemove && <button className="btn btn-ghost btn-small danger" onClick={onRemove}><Trash2 size={14} strokeWidth={1.6} aria-hidden="true" /> Delete</button>}
      </div>
    </div>
  );
}

function updateEnabled(doc: SiteDoc, id: string, enabled: boolean): SiteDoc {
  const touch = (bs?: Block[]) => bs?.map((b) => (b.id === id ? { ...b, enabled } : b));
  return { ...doc, blocks: touch(doc.blocks), pages: doc.pages?.map((p) => ({ ...p, blocks: touch(p.blocks) })) };
}

function FieldEditor({ field: f, block, photos, onChange, onUpload, targets }: {
  field: Field; block: Block; photos: string[]; onChange: (v: unknown) => void; onUpload: (files: File[]) => Promise<string[]>; targets: { value: string; label: string }[];
}) {
  const props = block.props ?? {};
  const id = `${block.id}-${f.key}`;
  const value = props[f.key!];
  switch (f.kind) {
    case "text":
    case "longtext": {
      const v = (value as string) ?? "";
      const long = f.kind === "longtext";
      return (
        <div className="field">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <label htmlFor={id}>{f.label}</label>
            {f.max && v.length > f.max * 0.8 && <span className="caption faint">{v.length}/{f.max}</span>}
          </div>
          {long
            ? <textarea id={id} className="input textarea" maxLength={f.max} rows={4} value={v} placeholder="Uses your details" onChange={(e) => onChange(e.target.value)} />
            : <input id={id} className="input" maxLength={f.max} value={v} placeholder="Uses your details" onChange={(e) => onChange(e.target.value)} />}
        </div>
      );
    }
    case "choice":
      return <Segmented label={f.label!} options={f.options ?? []} value={(value as string) ?? f.options?.[0] ?? ""} onChange={onChange} />;
    case "image":
      return (
        <div className="field">
          <span className="label-like">{f.label}</span>
          <PhotoPicker value={value as string | undefined} photos={photos} onUpload={onUpload} onPick={onChange} auto={f.key !== "before" && f.key !== "after"} />
        </div>
      );
    case "faq": {
      const items = (Array.isArray(value) ? value : []) as { q?: string; a?: string }[];
      const put = (next: { q?: string; a?: string }[]) => onChange(next.length ? next : undefined);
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
    case "links":
    case "prices": {
      const links = f.kind === "links";
      type Item = Record<string, string | undefined>;
      const items = (Array.isArray(value) ? value : []) as Item[];
      const put = (next: Item[]) => onChange(next.length ? next : undefined);
      const set = (k: number, key: string, v: string) => put(items.map((x, j) => (j === k ? { ...x, [key]: v } : x)));
      const noun = links ? "link" : "price";
      return (
        <div className="stack gap-12">
          <span className="label-like">{f.label}</span>
          {items.map((it, k) => (
            <div key={k} className="stack gap-6 faq-edit">
              {links ? (
                <>
                  <input className="input" aria-label={`Link ${k + 1} name`} placeholder="Name, like Instagram" maxLength={60} value={it.label ?? ""} onChange={(e) => set(k, "label", e.target.value)} />
                  <input className="input" aria-label={`Link ${k + 1} address`} placeholder="instagram.com/yourname" maxLength={300} inputMode="url" value={it.url ?? ""} onChange={(e) => set(k, "url", e.target.value)} />
                  {!!it.url?.trim() && !looksLikeAddress(it.url) && <span className="caption muted">Finish the address, like instagram.com/yourname</span>}
                </>
              ) : (
                <>
                  <div className="row gap-6">
                    <input className="input" style={{ flex: 2 }} aria-label={`Price ${k + 1} name`} placeholder="What it is" maxLength={60} value={it.name ?? ""} onChange={(e) => set(k, "name", e.target.value)} />
                    <input className="input" style={{ flex: 1 }} aria-label={`Price ${k + 1} amount`} placeholder="£20" maxLength={20} value={it.price ?? ""} onChange={(e) => set(k, "price", e.target.value)} />
                  </div>
                  <input className="input" aria-label={`Price ${k + 1} note`} placeholder="A note, if it helps" maxLength={160} value={it.note ?? ""} onChange={(e) => set(k, "note", e.target.value)} />
                </>
              )}
              <div className="row gap-12">
                <button className="link-btn small" onClick={() => put(items.filter((_, j) => j !== k))}>Remove</button>
                {k > 0 && <button className="link-btn small" onClick={() => { const n = [...items]; [n[k - 1], n[k]] = [n[k]!, n[k - 1]!]; put(n); }}>Move up</button>}
              </div>
            </div>
          ))}
          {items.length < (f.max ?? 12) && (
            <button className="btn btn-secondary btn-small" onClick={() => put([...items, links ? { label: "", url: "" } : { name: "", price: "" }])}>
              <Plus size={15} strokeWidth={1.6} aria-hidden="true" /> Add a {noun}
            </button>
          )}
        </div>
      );
    }
    case "buttons":
      return <ButtonsField label={f.label ?? "Buttons"} max={f.max ?? 6} value={(Array.isArray(value) ? value : []) as ButtonItem[]} targets={targets} onChange={onChange} />;
    case "video":
      return <VideoField id={id} label={f.label!} max={f.max} value={(value as string) ?? ""} onChange={onChange} />;
    case "datetime": {
      const iso = value as string | undefined;
      // datetime-local wants local time without a zone; the document keeps an exact moment.
      const local = iso ? toLocalInput(iso) : "";
      return (
        <div className="field">
          <label htmlFor={id}>{f.label}</label>
          <input id={id} className="input" type="datetime-local" value={local}
            onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : undefined)} />
          {iso && new Date(iso).getTime() < Date.now() && <span className="caption muted">This time has passed, so the site shows the line below instead.</span>}
        </div>
      );
    }
    default:
      return null;
  }
}

/** Each design of a section, drawn with this section's own words and the business's photos. */
function DesignPicker({ block, options, renderBlock, onPick }: { block: Block; options: string[]; renderBlock?: (b: Block) => ReactNode; onPick: (v: string) => void }) {
  const names = DESIGN_NAMES[block.type ?? ""] ?? {};
  const current = (block.props?.layout as string | undefined) ?? options[0];
  return (
    <div className="design-grid" role="radiogroup" aria-label="Design">
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={current === o} className={`design-card ${current === o ? "on" : ""}`} onClick={() => onPick(o)} data-testid={`design-${o}`}>
          {renderBlock && (
            <Scaled height={block.type === "hero" ? 760 : 620}>
              {renderBlock({ ...block, props: { ...(block.props ?? {}), layout: o } })}
            </Scaled>
          )}
          <span className="caption">{names[o] ?? cap(o)}</span>
        </button>
      ))}
    </div>
  );
}

type ButtonItem = { label?: string; url?: string };

/** Any number of buttons, up to the limit: each goes to booking, a section on this page, or a link. */
function ButtonsField({ label, max, value, targets, onChange }: { label: string; max: number; value: ButtonItem[]; targets: { value: string; label: string }[]; onChange: (v: unknown) => void }) {
  const put = (next: ButtonItem[]) => onChange(next.length ? next : undefined);
  const set = (k: number, patch: ButtonItem) => put(value.map((x, j) => (j === k ? { ...x, ...patch } : x)));
  const isLink = (url?: string) => !!url && url !== "book" && !url.startsWith("#") || url === "";
  return (
    <div className="stack gap-12">
      <span className="label-like">{label}</span>
      {value.map((it, k) => {
        const link = isLink(it.url);
        return (
          <div key={k} className="stack gap-6 faq-edit">
            <input className="input" aria-label={`Button ${k + 1} words`} placeholder="Button words, like See prices" maxLength={30} value={it.label ?? ""} onChange={(e) => set(k, { label: e.target.value })} />
            <select className="select" aria-label={`Button ${k + 1} goes to`} value={link ? "link" : it.url ?? "book"}
              onChange={(e) => set(k, { url: e.target.value === "link" ? "" : e.target.value })}>
              {targets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              <option value="link">A link to another site</option>
            </select>
            {link && (
              <input className="input" aria-label={`Button ${k + 1} link`} placeholder="instagram.com/yourname" maxLength={300} inputMode="url" value={it.url ?? ""} onChange={(e) => set(k, { url: e.target.value })} />
            )}
            <div className="row gap-12">
              <button className="link-btn small" onClick={() => put(value.filter((_, j) => j !== k))}>Remove</button>
              {k > 0 && <button className="link-btn small" onClick={() => { const n = [...value]; [n[k - 1], n[k]] = [n[k]!, n[k - 1]!]; put(n); }}>Move up</button>}
            </div>
          </div>
        );
      })}
      {value.length < max && (
        <button className="btn btn-secondary btn-small" onClick={() => put([...value, { label: "", url: "book" }])}><Plus size={15} strokeWidth={1.6} aria-hidden="true" /> Add a button</button>
      )}
      <p className="caption faint">Button style is set for the whole site under Style.</p>
    </div>
  );
}

/** A video link saves only once it is one the site can play, so autosave never trips over a half-pasted link. */
function VideoField({ id, label, max, value, onChange }: { id: string; label: string; max?: number; value: string; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(value);
  const ok = !text.trim() || !!videoEmbed(text.trim());
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="input" inputMode="url" maxLength={max} value={text} placeholder="Paste a YouTube, Vimeo or TikTok link"
        aria-invalid={!ok || undefined} aria-describedby={`${id}-hint`}
        onChange={(e) => {
          setText(e.target.value);
          const v = e.target.value.trim();
          if (!v) onChange(undefined);
          else if (videoEmbed(v)) onChange(v);
        }} />
      <span id={`${id}-hint`} className={`caption ${ok ? "faint" : "field-error"}`}>
        {ok ? "Copy the link from the video's Share button." : "That isn't a YouTube, Vimeo or TikTok video link yet."}
      </span>
    </div>
  );
}

function looksLikeAddress(raw: string) {
  const s = raw.trim().toLowerCase();
  if (s.startsWith("mailto:") || s.startsWith("tel:")) return true;
  const host = s.replace(/^https?:\/\//, "").split(/[/?#]/)[0] ?? "";
  return host.includes(".") && !host.endsWith(".") && !s.includes(" ");
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Choose from the site's photos and the business's own, or upload a new one from this computer. */
export function PhotoPicker({ value, photos, onPick, onUpload, auto = true }: { value?: string; photos: string[]; onPick: (url: string | undefined) => void; onUpload: (files: File[]) => Promise<string[]>; auto?: boolean }) {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const urls = await onUpload([...files].slice(0, 1));
      if (urls[0]) onPick(urls[0]);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="pick-photos">
      {auto && <button type="button" className={!value ? "on" : ""} aria-pressed={!value} onClick={() => onPick(undefined)}>Auto</button>}
      <button type="button" className="pick-upload" onClick={() => input.current?.click()} disabled={busy} aria-label="Upload a photo">
        {busy ? <span className="caption">Uploading…</span> : <ImagePlus size={18} strokeWidth={1.6} aria-hidden="true" />}
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void pick(e.target.files)} />
      {photos.slice(0, 22).map((src) => (
        <button type="button" key={src} className={value === src ? "on" : ""} aria-pressed={value === src} aria-label="Use this photo" onClick={() => onPick(src)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" loading="lazy" />
        </button>
      ))}
    </div>
  );
}

// ---- design ----

const FONT_NAMES: Record<string, { name: string; family: string }> = {
  clean: { name: "Clean", family: "var(--font-geist)" },
  editorial: { name: "Editorial", family: "var(--font-serif)" },
  classic: { name: "Classic", family: "var(--font-classic)" },
  bold: { name: "Bold", family: "var(--font-bold)" },
  friendly: { name: "Friendly", family: "var(--font-friendly)" },
  modern: { name: "Modern", family: "var(--font-modern)" },
};

const PALETTES: Record<string, { name: string; bg: string; ink: string }> = {
  light: { name: "White", bg: "#FFFFFF", ink: "#0B0B0B" },
  cream: { name: "Cream", bg: "#F7F2EA", ink: "#1C1814" },
  stone: { name: "Stone", bg: "#EDEDEA", ink: "#121211" },
  dark: { name: "Black", bg: "#0B0B0B", ink: "#F4F4F3" },
  night: { name: "Midnight", bg: "#0E1320", ink: "#EEF0F5" },
};

export function DesignPanel({ doc, change, templates, onTemplate, templateBusy, palette, pro, styleOptions }: {
  doc: SiteDoc; change: Change; templates: Schemas["SiteDocumentTemplate"][]; onTemplate: (key: string, reset: boolean) => void; templateBusy: boolean;
  palette: [string, string][]; pro: boolean; styleOptions: Record<string, string[]>;
}) {
  const look = styleOf(doc);
  const setStyle = (key: keyof typeof look, v: string) => change({ ...doc, style: { ...look, [key]: v } });
  const looks = templates.filter((t) => t.group === "look");
  return (
    <div className="stack gap-28">
      <section className="stack gap-12">
        <h2 className="label-strong">Brand colour</h2>
        <p className="caption muted">Buttons, highlights and coloured sections use it.</p>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          {palette.map(([name, hex]) => (
            <button key={name} className="swatch" style={{ background: hex }} aria-label={name} title={name} aria-pressed={doc.brandColour?.toUpperCase() === hex.toUpperCase()} onClick={() => change({ ...doc, brandColour: hex })} />
          ))}
          {pro ? (
            <label className="swatch swatch-custom" title="Any colour">
              <span className="sr-only">Any colour</span>
              <input type="color" value={doc.brandColour ?? "#0B0B0B"} onChange={(e) => change({ ...doc, brandColour: e.target.value.toUpperCase() }, "brand-colour")} />
            </label>
          ) : (
            <span className="caption muted">Any colour with Pro</span>
          )}
        </div>
      </section>

      <section className="stack gap-12">
        <h2 className="label-strong">Style presets</h2>
        <p className="caption muted">Changes the font, background, corners and buttons in one go. Your pages and words stay.</p>
        <div className="tpl-grid">
          {looks.map((t) => (
            <button key={t.key} className="tpl" aria-pressed={doc.template === t.key} onClick={() => doc.template !== t.key && onTemplate(t.key!, false)} disabled={templateBusy}>
              <TemplateSwatch t={t} />
              <strong>{t.name}</strong>
              <span className="caption muted">{t.description}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="stack gap-12">
        <h2 className="label-strong">Buttons</h2>
        <div className="btn-styles" role="radiogroup" aria-label="Button style">
          {(styleOptions.buttons ?? Object.keys(BUTTON_STYLES)).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={look.buttons === k} className={`btn-style ${look.buttons === k ? "on" : ""}`} onClick={() => setStyle("buttons", k)} data-testid={`buttons-${k}`}>
              <span className={`btn-style-sample btn-style-${k}`} style={{ "--brand": doc.brandColour ?? "#0B0B0B" } as React.CSSProperties}>Book now</span>
              <span className="caption">{BUTTON_STYLES[k] ?? cap(k)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="stack gap-12">
        <h2 className="label-strong">Font</h2>
        <div className="font-grid">
          {(styleOptions.font ?? Object.keys(FONT_NAMES)).map((k) => (
            <button key={k} className="font-card" aria-pressed={look.font === k} onClick={() => setStyle("font", k)}>
              <span className="font-sample" style={{ fontFamily: FONT_NAMES[k]?.family }} aria-hidden="true">Aa</span>
              <span className="caption">{FONT_NAMES[k]?.name ?? cap(k)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="stack gap-12">
        <h2 className="label-strong">Background</h2>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          {(styleOptions.palette ?? Object.keys(PALETTES)).map((k) => (
            <button key={k} className="palette-chip" aria-pressed={look.palette === k} onClick={() => setStyle("palette", k)} title={PALETTES[k]?.name}>
              <span style={{ background: PALETTES[k]?.bg, color: PALETTES[k]?.ink }} aria-hidden="true">Aa</span>
              <span className="caption">{PALETTES[k]?.name ?? cap(k)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="stack gap-12">
        <Segmented label="Corners" options={styleOptions.corners ?? ["square", "soft", "round"]} value={look.corners} names={{ square: "Sharp", soft: "Soft", round: "Round" }} onChange={(v) => setStyle("corners", v)} />
      </section>
    </div>
  );
}

/** A small preview of a template drawn from its own style: its background, its type and its corners. */
function TemplateSwatch({ t }: { t: Schemas["SiteDocumentTemplate"] }) {
  const st = t.style ?? {};
  const pal = PALETTES[st.palette ?? "light"] ?? PALETTES.light!;
  const font = FONT_NAMES[st.font ?? "clean"] ?? FONT_NAMES.clean!;
  const radius = st.corners === "square" ? 1 : st.corners === "round" ? 999 : 4;
  return (
    <span className="tpl-swatch" aria-hidden="true" style={{ background: pal.bg, color: pal.ink, boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.06)" }}>
      <span className="tpl-swatch-type" style={{ fontFamily: font.family }}>Aa</span>
      <span className="tpl-swatch-btn" style={{ borderRadius: radius, ...(st.buttons === "outline" ? { background: "transparent", boxShadow: `inset 0 0 0 1.5px ${pal.ink}` } : { background: pal.ink }) }} />
    </span>
  );
}

// ---- photos ----

export function PhotosPanel({ doc, change, businessPhotos, onUpload }: { doc: SiteDoc; change: Change; businessPhotos: string[]; onUpload: (files: File[]) => Promise<string[]> }) {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(false);
  const media = doc.media ?? [];
  const send = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try {
      await onUpload(files);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="stack gap-16">
      <div
        className={`dropzone ${hover ? "hover" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setHover(true); }}
        onDragLeave={() => setHover(false)}
        onDrop={(e) => { e.preventDefault(); setHover(false); void send([...e.dataTransfer.files]); }}
      >
        <Upload size={20} strokeWidth={1.6} aria-hidden="true" />
        <p className="small">{busy ? "Uploading…" : "Drop photos here"}</p>
        <button className="btn btn-secondary btn-small" onClick={() => input.current?.click()} disabled={busy}>Choose photos</button>
        <p className="caption faint">JPG, PNG or WebP, up to 10 MB each</p>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void send([...(e.target.files ?? [])])} />
      </div>
      <Grid title={`Uploaded for your site (${media.length})`} empty="Photos you upload show here, ready for any section.">
        {media.map((src) => (
          <figure key={src} className="media-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" loading="lazy" />
            <button className="icon-btn media-remove" aria-label="Remove from your site photos" onClick={() => change({ ...doc, media: media.filter((m) => m !== src) })}><X size={14} strokeWidth={1.8} /></button>
          </figure>
        ))}
      </Grid>
      <Grid title="From your business details" empty="Photos you add to your business in the app show here.">
        {businessPhotos.map((src) => (
          <figure key={src} className="media-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" loading="lazy" />
          </figure>
        ))}
      </Grid>
    </div>
  );
}

function Grid({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="stack gap-8">
      <h3 className="overline">{title}</h3>
      {children.length ? <div className="media-grid">{children}</div> : <p className="caption muted">{empty}</p>}
    </section>
  );
}

export { addMedia };
