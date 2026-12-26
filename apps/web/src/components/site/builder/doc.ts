import type { Block, SiteDoc, SitePage } from "../SiteRenderer";

/**
 * Pure edits to a site document, shared by every builder panel. Each returns a new document and never changes the one
 * it was given, so undo can keep the old ones. A page is addressed by its id; null means the home page.
 */

export type PageRef = string | null;

export const PAGE_PRESETS = [
  { key: "blank", title: "New page", description: "A title and some text to start from", blocks: ["text"] },
  { key: "about", title: "About", description: "Your story, your team and what clients say", blocks: ["about", "team", "reviews", "cta"] },
  { key: "services", title: "Services", description: "Every service and price, with Book buttons", blocks: ["text", "services", "faq", "cta"] },
  { key: "shop", title: "Shop", description: "Your products and this week's menu", blocks: ["text", "drops", "shop"] },
  { key: "gallery", title: "Gallery", description: "Your work, big", blocks: ["text", "gallery", "cta"] },
  { key: "contact", title: "Contact", description: "Where to find you, your hours and answers", blocks: ["location", "faq", "cta"] },
] as const;

export type PresetKey = (typeof PAGE_PRESETS)[number]["key"];

/** Lowercase letters, numbers and dashes, as the API accepts for a page address. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Why a page address cannot be used, or null when it can. */
export function slugProblem(doc: SiteDoc, slug: string, reserved: readonly string[], pageId?: string): string | null {
  if (!slug) return "Give the page an address";
  if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug)) return "Use letters, numbers and dashes, like about-us";
  if (reserved.includes(slug)) return `/${slug} is already used by Kerbstall. Choose another address`;
  if ((doc.pages ?? []).some((p) => p.slug === slug && p.id !== pageId)) return `Another page uses /${slug}`;
  return null;
}

function allIds(doc: SiteDoc): Set<string> {
  const ids = new Set<string>();
  for (const b of doc.blocks ?? []) if (b.id) ids.add(b.id);
  for (const p of doc.pages ?? []) {
    if (p.id) ids.add(`page:${p.id}`);
    for (const b of p.blocks ?? []) if (b.id) ids.add(b.id);
  }
  return ids;
}

/** An id no section (or page, with the page: prefix) uses yet, starting from base. */
export function uniqueId(doc: SiteDoc, base: string, page = false): string {
  const ids = allIds(doc);
  const clean = slugify(base).slice(0, 30) || "section";
  const key = (id: string) => (page ? `page:${id}` : id);
  if (!ids.has(key(clean))) return clean;
  for (let i = 2; ; i++) if (!ids.has(key(`${clean}-${i}`))) return `${clean}-${i}`;
}

function uniqueSlug(doc: SiteDoc, base: string, reserved: readonly string[]): string {
  const start = slugify(base) || "page";
  if (!slugProblem(doc, start, reserved)) return start;
  for (let i = 2; ; i++) {
    const s = `${start}-${i}`.slice(0, 40);
    if (!slugProblem(doc, s, reserved)) return s;
  }
}

export function blocksOf(doc: SiteDoc, page: PageRef): Block[] {
  if (page === null) return doc.blocks ?? [];
  return doc.pages?.find((p) => p.id === page)?.blocks ?? [];
}

export function withBlocks(doc: SiteDoc, page: PageRef, blocks: Block[]): SiteDoc {
  if (page === null) return { ...doc, blocks };
  return { ...doc, pages: (doc.pages ?? []).map((p) => (p.id === page ? { ...p, blocks } : p)) };
}

export function findBlock(doc: SiteDoc, id: string): { page: PageRef; index: number; block: Block } | null {
  const home = (doc.blocks ?? []).findIndex((b) => b.id === id);
  if (home >= 0) return { page: null, index: home, block: doc.blocks![home]! };
  for (const p of doc.pages ?? []) {
    const i = (p.blocks ?? []).findIndex((b) => b.id === id);
    if (i >= 0) return { page: p.id!, index: i, block: p.blocks![i]! };
  }
  return null;
}

export function updateBlock(doc: SiteDoc, id: string, fn: (b: Block) => Block): SiteDoc {
  const at = findBlock(doc, id);
  if (!at) return doc;
  const blocks = blocksOf(doc, at.page).map((b, i) => (i === at.index ? fn(b) : b));
  return withBlocks(doc, at.page, blocks);
}

/** Sets or clears one prop. Empty values are removed, so the section goes back to the business's own details. */
export function setProp(doc: SiteDoc, id: string, key: string, value: unknown): SiteDoc {
  return updateBlock(doc, id, (b) => {
    const props = { ...(b.props ?? {}) };
    if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) delete props[key];
    else props[key] = value;
    return { ...b, props };
  });
}

export function setBlockStyle(doc: SiteDoc, id: string, key: string, value: string | undefined): SiteDoc {
  return updateBlock(doc, id, (b) => {
    const style = { ...(b.style ?? {}) };
    if (!value || (key === "background" && value === "default") || (key === "spacing" && value === "normal") || (key === "align" && value === "left")) delete style[key];
    else style[key] = value;
    return { ...b, style: Object.keys(style).length ? style : null };
  });
}

/** The header leads the home page, so nothing moves above it and it does not move. */
function locked(page: PageRef, blocks: Block[], index: number) {
  return page === null && index === 0 && blocks[0]?.type === "hero";
}

