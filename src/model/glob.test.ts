/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { compileGlob, createExcludeMatcher } from "./glob";

test("* matches within a single segment", () => {
	const m = createExcludeMatcher(["Notes/*.md"]);
	assert.equal(m("Notes/a.md"), true);
	assert.equal(m("Notes/sub/a.md"), false);
});

test("** matches across segments", () => {
	const m = createExcludeMatcher(["Archive/**"]);
	assert.equal(m("Archive/a.md"), true);
	assert.equal(m("Archive/deep/er/a.md"), true);
	assert.equal(m("Other/a.md"), false);
});

test("**/ prefix matches at any depth, including the root", () => {
	const m = createExcludeMatcher(["**/*.excalidraw.md"]);
	assert.equal(m("x.excalidraw.md"), true);
	assert.equal(m("a/b/x.excalidraw.md"), true);
	assert.equal(m("a/b/x.md"), false);
});

test("? matches exactly one non-separator character", () => {
	const m = createExcludeMatcher(["Day-?.md"]);
	assert.equal(m("Day-1.md"), true);
	assert.equal(m("Day-12.md"), false);
	assert.equal(m("Day-/.md"), false);
});

test("a folder pattern excludes everything inside the folder", () => {
	const m = createExcludeMatcher(["Private"]);
	assert.equal(m("Private"), true);
	assert.equal(m("Private/a.md"), true);
	assert.equal(m("Private/x/y.md"), true);
	assert.equal(m("Public/a.md"), false);
});

test("leading and trailing slashes are ignored", () => {
	const m = createExcludeMatcher(["/Private/"]);
	assert.equal(m("Private/a.md"), true);
});

test("regex metacharacters are matched literally", () => {
	const re = compileGlob("a.b+c(1).md");
	assert.ok(re);
	assert.equal(re.test("a.b+c(1).md"), true);
	assert.equal(re.test("aXb+c(1).md"), false);
});

test("empty patterns and the vault root never match", () => {
	const m = createExcludeMatcher(["", "  ", "**"]);
	assert.equal(m("/"), false);
	assert.equal(createExcludeMatcher([""])("a.md"), false);
});
