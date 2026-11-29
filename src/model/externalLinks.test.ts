/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { extractExternalLinks, mergeByLine } from "./externalLinks";

test("markdown links and autolinks are found with text and line", () => {
	const links = extractExternalLinks("intro\n[Site](https://example.com) and <https://auto.dev>\n[Mail](mailto:a@b.c)");
	assert.deepEqual(links, [
		{ link: "https://example.com", displayText: "Site", line: 1, col: 0 },
		{ link: "https://auto.dev", line: 1, col: 32 },
		{ link: "mailto:a@b.c", displayText: "Mail", line: 2, col: 0 },
	]);
});

test("a link without text has no display text and a title is dropped", () => {
	const links = extractExternalLinks('[](https://a.io "Title")');
	assert.deepEqual(links, [{ link: "https://a.io", displayText: undefined, line: 0, col: 0 }]);
});

test("bare URLs are not listed", () => {
	assert.deepEqual(extractExternalLinks("see https://example.com now"), []);
});

test("external image embeds are listed", () => {
	assert.deepEqual(extractExternalLinks("![pic](https://example.com/a.png)"), [
		{ link: "https://example.com/a.png", displayText: "pic", line: 0, col: 0 },
	]);
});

test("external image embeds strip size suffixes while keeping titles and non-embed numeric links", () => {
	assert.deepEqual(extractExternalLinks("![300](https://example.com/a.png)"), [
		{ link: "https://example.com/a.png", displayText: undefined, line: 0, col: 0 },
	]);
	assert.deepEqual(extractExternalLinks("![pic|300x200](https://example.com/a.png)"), [
		{ link: "https://example.com/a.png", displayText: "pic", line: 0, col: 0 },
	]);
	assert.deepEqual(extractExternalLinks("[300](https://example.com)"), [
		{ link: "https://example.com", displayText: "300", line: 0, col: 0 },
	]);
});

test("internal markdown links are not listed", () => {
	assert.deepEqual(extractExternalLinks("[Note](Note.md) [x](#heading)"), []);
});

test("code blocks and inline code are ignored", () => {
	const text = "```\n[A](https://a.io)\n```\n`[B](https://b.io)` [C](https://c.io)\n~~~\n[D](https://d.io)\n~~~";
	assert.deepEqual(
		extractExternalLinks(text).map((l) => l.link),
		["https://c.io"],
	);
});

test("mergeByLine orders by line, then column, then list order", () => {
	const merged = mergeByLine([{ line: 0, id: "a" }, { line: 2, col: 5, id: "b" }], [{ line: 1, id: "c" }, { line: 2, col: 1, id: "d" }]);
	assert.deepEqual(
		merged.map((m) => m.id),
		["a", "c", "d", "b"],
	);
});

