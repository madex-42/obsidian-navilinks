/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeVault } from "./testing/fakeVault";
import {
	canExpandUpward,
	folderAncestors,
	isCurrentNoteInactive,
	listFolderEntries,
	siblingsOf,
	sortEntries,
} from "./siblings";
import { entryOfPath } from "./folderNote";
import { createExcludeMatcher } from "./glob";
import { ROOT } from "./vaultAdapter";

const none = createExcludeMatcher([]);

const vault = new FakeVault([
	"Planets/Mars.md",
	"Planets/Venus.md",
	"Planets/Moons/",
	"Planets/Moons/Phobos.md",
	"Planets/Rovers/",
	"Planets/Rovers/Rovers.md",
	"Missions/Missions.md",
	"Missions/Apollo.md",
	"Missions/Inner/",
	"Missions/Inner/Inner.md",
	"Missions/Sub/",
	"Missions/Sub/x.md",
	"Home.md",
]);

test("siblings exclude the current note and use the tier order", () => {
	const list = siblingsOf(vault, entryOfPath(vault, "Planets/Mars.md"), none);
	assert.deepEqual(
		list.map((e) => `${e.kind}:${e.name}`),
		["folderNote:Rovers", "folder:Moons", "note:Venus"],
	);
});

test("a Folder Note sits at its parent level, beside other folders and notes", () => {
	const list = siblingsOf(vault, entryOfPath(vault, "Missions/Missions.md"), none);
	assert.deepEqual(list.map((e) => e.name), ["Planets", "Home"]);
});

test("siblings of a vault-root note are the top-level entries", () => {
	const list = siblingsOf(vault, entryOfPath(vault, "Home.md"), none);
	assert.deepEqual(list.map((e) => e.name), ["Missions", "Planets"]);
});

test("a folder without children has an empty list", () => {
	const v = new FakeVault(["Empty/"]);
	assert.deepEqual(listFolderEntries(v, "Empty", none), []);
});

test("excluded siblings are filtered", () => {
	const list = siblingsOf(vault, entryOfPath(vault, "Planets/Mars.md"), createExcludeMatcher(["Planets/Moons"]));
	assert.deepEqual(list.map((e) => e.name), ["Rovers", "Venus"]);
});

test("listFolderEntries includes all entries in standard tiers without hiding current note", () => {
	const list = listFolderEntries(vault, "Planets", none);
	assert.deepEqual(
		list.map((e) => `${e.kind}:${e.name}`),
		["folderNote:Rovers", "folder:Moons", "note:Mars", "note:Venus"],
	);
});

test("listFolderEntries for a Folder Note excludes its backing note", () => {
	const list = listFolderEntries(vault, "Missions", none);
	assert.deepEqual(
		list.map((e) => `${e.kind}:${e.name}`),
		["folderNote:Inner", "folder:Sub", "note:Apollo"],
	);
});

test("listFolderEntries for root lists top-level entries", () => {
	const list = listFolderEntries(vault, ROOT, none);
	assert.deepEqual(
		list.map((e) => `${e.kind}:${e.name}`),
		["folderNote:Missions", "folder:Planets", "note:Home"],
	);
});

test("canExpandUpward is true for any subfolder and false for root", () => {
	assert.equal(canExpandUpward("Planets"), true);
	assert.equal(canExpandUpward("Planets/Moons"), true);
	assert.equal(canExpandUpward(ROOT), false);
	assert.equal(canExpandUpward(""), false);
});

test("folderAncestors walks upward to root", () => {
	assert.deepEqual(folderAncestors("Planets/Moons/Phobos.md"), ["Planets/Moons", "Planets", ROOT]);
	assert.deepEqual(folderAncestors("Planets/Mars.md"), ["Planets", ROOT]);
	assert.deepEqual(folderAncestors("Home.md"), [ROOT]);
});

test("isCurrentNoteInactive is true only when at vault root with no siblings", () => {
	const loneVault = new FakeVault(["LoneRoot.md", "Sub/Only.md"]);
	// Only.md is alone in Sub, but can expand upward to vault root: active!
	assert.equal(isCurrentNoteInactive(loneVault, entryOfPath(loneVault, "Sub/Only.md"), none), false);

	const rootSoloVault = new FakeVault(["LoneRoot.md"]);
	// LoneRoot.md is alone at vault root: inactive!
	assert.equal(isCurrentNoteInactive(rootSoloVault, entryOfPath(rootSoloVault, "LoneRoot.md"), none), true);

	// Home.md has siblings Missions and Planets: active!
	assert.equal(isCurrentNoteInactive(vault, entryOfPath(vault, "Home.md"), none), false);
});

test("listFolderEntries omits media and documents when includeMedia is false and keeps them by default", () => {
	const mixed = new FakeVault([
		"Mix/Sub/",
		"Mix/Note.md",
		"Mix/Board.canvas",
		"Mix/Table.base",
		"Mix/pic.png",
		"Mix/doc.pdf",
	]);
	assert.deepEqual(
		listFolderEntries(mixed, "Mix", none).map((e) => e.name),
		["Sub", "Note", "Board", "doc", "pic", "Table"],
	);
	assert.deepEqual(
		listFolderEntries(mixed, "Mix", none, false).map((e) => e.name),
		["Sub", "Note", "Board", "Table"],
	);
});

test("sortEntries orders tiers: Folder Notes, then Folders, then Notes, then Files", () => {
	const emptyVault = new FakeVault([]);
	const sorted = sortEntries(emptyVault, [
		{ kind: "file", path: "pic.png", name: "pic" },
		{ kind: "note", path: "Zed.md", name: "Zed" },
		{ kind: "folder", path: "Alpha", name: "Alpha" },
		{ kind: "folderNote", path: "Mars", name: "Mars" },
	]);
	assert.deepEqual(
		sorted.map((e) => e.name),
		["Mars", "Alpha", "Zed", "pic"],
	);
});

test("sortEntries orders alphabetically within a tier, case-insensitively", () => {
	const emptyVault = new FakeVault([]);
	const sorted = sortEntries(emptyVault, [
		{ kind: "note", path: "beta.md", name: "beta" },
		{ kind: "note", path: "Alpha.md", name: "Alpha" },
	]);
	assert.deepEqual(
		sorted.map((e) => e.name),
		["Alpha", "beta"],
	);
});
