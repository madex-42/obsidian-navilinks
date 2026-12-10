/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeVault } from "./testing/fakeVault";
import { strategy as releasedStrategy } from "../parentChainStrategy/strategy";
import { entryOfPath } from "./folderNote";
import { createExcludeMatcher, ExcludeMatcher } from "./glob";
import { eligibleTopicParentEntries } from "./linkCandidates";
import { VaultView } from "./vaultAdapter";
import { Entry } from "../types";

const none = createExcludeMatcher([]);
const names = (entries: Entry[]) => entries.map((e) => e.name);
const entriesFor = (vault: VaultView, item: Entry, excluded: ExcludeMatcher, includeMedia = false) =>
	releasedStrategy.rankCandidates(vault, item, excluded, includeMedia).map((c) => c.entry);
const buildChain = (vault: VaultView, current: Entry, maxDepth: number, excluded: ExcludeMatcher, includeMedia = false) =>
	releasedStrategy.buildChain(vault, current, maxDepth, excluded, includeMedia);

test("two levels: backlinks of the current note, then of the selected one", () => {
	const vault = new FakeVault(["A.md", "B.md", "C.md"], { "A.md": ["B.md"], "B.md": ["C.md"] });
	const chain = buildChain(vault, entryOfPath(vault, "C.md"), 5, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["B", "A"]);
});

test("a note in a folder without backlinks still lists its folder, selected", () => {
	const vault = new FakeVault(["Planets/Mars.md"]);
	const chain = buildChain(vault, entryOfPath(vault, "Planets/Mars.md"), 2, none);
	assert.equal(chain.length, 1);
	assert.equal(chain[0].selected.name, "Planets");
	assert.equal(chain[0].selected.kind, "folder");
});

test("a note at the vault root without backlinks has no chain", () => {
	const vault = new FakeVault(["Home.md"]);
	assert.deepEqual(buildChain(vault, entryOfPath(vault, "Home.md"), 2, none), []);
});

test("a nested folder walks up the folder path and ends at a top-level folder", () => {
	const vault = new FakeVault(["Missions/Missions.md", "Missions/Inner/test.md"]);
	const chain = buildChain(vault, entryOfPath(vault, "Missions/Inner/test.md"), 5, none);
	assert.deepEqual(chain.map((s) => s.selected.path), ["Missions/Inner", "Missions"]);
	assert.equal(chain[1].selected.kind, "folderNote");
});

test("a mutual loop at vault root shows the current note once and ends when no unselected entries remain", () => {
	const vault = new FakeVault(["A.md", "B.md"], { "A.md": ["B.md"], "B.md": ["A.md"] });
	const chain = buildChain(vault, entryOfPath(vault, "A.md"), 5, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["B", "A"]);
});

test("a mutual loop escapes via the next unselected entry and promotes it to the first row", () => {
	const vault = new FakeVault(
		["FolderA/A.md", "B.md", "C.md", "D.md"],
		{
			"B.md": ["FolderA/A.md"],
			"C.md": ["FolderA/A.md"],
			"FolderA/A.md": ["B.md"],
			"D.md": ["C.md"],
		},
		[],
		{
			parentRules: ["#moc"],
			tags: { "B.md": ["moc"] },
		},
	);
	const chain = buildChain(vault, entryOfPath(vault, "FolderA/A.md"), 5, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["B", "A", "C", "D"]);
	assert.deepEqual(names(chain[2].list), ["C", "B", "FolderA"]);
	assert.deepEqual(names(chain[2].rest), ["B", "FolderA"]);
});

test("a mutual loop escapes via the current note's holding folder when no other backlinks exist", () => {
	const vault = new FakeVault(["Parent/FolderA/A.md", "B.md"], {
		"B.md": ["Parent/FolderA/A.md"],
		"Parent/FolderA/A.md": ["B.md"],
	});
	const chain = buildChain(vault, entryOfPath(vault, "Parent/FolderA/A.md"), 5, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["B", "A", "FolderA", "Parent"]);
});

test("a non-current cycle escapes via the next unselected entry", () => {
	const vault = new FakeVault(["A.md", "B.md", "FolderD/D.md"], {
		"B.md": ["A.md", "FolderD/D.md"],
		"FolderD/D.md": ["B.md"],
	});
	const chain = buildChain(vault, entryOfPath(vault, "A.md"), 5, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["B", "D", "FolderD"]);
	assert.deepEqual(names(chain[2].list), ["FolderD", "B"]);
	assert.deepEqual(names(chain[2].rest), ["B"]);
});

test("the maximum depth caps the chain", () => {
	const vault = new FakeVault(["A.md", "B.md", "C.md", "D.md"], {
		"A.md": ["B.md"],
		"B.md": ["C.md"],
		"C.md": ["D.md"],
	});
	assert.equal(buildChain(vault, entryOfPath(vault, "D.md"), 2, none).length, 2);
});

test("a backlink that is a Folder Note sorts ahead of the plain holding folder", () => {
	const vault = new FakeVault(["Planets/Mars.md", "Missions/Missions.md"], {
		"Missions/Missions.md": ["Planets/Mars.md"],
	});
	const list = entriesFor(vault, entryOfPath(vault, "Planets/Mars.md"), none);
	assert.deepEqual(names(list), ["Missions", "Planets"]);
});

