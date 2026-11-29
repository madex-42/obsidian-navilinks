/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeVault } from "./testing/fakeVault";
import {
	entryOfPath,
	folderNotePath,
	holdingFolder,
	isBackingNote,
	isFolderNote,
	noteOfEntry,
} from "./folderNote";

const vault = new FakeVault([
	"Home.md",
	"Planets/",
	"Planets/Index.md",
	"Planets/Mars.md",
	"Mars.md",
	"Mars/",
	"Mars/Notes.md",
	"Missions/",
	"Missions/Missions.md",
	"Missions/Inner/",
	"Missions/Inner/test.md",
	"Empty/",
	"Deep/",
	"Deep/Sub/",
	"Deep/Sub/Found.md",
]);

test("a folder with a same-named note directly inside is a Folder Note", () => {
	assert.equal(isFolderNote(vault, "Missions"), true);
	assert.equal(isBackingNote(vault, "Missions/Missions.md"), true);
});

test("a note beside a same-named folder is not a Folder Note", () => {
	assert.equal(isFolderNote(vault, "Mars"), false);
	assert.equal(isBackingNote(vault, "Mars.md"), false);
});

test("entryOfPath maps a backing note to the Folder Note entry", () => {
	const entry = entryOfPath(vault, "Missions/Missions.md");
	assert.deepEqual(entry, { kind: "folderNote", path: "Missions", name: "Missions" });
	assert.equal(entryOfPath(vault, "Planets/Mars.md").kind, "note");
	assert.equal(entryOfPath(vault, "Planets").kind, "folder");
});

test("noteOfEntry opens the backing note of a Folder Note and nothing for a plain Folder", () => {
	assert.equal(noteOfEntry(vault, entryOfPath(vault, "Missions")), "Missions/Missions.md");
	assert.equal(noteOfEntry(vault, entryOfPath(vault, "Planets")), null);
});

test("configured names make a folder a Folder Note, in any case", () => {
	const v = new FakeVault(["A/Index.md", "B/index.md", "C/Other.md", "D/README.md"], {}, ["index", "readme.md"]);
	assert.equal(entryOfPath(v, "A").kind, "folderNote");
	assert.equal(entryOfPath(v, "A/Index.md").path, "A");
	assert.equal(entryOfPath(v, "B").kind, "folderNote");
	assert.equal(entryOfPath(v, "C").kind, "folder");
	assert.equal(entryOfPath(v, "D").kind, "folderNote");
});

test("a Folder Note backed by a configured name takes the folder name as its entry name", () => {
	const v = new FakeVault(["Planets/index.md"], {}, ["index"]);
	assert.equal(entryOfPath(v, "Planets/index.md").name, "Planets");
});

test("without configured names only the same-named note counts", () => {
	const v = new FakeVault(["A/Index.md"], {}, []);
	assert.equal(entryOfPath(v, "A").kind, "folder");
});

test("the note named like the folder wins over a configured name", () => {
	const v = new FakeVault(["Mars/index.md", "Mars/Mars.md"], {}, ["index"]);
	assert.equal(folderNotePath(v, "Mars"), "Mars/Mars.md");
	assert.equal(isBackingNote(v, "Mars/index.md"), false);
});

test("holdingFolder skips the vault root and uses the parent of a folder entity", () => {
	assert.equal(holdingFolder(vault, entryOfPath(vault, "Home.md")), null);
	assert.equal(holdingFolder(vault, entryOfPath(vault, "Planets")), null);
	assert.equal(holdingFolder(vault, entryOfPath(vault, "Planets/Mars.md"))?.path, "Planets");
	assert.equal(holdingFolder(vault, entryOfPath(vault, "Missions/Inner"))?.path, "Missions");
	assert.equal(holdingFolder(vault, entryOfPath(vault, "Missions/Inner"))?.kind, "folderNote");
});
