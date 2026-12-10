/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeVault } from "./testing/fakeVault";
import { strategy as releasedStrategy } from "../parentChainStrategy/strategy";
import { listFolderEntries, siblingsOf } from "./siblings";
import { entryOfPath, isBacklinkListedFile } from "./folderNote";
import { isBacklinkFileKind } from "./fileTypes";
import { createExcludeMatcher, ExcludeMatcher } from "./glob";
import { VaultView } from "./vaultAdapter";
import { Entry } from "../types";

const none = createExcludeMatcher([]);
const entriesFor = (vault: VaultView, item: Entry, excluded: ExcludeMatcher, includeMedia = false) =>
	releasedStrategy.rankCandidates(vault, item, excluded, includeMedia).map((c) => c.entry);

const vault = new FakeVault(
	["Docs/Zed.md", "Docs/Board.canvas", "Docs/pic.png", "Docs/data.json", "Docs/Table.base", "A.md"],
	{ "A.md": ["Docs/pic.png"] },
);

test("files Obsidian opens are listed after notes; other types are not", () => {
	const names = listFolderEntries(vault, "Docs", none).map((e) => e.name);
	assert.deepEqual(names, ["Zed", "Board", "pic", "Table"]);
});

test("a file entry has the file kind, siblings include other files", () => {
	const pic = entryOfPath(vault, "Docs/pic.png");
	assert.equal(pic.kind, "file");
	assert.deepEqual(
		siblingsOf(vault, pic, none).map((e) => e.name),
		["Zed", "Board", "Table"],
	);
});

test("notes that embed a file are its backlinks and outrank the holding folder", () => {
	const pic = entryOfPath(vault, "Docs/pic.png");
	assert.deepEqual(
		entriesFor(vault, pic, none).map((e) => e.name),
		["A", "Docs"],
	);
});

test("a canvas that links to a note is listed as a backlink and outranks the holding folder", () => {
	const canvasVault = new FakeVault(
		["Docs/Zed.md", "Docs/Board.canvas"],
		{ "Docs/Board.canvas": ["Docs/Zed.md"] },
	);
	const zed = entryOfPath(canvasVault, "Docs/Zed.md");
	const entries = entriesFor(canvasVault, zed, none);
	assert.deepEqual(
		entries.map((e) => e.name),
		["Board", "Docs"],
	);
	assert.equal(entries[0].kind, "file");
});

test("media and document backlink sources are hidden by default and shown when includeMedia is true", () => {
	const mediaVault = new FakeVault(
		["Docs/Zed.md", "Docs/Board.canvas", "Docs/Table.base", "Docs/pic.png", "Docs/spec.pdf"],
		{
			"Docs/Board.canvas": ["Docs/Zed.md"],
			"Docs/Table.base": ["Docs/Zed.md"],
			"Docs/pic.png": ["Docs/Zed.md"],
			"Docs/spec.pdf": ["Docs/Zed.md"],
		},
	);
	const zed = entryOfPath(mediaVault, "Docs/Zed.md");
	assert.deepEqual(
		entriesFor(mediaVault, zed, none, false).map((e) => e.name),
		["Board", "Table", "Docs"],
	);
	assert.deepEqual(
		entriesFor(mediaVault, zed, none, true).map((e) => e.name),
		["Board", "pic", "spec", "Table", "Docs"],
	);
});

test("isBacklinkFileKind and isBacklinkListedFile allow only canvas and base among non-note files", () => {
	assert.equal(isBacklinkFileKind("canvas"), true);
	assert.equal(isBacklinkFileKind("base"), true);
	assert.equal(isBacklinkFileKind("image"), false);
	assert.equal(isBacklinkFileKind("audio"), false);
	assert.equal(isBacklinkFileKind("video"), false);
	assert.equal(isBacklinkFileKind("pdf"), false);
	assert.equal(isBacklinkFileKind(null), false);

	const backlinkVault = new FakeVault([
		"A.md",
		"Board.canvas",
		"Table.base",
		"pic.png",
		"doc.pdf",
		"clip.mp3",
		"data.json",
	]);
	assert.equal(isBacklinkListedFile(backlinkVault, "Board.canvas"), true);
	assert.equal(isBacklinkListedFile(backlinkVault, "Table.base"), true);
	assert.equal(isBacklinkListedFile(backlinkVault, "pic.png"), false);
	assert.equal(isBacklinkListedFile(backlinkVault, "doc.pdf"), false);
	assert.equal(isBacklinkListedFile(backlinkVault, "clip.mp3"), false);
	assert.equal(isBacklinkListedFile(backlinkVault, "data.json"), false);
	assert.equal(isBacklinkListedFile(backlinkVault, "A.md"), false);
});