export function moveBlock(doc: SiteDoc, page: PageRef, from: number, to: number): SiteDoc {
  const blocks = [...blocksOf(doc, page)];
  if (from === to || from < 0 || from >= blocks.length || locked(page, blocks, from)) return doc;
  const min = locked(page, blocks, 0) ? 1 : 0;
  const target = Math.max(min, Math.min(blocks.length - 1, to));
  const [moved] = blocks.splice(from, 1);
  blocks.splice(target, 0, moved!);
  return withBlocks(doc, page, blocks);
}

/** Section types this page can still take: repeatable ones always, others once per page. Never a second header on home. */
export function canAdd(doc: SiteDoc, page: PageRef, type: string, repeatable: boolean): boolean {
  const blocks = blocksOf(doc, page);
  if (repeatable) return true;
  return !blocks.some((b) => b.type === type);
}

/** Adds a section after `after` (a section id), or at the end. Returns the document and the new section's id. */
export function addBlock(doc: SiteDoc, page: PageRef, type: string, after?: string | null): { doc: SiteDoc; id: string } {
  const id = uniqueId(doc, type);
  const blocks = [...blocksOf(doc, page)];
  const at = after ? blocks.findIndex((b) => b.id === after) : -1;
  const block: Block = { id, type, enabled: true, props: {} };
  if (at >= 0) blocks.splice(at + 1, 0, block);
  else blocks.push(block);
  return { doc: withBlocks(doc, page, blocks), id };
}

export function duplicateBlock(doc: SiteDoc, id: string): { doc: SiteDoc; id: string } | null {
  const at = findBlock(doc, id);
  if (!at) return null;
  const copyId = uniqueId(doc, at.block.type ?? "section");
  const blocks = [...blocksOf(doc, at.page)];
  blocks.splice(at.index + 1, 0, { ...at.block, id: copyId, props: structuredClone(at.block.props ?? {}), style: at.block.style ? { ...at.block.style } : null });
  return { doc: withBlocks(doc, at.page, blocks), id: copyId };
}

export function removeBlock(doc: SiteDoc, id: string): SiteDoc {
  const at = findBlock(doc, id);
  if (!at || locked(at.page, blocksOf(doc, at.page), at.index)) return doc;
  return withBlocks(doc, at.page, blocksOf(doc, at.page).filter((b) => b.id !== id));
}

/** A new page from a preset, with only the sections this kind of business has content for. */
export function addPage(doc: SiteDoc, preset: PresetKey, businessType: string | undefined, reserved: readonly string[]): { doc: SiteDoc; id: string } {
  const p = PAGE_PRESETS.find((x) => x.key === preset) ?? PAGE_PRESETS[0];
  const food = businessType === "food" || businessType === "products";
  const skip = new Set(food ? ["services", "team"] : businessType === "service" ? ["drops", "shop"] : []);
  let types: string[] = p.blocks.filter((t) => !skip.has(t));
  if (!types.length) types = ["text"];
  const pageId = uniqueId(doc, p.key === "blank" ? "page" : p.key, true);
  let next: SiteDoc = { ...doc, pages: [...(doc.pages ?? [])] };
  const blocks: Block[] = [];
  for (const t of types) {
    const id = uniqueId({ ...next, blocks: [...(next.blocks ?? []), ...blocks] }, `${pageId}-${t}`);
    // A page's opening text says what the page is.
    const props: Record<string, unknown> = t === "text" && blocks.length === 0 && p.key !== "blank" ? { title: p.title } : {};
    blocks.push({ id, type: t, enabled: true, props });
  }
  const page: SitePage = { id: pageId, slug: uniqueSlug(doc, p.key === "blank" ? "new-page" : p.title, reserved), title: p.title, inNav: true, blocks };
  next = { ...next, pages: [...(next.pages ?? []), page] };
  return { doc: next, id: pageId };
}

export function updatePage(doc: SiteDoc, id: string, patch: Partial<Omit<SitePage, "id" | "blocks">>): SiteDoc {
  return { ...doc, pages: (doc.pages ?? []).map((p) => (p.id === id ? { ...p, ...patch } : p)) };
}

export function removePage(doc: SiteDoc, id: string): SiteDoc {
  return { ...doc, pages: (doc.pages ?? []).filter((p) => p.id !== id) };
}

export function movePage(doc: SiteDoc, from: number, to: number): SiteDoc {
  const pages = [...(doc.pages ?? [])];
  if (from < 0 || from >= pages.length || to < 0 || to >= pages.length) return doc;
  const [p] = pages.splice(from, 1);
  pages.splice(to, 0, p!);
  return { ...doc, pages };
}

export function addMedia(doc: SiteDoc, urls: string[]): SiteDoc {
  const media = [...(doc.media ?? [])];
  for (const u of urls) if (!media.includes(u)) media.unshift(u);
  return { ...doc, media: media.slice(0, 60) };
}

/** Undo history. Edits that arrive close together under the same key (typing into one field) count as one step. */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private lastKey: string | null = null;
  private lastAt = 0;

  constructor(private limit = 100, private mergeMs = 1000) {}

  /** Call with the state before a change. */
  record(before: T, key?: string, now = Date.now()) {
    const merge = !!key && key === this.lastKey && now - this.lastAt < this.mergeMs;
    if (!merge) {
      this.past.push(before);
      if (this.past.length > this.limit) this.past.shift();
    }
    this.future = [];
    this.lastKey = key ?? null;
    this.lastAt = now;
  }

  undo(current: T): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(current);
    this.lastKey = null;
    return prev;
  }

  redo(current: T): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(current);
    this.lastKey = null;
    return next;
  }

  clear() {
    this.past = [];
    this.future = [];
    this.lastKey = null;
  }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
}
