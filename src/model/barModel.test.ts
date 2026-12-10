/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../types";
import { createUpwardNavigation, resolveBarModel } from "./barModel";
import { createExcludeMatcher } from "./glob";
import { FakeVault } from "./testing/fakeVault";

test("resolveBarModel returns null when disabled, excluded, or unsupported", () => {
	const vault = new FakeVault(["Notes/a.md", "Archive/b.md", "file.unknown"]);
	const excluded = createExcludeMatcher(["Archive/**"]);
	let loaded = false;
	const internalOutgoingLinks = () => {
		loaded = true;
		return [];
	};

	assert.equal(
		resolveBarModel({
			file: { path: "Notes/a.md", extension: "md" },
			isPhone: false,
			settings: { ...DEFAULT_SETTINGS, barMode: "off" },
			vault,
			excluded,
			extraBacklinkSteps: 0,
			internalOutgoingLinks,
		}),
		null,
	);

	assert.equal(
		resolveBarModel({
			file: { path: "Notes/a.md", extension: "md" },
			isPhone: true,
			settings: { ...DEFAULT_SETTINGS, mobileBarEnabled: false },
			vault,
			excluded,
			extraBacklinkSteps: 0,
			internalOutgoingLinks,
		}),
		null,
	);

	assert.equal(
		resolveBarModel({
			file: { path: "Archive/b.md", extension: "md" },
			isPhone: false,
			settings: DEFAULT_SETTINGS,
			vault,
			excluded,
			extraBacklinkSteps: 0,
			internalOutgoingLinks,
		}),
		null,
	);

	assert.equal(
		resolveBarModel({
			file: { path: "file.unknown", extension: "unknown" },
			isPhone: false,
			settings: DEFAULT_SETTINGS,
			vault,
			excluded,
			extraBacklinkSteps: 0,
			internalOutgoingLinks,
		}),
		null,
	);

	assert.equal(loaded, false);
});

test("resolveBarModel computes mountMode, backlink lookahead, and skips outgoing links for files", () => {
	const vault = new FakeVault(
		["a.md", "b.md", "c.md", "d.md", "img.png"],
		{ "a.md": ["b.md"], "b.md": ["c.md"], "c.md": ["d.md"] },
	);
	const excluded = () => false;

	const desktop = resolveBarModel({
		file: { path: "d.md", extension: "md" },
		isPhone: false,
		settings: { ...DEFAULT_SETTINGS, barMode: "add", maxBacklinkDepth: 2 },
		vault,
		excluded,
		extraBacklinkSteps: 0,
		internalOutgoingLinks: () => [{ kind: "note", link: "x", label: "x", line: 0 }],
	});

	assert.ok(desktop);
	assert.equal(desktop.mountMode, "add");
	assert.equal(desktop.chain.length, 2);
	assert.equal(desktop.hasEarlierBacklinks, true);
	assert.equal(desktop.links.length, 1);

	const expanded = resolveBarModel({
		file: { path: "d.md", extension: "md" },
		isPhone: true,
		settings: { ...DEFAULT_SETTINGS, maxBacklinkDepth: 2 },
		vault,
		excluded,
		extraBacklinkSteps: 1,
		internalOutgoingLinks: () => [],
	});

	assert.ok(expanded);
	assert.equal(expanded.mountMode, "phone");
	assert.equal(expanded.chain.length, 3);
	assert.equal(expanded.hasEarlierBacklinks, false);

	let fileLinksCalled = false;
	const imageModel = resolveBarModel({
		file: { path: "img.png", extension: "png" },
		isPhone: false,
		settings: DEFAULT_SETTINGS,
		vault,
		excluded,
		extraBacklinkSteps: 0,
		internalOutgoingLinks: () => {
			fileLinksCalled = true;
			return [];
		},
	});

	assert.ok(imageModel);
	assert.equal(fileLinksCalled, false);
	assert.deepEqual(imageModel.links, []);
});