test("the list shown on open leaves out the selected item", () => {
	const vault = new FakeVault(["Missions/Planets/Mars.md", "Missions/Missions.md", "Other.md"], {
		"Missions/Missions.md": ["Missions/Planets/Mars.md"],
		"Other.md": ["Missions/Planets/Mars.md"],
	});
	const [step] = buildChain(vault, entryOfPath(vault, "Missions/Planets/Mars.md"), 1, none);
	assert.equal(step.selected.name, "Missions");
	assert.deepEqual(names(step.rest), ["Other", "Planets"]);
});

test("direct backlink note outranks non-linking marked-parent holding Folder Note and selects it", () => {
	const vault = new FakeVault(
		["Home/Home.md", "Home/Mars.md", "Alpha.md", "Ref1.md", "Ref2.md"],
		{
			"Alpha.md": ["Home/Mars.md"],
			"Ref1.md": ["Alpha.md"],
			"Ref2.md": ["Alpha.md"],
		},
		[],
		{ parentRules: ["home"] },
	);
	const chain = buildChain(vault, entryOfPath(vault, "Home/Mars.md"), 2, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["Alpha", "Ref1"]);
	assert.deepEqual(names(chain[0].rest), ["Home"]);
});

test("a lone selected item leaves an empty rest", () => {
	const vault = new FakeVault(["Planets/Mars.md"]);
	const [step] = buildChain(vault, entryOfPath(vault, "Planets/Mars.md"), 1, none);
	assert.deepEqual(step.rest, []);
});

test("excluded paths are filtered out of lists", () => {
	const vault = new FakeVault(["Archive/Old.md", "New.md", "Target.md"], {
		"Archive/Old.md": ["Target.md"],
		"New.md": ["Target.md"],
	});
	const list = entriesFor(vault, entryOfPath(vault, "Target.md"), createExcludeMatcher(["Archive/**"]));
	assert.deepEqual(names(list), ["New"]);
});

test("backlinks are unique and a self link is ignored", () => {
	const vault = new FakeVault(["A.md", "B.md"], { "A.md": ["B.md", "B.md", "A.md"] });
	assert.deepEqual(names(entriesFor(vault, entryOfPath(vault, "B.md"), none)), ["A"]);
	assert.deepEqual(entriesFor(vault, entryOfPath(vault, "A.md"), none), []);
});

test("chain walks upward through one-way explicit parent properties", () => {
	const vault = new FakeVault(
		["Root.md", "Area.md", "Project.md", "Task.md"],
		{},
		[],
		{
			parentProperties: {
				"Task.md": [{ property: "up", path: "Project.md" }],
				"Project.md": [{ property: "parent", path: "Area.md" }],
				"Area.md": [{ property: "parent", path: "Root.md" }],
			},
		},
	);
	const chain = buildChain(vault, entryOfPath(vault, "Task.md"), 4, none);
	assert.deepEqual(
		chain.map((s) => s.selected.name),
		["Project", "Area", "Root"],
	);
});

test("chain walks through one-way explicit parent into normal backlink grandparent", () => {
	const vault = new FakeVault(
		["Home.md", "Topic.md", "Leaf.md"],
		{ "Home.md": ["Topic.md"] },
		[],
		{
			parentProperties: {
				"Leaf.md": [{ property: "parent", path: "Topic.md" }],
			},
		},
	);
	const chain = buildChain(vault, entryOfPath(vault, "Leaf.md"), 3, none);
	assert.deepEqual(
		chain.map((s) => s.selected.name),
		["Topic", "Home"],
	);
});

test("excluded and self explicit parent targets are ignored", () => {
	const vault = new FakeVault(
		["Archive/Hidden.md", "Leaf.md", "Other.md"],
		{ "Other.md": ["Leaf.md"] },
		[],
		{
			parentProperties: {
				"Leaf.md": [
					{ property: "parent", path: "Leaf.md" },
					{ property: "parent", path: "Archive/Hidden.md" },
				],
			},
		},
	);
	const list = entriesFor(vault, entryOfPath(vault, "Leaf.md"), createExcludeMatcher(["Archive/**"]));
	assert.deepEqual(names(list), ["Other"]);
});

test("eligibleTopicParentEntries filters self-links, excluded paths, media, and duplicates in declaration order", () => {
	const vault = new FakeVault(
		["Leaf.md", "Archive/Hidden.md", "Photo.png", "Topics/First.md", "Topics/Second.md"],
		{},
		[],
		{
			topicProperties: {
				"Leaf.md": [
					{ property: "topics", path: "Leaf.md" },
					{ property: "topics", path: "Archive/Hidden.md" },
					{ property: "topics", path: "Photo.png" },
					{ property: "topics", path: "Topics/First.md" },
					{ property: "categories", path: "Topics/First.md" },
					{ property: "categories", path: "Topics/Second.md" },
				],
			},
		},
	);
	const withoutMedia = eligibleTopicParentEntries(
		vault,
		entryOfPath(vault, "Leaf.md"),
		createExcludeMatcher(["Archive/**"]),
		false,
	);
	assert.deepEqual(
		withoutMedia.map((item) => ({ name: item.entry.name, property: item.property, order: item.order })),
		[
			{ name: "First", property: "topics", order: 0 },
			{ name: "Second", property: "categories", order: 1 },
		],
	);
	const withMedia = eligibleTopicParentEntries(
		vault,
		entryOfPath(vault, "Leaf.md"),
		createExcludeMatcher(["Archive/**"]),
		true,
	);
	assert.deepEqual(
		withMedia.map((item) => item.entry.name),
		["Photo", "First", "Second"],
	);
});
