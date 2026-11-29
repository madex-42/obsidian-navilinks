/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOutgoing, classifyLink, headingExists, LinkContext, RawLink, stripEmbedSize } from "./outgoing";
import { createExcludeMatcher } from "./glob";

const files: Record<string, { path: string; extension: string; isBackingNote: boolean }> = {
	Mars: { path: "Planets/Mars.md", extension: "md", isBackingNote: false },
	Missions: { path: "Missions/Missions.md", extension: "md", isBackingNote: true },
	"photo.png": { path: "Media/photo.png", extension: "png", isBackingNote: false },
	"clip.3gp": { path: "Media/clip.3gp", extension: "3gp", isBackingNote: false },
	"paper.pdf": { path: "Docs/paper.pdf", extension: "pdf", isBackingNote: false },
	"Board.canvas": { path: "Board.canvas", extension: "canvas", isBackingNote: false },
	"Table.base": { path: "Table.base", extension: "base", isBackingNote: false },
	"data.bin": { path: "data.bin", extension: "bin", isBackingNote: false },
};

const ctx: LinkContext = {
	resolve: (p) => files[p] ?? null,
	hasHeading: (sub) => sub === "#Intro",
};

const link = (l: string, displayText?: string): RawLink => ({ link: l, displayText, line: 3 });
const kind = (l: string) => classifyLink(link(l), ctx).kind;

test("internal notes and Folder Notes", () => {
	assert.equal(kind("Mars"), "note");
	assert.equal(kind("Mars#Section"), "note");
	assert.equal(kind("Missions"), "folderNote");
});

test("external links", () => {
	assert.equal(kind("https://example.com"), "external");
	assert.equal(kind("mailto:a@b.c"), "external");
});

test("heading link in the same note", () => {
	assert.equal(kind("#Intro"), "heading");
	assert.equal(kind("#Missing"), "brokenOther");
});

test("media, document and unrecognized files", () => {
	assert.equal(kind("photo.png"), "media");
	assert.equal(kind("clip.3gp"), "media");
	assert.equal(kind("paper.pdf"), "document");
	assert.equal(kind("data.bin"), "unknown");
});

test("broken links: a missing note offers creation, other files warn", () => {
	assert.equal(kind("Nowhere"), "brokenNote");
	assert.equal(kind("Notes v1.2"), "brokenNote");
	assert.equal(kind("missing.png"), "brokenOther");
	assert.equal(kind("missing.pdf"), "brokenOther");
	assert.equal(kind("missing.canvas"), "brokenOther");
	assert.equal(kind("missing.base"), "brokenOther");
});

test("a title with a colon is not an external link", () => {
	assert.equal(kind("Re: plan"), "brokenNote");
});

test("later duplicates are dropped, the first stays in place; excluded targets are dropped", () => {
	const raws = [link("Mars"), link("photo.png"), link("Mars", "alias"), link("photo.png")];
	const all = buildOutgoing(raws, ctx, createExcludeMatcher([]));
	assert.deepEqual(all.map((l) => l.label), ["Mars", "photo.png"]);
	const filtered = buildOutgoing(raws, ctx, createExcludeMatcher(["Media/**"]));
	assert.deepEqual(filtered.map((l) => l.kind), ["note"]);
});

test("a different heading or block of the same note is a different target", () => {
	const all = buildOutgoing([link("Mars"), link("Mars#Moons"), link("Mars#Moons")], ctx, createExcludeMatcher([]));
	assert.deepEqual(all.map((l) => l.link), ["Mars", "Mars#Moons"]);
});

test("external links dedupe by URL and broken links by text", () => {
	const raws = [link("https://a.io"), link("https://a.io", "again"), link("Nowhere"), link("Nowhere"), link("Else")];
	const all = buildOutgoing(raws, ctx, createExcludeMatcher([]));
	assert.deepEqual(all.map((l) => l.link), ["https://a.io", "Nowhere", "Else"]);
});

test("canvas and base files have their own kinds", () => {
	assert.equal(kind("Board.canvas"), "canvas");
	assert.equal(kind("Table.base"), "base");
});

test("display text wins as the label, positions are kept", () => {
	const result = classifyLink(link("Mars", "the red planet"), ctx);
	assert.equal(result.label, "the red planet");
	assert.equal(result.line, 3);
});

test("heading lookup is lenient about case and punctuation", () => {
	assert.equal(headingExists("#getting started!", ["Getting Started"]), true);
	assert.equal(headingExists("#Parent#Child", ["Child"]), true);
	assert.equal(headingExists("#^abc123", []), true);
	assert.equal(headingExists("#Nope", ["Intro"]), false);
});

test("stripEmbedSize removes image dimensions and preserves titles", () => {
	assert.equal(stripEmbedSize(undefined), undefined);
	assert.equal(stripEmbedSize(""), undefined);
	assert.equal(stripEmbedSize("300"), undefined);
	assert.equal(stripEmbedSize("300x200"), undefined);
	assert.equal(stripEmbedSize(" | 300 "), undefined);
	assert.equal(stripEmbedSize("Cover|300"), "Cover");
	assert.equal(stripEmbedSize("Cover | 300x200"), "Cover");
	assert.equal(stripEmbedSize("Cover"), "Cover");
	assert.equal(stripEmbedSize("2024-11-28"), "2024-11-28");
	assert.equal(classifyLink(link("photo.png", stripEmbedSize("300")), ctx).label, "photo.png");
	assert.equal(classifyLink(link("photo.png", stripEmbedSize("Cover|300x200")), ctx).label, "Cover");
});