test("createUpwardNavigation expands to parent and auto-expands ancestors other than nextRoot", () => {
	const vault = new FakeVault(["A/B/C/note.md"]);
	const upward = createUpwardNavigation(vault, "A/B/C/note.md");
	assert.equal(upward.canExpand("A/B/C"), true);
	assert.deepEqual(upward.expand("A/B/C"), {
		nextRoot: "A/B",
		autoExpand: ["A/B/C", "A", "/"],
	});
	assert.equal(upward.canExpand("/"), false);
});

test("createUpwardNavigation expandAll jumps directly to vault root with all ancestors", () => {
	const multiLevelVault = new FakeVault(["A/B/C/note.md"]);
	const multiUpward = createUpwardNavigation(multiLevelVault, "A/B/C/note.md");
	assert.deepEqual(multiUpward.expandAll(), {
		nextRoot: "/",
		autoExpand: ["A/B/C", "A/B", "A"],
	});

	const singleLevelVault = new FakeVault(["Missions/Curiosity.md"]);
	const singleUpward = createUpwardNavigation(singleLevelVault, "Missions/Curiosity.md");
	assert.deepEqual(singleUpward.expandAll(), {
		nextRoot: "/",
		autoExpand: ["Missions"],
	});
});

test("createUpwardNavigation resolves viewed folderEntry for plain folders and Folder Notes", () => {
	const vault = new FakeVault(
		[
			"Missions/Missions.md",
			"Missions/Mission Inner/test mission note.md",
			"Planets/index.md",
			"Planets/Mars.md",
		],
		{},
		["index"],
	);
	const missionsUpward = createUpwardNavigation(vault, "Missions/Mission Inner/test mission note.md");
	assert.deepEqual(missionsUpward.folderEntry("Missions/Mission Inner"), {
		kind: "folder",
		path: "Missions/Mission Inner",
		name: "Mission Inner",
	});
	assert.deepEqual(missionsUpward.folderEntry("Missions"), {
		kind: "folderNote",
		path: "Missions",
		name: "Missions",
	});

	const planetsUpward = createUpwardNavigation(vault, "Planets/Mars.md");
	assert.deepEqual(planetsUpward.folderEntry("Planets"), {
		kind: "folderNote",
		path: "Planets",
		name: "Planets",
	});
});

test("resolveBarModel sets hasEarlierBacklinks accurately for cyclic links", () => {
	const excluded = () => false;

	const vaultRootLoop = new FakeVault(["A.md", "B.md"], { "A.md": ["B.md"], "B.md": ["A.md"] });
	const rootModel = resolveBarModel({
		file: { path: "A.md", extension: "md" },
		isPhone: false,
		settings: { ...DEFAULT_SETTINGS, maxBacklinkDepth: 2 },
		vault: vaultRootLoop,
		excluded,
		extraBacklinkSteps: 0,
		internalOutgoingLinks: () => [],
	});
	assert.ok(rootModel);
	assert.deepEqual(rootModel.chain.map((s) => s.selected.name), ["B", "A"]);
	assert.equal(rootModel.hasEarlierBacklinks, false);

	const folderLoop = new FakeVault(["FolderA/A.md", "B.md"], {
		"FolderA/A.md": ["B.md"],
		"B.md": ["FolderA/A.md"],
	});
	const folderModel = resolveBarModel({
		file: { path: "FolderA/A.md", extension: "md" },
		isPhone: false,
		settings: { ...DEFAULT_SETTINGS, maxBacklinkDepth: 2 },
		vault: folderLoop,
		excluded,
		extraBacklinkSteps: 0,
		internalOutgoingLinks: () => [],
	});
	assert.ok(folderModel);
	assert.deepEqual(folderModel.chain.map((s) => s.selected.name), ["B", "A"]);
	assert.equal(folderModel.hasEarlierBacklinks, true);
});
