import { describe, expect, it } from "vitest";
import type { SiteDoc } from "../SiteRenderer";
import { History, addBlock, addMedia, addPage, blocksOf, canAdd, duplicateBlock, moveBlock, removeBlock, removePage, setBlockStyle, setProp, slugProblem, slugify } from "./doc";

const RESERVED = ["book", "shop", "drops"];
const base: SiteDoc = {
  template: "studio",
  brandColour: "#0B0B0B",
  blocks: [
    { id: "hero", type: "hero", enabled: true, props: {} },
    { id: "services", type: "services", enabled: true, props: {} },
    { id: "gallery", type: "gallery", enabled: true, props: {} },
  ],
  pages: [],
};

describe("site document edits", () => {
  it("makes page addresses the API accepts", () => {
    expect(slugify("  About Us & Prices! ")).toBe("about-us-and-prices");
    expect(slugify("Café Menü")).toBe("cafe-menu");
    expect(slugProblem(base, "shop", RESERVED)).toMatch(/already used/);
    expect(slugProblem(base, "Bad Slug", RESERVED)).toMatch(/letters, numbers/);
    expect(slugProblem(base, "about", RESERVED)).toBeNull();
  });

  it("adds pages from presets with sections that suit the business", () => {
    const { doc, id } = addPage(base, "shop", "service", RESERVED);
    const page = doc.pages!.find((p) => p.id === id)!;
    // shop is a reserved address, so the Shop page gets the next free one.
    expect(page.slug).toBe("shop-2");
    expect(page.blocks!.map((b) => b.type)).toEqual(["text"]);
    expect(page.blocks![0]!.props).toEqual({ title: "Shop" });

    const about = addPage(doc, "about", "food", RESERVED);
    const types = about.doc.pages!.find((p) => p.id === about.id)!.blocks!.map((b) => b.type);
    expect(types).toEqual(["about", "reviews", "cta"]);
    // Section ids stay unique across every page.
    const ids = [...about.doc.blocks!, ...about.doc.pages!.flatMap((p) => p.blocks!)].map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(base.pages).toEqual([]);
    expect(removePage(about.doc, about.id).pages).toHaveLength(1);
  });

  it("keeps the header first on the home page", () => {
    expect(moveBlock(base, null, 0, 2)).toBe(base);
    const moved = moveBlock(base, null, 2, 0);
    expect(blocksOf(moved, null).map((b) => b.id)).toEqual(["hero", "gallery", "services"]);
    expect(removeBlock(base, "hero")).toBe(base);
    expect(blocksOf(removeBlock(base, "gallery"), null)).toHaveLength(2);
  });

  it("adds, duplicates and edits sections", () => {
    expect(canAdd(base, null, "services", false)).toBe(false);
    expect(canAdd(base, null, "text", true)).toBe(true);
    const added = addBlock(base, null, "text", "hero");
    expect(blocksOf(added.doc, null).map((b) => b.id)).toEqual(["hero", "text", "services", "gallery"]);
    const dup = duplicateBlock(setProp(added.doc, "text", "title", "Hi"), "text")!;
    expect(dup.id).toBe("text-2");
    expect(blocksOf(dup.doc, null)[2]!.props).toEqual({ title: "Hi" });
    expect(blocksOf(setProp(dup.doc, "text", "title", ""), null)[1]!.props).toEqual({});
    const styled = setBlockStyle(dup.doc, "text", "background", "dark");
    expect(blocksOf(styled, null)[1]!.style).toEqual({ background: "dark" });
    expect(blocksOf(setBlockStyle(styled, "text", "background", "default"), null)[1]!.style).toBeNull();
  });

  it("puts new photos first and drops repeats", () => {
    const d = addMedia(addMedia(base, ["a"]), ["b", "a"]);
    expect(d.media).toEqual(["b", "a"]);
  });
});

describe("undo history", () => {
  it("undoes and redoes, merging quick edits to one field", () => {
    const h = new History<number>();
    h.record(0, "title", 0);
    h.record(1, "title", 500); // typing: merged into one step
    h.record(2, "colour", 600);
    expect(h.undo(3)).toBe(2);
    expect(h.undo(2)).toBe(0);
    expect(h.canUndo).toBe(false);
    expect(h.redo(0)).toBe(2);
    h.record(2, "other", 5000);
    expect(h.canRedo).toBe(false);
  });
});
