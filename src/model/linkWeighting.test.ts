/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildChain } from "./backlinkChain";
import { entryKey, entryOfPath } from "./folderNote";
import { createExcludeMatcher } from "./glob";
import { calculateLinkWeight, sortBacklinkEntries } from "./linkWeighting";
import { FakeVault } from "./testing/fakeVault";

const names = (entries: { name: string }[]) => entries.map((e) => e.name);
const none = createExcludeMatcher([]);

test("direct backlink outranks non-linking priority holding Folder Note even with 15+ backlinks", () => {
	const refs = Array.from({ length: 15 }, (_, i) => `Ref${i + 1}.md`);
	const links: Record<string, string[]> = { "Alpha.md": ["Home/Target.md"] };
	for (const ref of refs) links[ref] = ["Home/Home.md"];

	const vault = new FakeVault(["Home/Home.md", "Home/Target.md", "Alpha.md", ...refs], links, [], {
		priority: ["home"],
	});
	const home = entryOfPath(vault, "Home");
	const alpha = entryOfPath(vault, "Alpha.md");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(alpha)]),
		holdingFolderKey: entryKey(home),
	};
	assert.equal(calculateLinkWeight(vault, alpha, ctx).score, 100);
	assert.equal(calculateLinkWeight(vault, home, ctx).score, 82);
	assert.deepEqual(names(sortBacklinkEntries(vault, [home, alpha], ctx)), ["Alpha", "Home"]);
});

test("intermediate parent outranks non-holding priority Folder Note hub and preserves chain", () => {
	const refs = Array.from({ length: 15 }, (_, i) => `Ref${i + 1}.md`);
	const links: Record<string, string[]> = {
		"Home/Home.md": ["Topic.md", "Target.md"],
		"Topic.md": ["Target.md"],
	};
	for (const ref of refs) links[ref] = ["Home/Home.md"];

	const vault = new FakeVault(["Home/Home.md", "Topic.md", "Target.md", ...refs], links, [], {
		priority: ["home"],
	});
	const home = entryOfPath(vault, "Home");
	const topic = entryOfPath(vault, "Topic.md");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(home), entryKey(topic)]),
		holdingFolderKey: null,
	};

	const topicWeight = calculateLinkWeight(vault, topic, ctx);
	const homeWeight = calculateLinkWeight(vault, home, ctx);
	assert.equal(topicWeight.intermediatePeerCount, 1);
	assert.equal(topicWeight.score, 103); // 100 direct + 3 (1 backlink)
	assert.equal(homeWeight.intermediatePeerCount, 0);
	assert.equal(homeWeight.score, 152); // 100 direct + 22 folderNote + 12 (15+ backlinks) + 18 priority

	const chain = buildChain(vault, entryOfPath(vault, "Target.md"), 3, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["Topic", "Home", "Ref1"]);
});

test("intermediate parent ranks ahead of its upstream peer without overtaking unrelated priority note", () => {
	const vault = new FakeVault(
		["Atmosphere.md", "Venus.md", "Cassini-Huygens.md", "Titan.md", "Missions.md"],
		{
			"Atmosphere.md": ["Titan.md", "Venus.md"],
			"Venus.md": ["Titan.md"],
			"Titan.md": ["Venus.md"],
			"Cassini-Huygens.md": ["Titan.md"],
			"Missions.md": ["Cassini-Huygens.md"],
		},
		[],
		{
			priority: ["#moc"],
			tags: { "Cassini-Huygens.md": ["moc"] },
		},
	);
	const atmosphere = entryOfPath(vault, "Atmosphere.md");
	const venus = entryOfPath(vault, "Venus.md");
	const cassini = entryOfPath(vault, "Cassini-Huygens.md");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(atmosphere), entryKey(venus), entryKey(cassini)]),
		holdingFolderKey: null,
	};
	assert.deepEqual(names(sortBacklinkEntries(vault, [atmosphere, venus, cassini], ctx)), [
		"Cassini-Huygens",
		"Venus",
		"Atmosphere",
	]);
});

test("child and lateral cross-links do not grant intermediate-parent points over the holding Folder Note", () => {
	const vault = new FakeVault(
		[
			"Home.md",
			"Missions/Missions.md",
			"Missions/Apollo/Apollo.md",
			"Missions/Apollo/Apollo 11.md",
			"Missions/Artemis/Artemis.md",
			"Missions/Gemini.md",
			"People/Neil Armstrong.md",
			"People/Index.md",
		],
		{
			"Home.md": ["Missions/Missions.md", "Missions/Apollo/Apollo 11.md"],
			"Missions/Missions.md": [
				"Missions/Apollo/Apollo.md",
				"Missions/Apollo/Apollo 11.md",
				"Missions/Artemis/Artemis.md",
				"Missions/Gemini.md",
			],
			"Missions/Apollo/Apollo.md": [
				"Missions/Apollo/Apollo 11.md",
				"Missions/Artemis/Artemis.md",
				"Missions/Gemini.md",
				"People/Neil Armstrong.md",
			],
			"Missions/Apollo/Apollo 11.md": ["Missions/Apollo/Apollo.md", "People/Neil Armstrong.md"],
			"Missions/Artemis/Artemis.md": ["Missions/Apollo/Apollo.md"],
			"Missions/Gemini.md": ["Missions/Apollo/Apollo.md", "People/Neil Armstrong.md"],
			"People/Neil Armstrong.md": ["Missions/Apollo/Apollo.md", "Missions/Apollo/Apollo 11.md"],
			"People/Index.md": ["People/Neil Armstrong.md"],
		},
	);

	// On Apollo 11, the chain should walk up Apollo -> Missions -> Home, not Apollo -> Neil Armstrong.
	const chain = buildChain(vault, entryOfPath(vault, "Missions/Apollo/Apollo 11.md"), 3, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["Apollo", "Missions", "Home"]);
});

test("linking holding Folder Note outranks sibling Folder Note cross-link (holding folder is not an intermediate peer)", () => {
	const vault = new FakeVault(
		["Missions/Missions.md", "Missions/Apollo/Apollo.md", "Missions/Artemis/Artemis.md", "Home.md"],
		{
			"Home.md": ["Missions/Missions.md"],
			"Missions/Missions.md": ["Missions/Apollo/Apollo.md", "Missions/Artemis/Artemis.md"],
			"Missions/Artemis/Artemis.md": ["Missions/Apollo/Apollo.md"],
			"Missions/Apollo/Apollo.md": ["Missions/Artemis/Artemis.md"],
		},
	);
	const missions = entryOfPath(vault, "Missions");
	const artemis = entryOfPath(vault, "Missions/Artemis");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(missions), entryKey(artemis)]),
		holdingFolderKey: entryKey(missions),
	};
	assert.equal(calculateLinkWeight(vault, artemis, ctx).intermediatePeerCount, 0);
	assert.equal(calculateLinkWeight(vault, missions, ctx).score, 155); // 100 + 22 FN + 30 holding + 3 (1 BL)
	assert.equal(calculateLinkWeight(vault, artemis, ctx).score, 125); // 100 + 22 FN + 3 (2 BL)
	assert.deepEqual(names(sortBacklinkEntries(vault, [artemis, missions], ctx)), ["Missions", "Artemis"]);
});

test("linking holding Folder Note outranks sibling cross-link that forms a triangle", () => {
	const vault = new FakeVault(
		["Missions/Missions.md", "Missions/Apollo.md", "Missions/Artemis/Artemis.md", "Home.md", "Ref1.md", "Ref2.md"],
		{
			"Home.md": ["Missions/Missions.md"],
			"Missions/Missions.md": ["Missions/Apollo.md", "Missions/Artemis/Artemis.md"],
			"Missions/Apollo.md": ["Missions/Artemis/Artemis.md"],
			"Ref1.md": ["Missions/Apollo.md"],
			"Ref2.md": ["Missions/Apollo.md"],
		},
	);
	const missions = entryOfPath(vault, "Missions");
	const apollo = entryOfPath(vault, "Missions/Apollo.md");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(missions), entryKey(apollo)]),
		holdingFolderKey: entryKey(missions),
	};
	assert.equal(calculateLinkWeight(vault, apollo, ctx).intermediatePeerCount, 0);
	assert.equal(calculateLinkWeight(vault, missions, ctx).score, 155); // 100 + 22 FN + 30 holding + 3 (1 BL)
	assert.equal(calculateLinkWeight(vault, apollo, ctx).score, 106); // 100 + 6 (3 BL)
	assert.deepEqual(names(sortBacklinkEntries(vault, [apollo, missions], ctx)), ["Missions", "Apollo"]);
});

test("multi-level flat chain orders bottom-up by intermediate peer count", () => {
	const vault = new FakeVault(["Root.md", "Area.md", "Project.md", "Task.md"], {
		"Root.md": ["Area.md", "Project.md", "Task.md"],
		"Area.md": ["Project.md", "Task.md"],
		"Project.md": ["Task.md"],
	});
	const candidates = ["Root.md", "Area.md", "Project.md"].map((p) => entryOfPath(vault, p));
	const sorted = sortBacklinkEntries(vault, candidates, {
		directBacklinkKeys: new Set(candidates.map(entryKey)),
		holdingFolderKey: null,
	});
	assert.deepEqual(names(sorted), ["Project", "Area", "Root"]);

	const chain = buildChain(vault, entryOfPath(vault, "Task.md"), 4, none);
	assert.deepEqual(chain.map((s) => s.selected.name), ["Project", "Area", "Root"]);
});

test("mutual link between parent and child gives symmetric intermediate bonus and falls back to other weights", () => {
	const vault = new FakeVault(
		["Home.md", "Topic.md", "Target.md"],
		{
			"Home.md": ["Topic.md", "Target.md"],
			"Topic.md": ["Home.md", "Target.md"],
		},
		[],
		{ priority: ["home"] },
	);
	const home = entryOfPath(vault, "Home.md");
	const topic = entryOfPath(vault, "Topic.md");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(home), entryKey(topic)]),
		holdingFolderKey: null,
	};
	assert.equal(calculateLinkWeight(vault, home, ctx).intermediatePeerCount, 1);
	assert.equal(calculateLinkWeight(vault, topic, ctx).intermediatePeerCount, 1);
	assert.deepEqual(names(sortBacklinkEntries(vault, [topic, home], ctx)), ["Home", "Topic"]);
});

test("priority rule nudge breaks ties and favors earlier rules smoothly", () => {
	const vault = new FakeVault(
		["Zed.md", "Start.md", "Mid.md", "Home.md", "Alpha.md", "Target.md"],
		{
			"Zed.md": ["Target.md"],
			"Start.md": ["Target.md"],
			"Mid.md": ["Target.md"],
			"Home.md": ["Target.md"],
			"Alpha.md": ["Target.md"],
		},
		[],
		{
			priority: ["home", "#mid", "#pinned"],
			tags: { "Mid.md": ["mid"], "Start.md": ["pinned"] },
		},
	);
	const candidates = ["Zed.md", "Start.md", "Mid.md", "Home.md", "Alpha.md"].map((p) => entryOfPath(vault, p));
	const ctx = {
		directBacklinkKeys: new Set(candidates.map(entryKey)),
		holdingFolderKey: null,
	};
	assert.equal(calculateLinkWeight(vault, entryOfPath(vault, "Home.md"), ctx).score, 118);
	assert.equal(calculateLinkWeight(vault, entryOfPath(vault, "Mid.md"), ctx).score, 116);
	assert.equal(calculateLinkWeight(vault, entryOfPath(vault, "Start.md"), ctx).score, 114);
	assert.deepEqual(names(sortBacklinkEntries(vault, candidates, ctx)), ["Home", "Mid", "Start", "Alpha", "Zed"]);
});

test("priority note matching last rule with 0 backlinks outranks non-priority note with 15+ backlinks", () => {
	const refs = Array.from({ length: 15 }, (_, i) => `Ref${i + 1}.md`);
	const links: Record<string, string[]> = {
		"Cassini-Huygens.md": ["Titan.md"],
		"Venus.md": ["Titan.md"],
	};
	for (const ref of refs) links[ref] = ["Venus.md"];

	const vault = new FakeVault(["Cassini-Huygens.md", "Venus.md", "Titan.md", ...refs], links, [], {
		priority: ["home", "#moc"],
		tags: { "Cassini-Huygens.md": ["moc"] },
	});
	const cassini = entryOfPath(vault, "Cassini-Huygens.md");
	const venus = entryOfPath(vault, "Venus.md");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(cassini), entryKey(venus)]),
		holdingFolderKey: null,
	};
	assert.equal(calculateLinkWeight(vault, cassini, ctx).score, 114); // 100 + 14 (last priority rule)
	assert.equal(calculateLinkWeight(vault, venus, ctx).score, 112); // 100 + 12 (15+ BL)
	assert.deepEqual(names(sortBacklinkEntries(vault, [venus, cassini], ctx)), ["Cassini-Huygens", "Venus"]);
});

test("unconnected Folder Note outranks unconnected plain priority note", () => {
	const vault = new FakeVault(
		["Home.md", "Missions/Missions.md", "Target.md"],
		{
			"Home.md": ["Target.md"],
			"Missions/Missions.md": ["Target.md"],
		},
		[],
		{ priority: ["home"] },
	);
	const home = entryOfPath(vault, "Home.md");
	const missions = entryOfPath(vault, "Missions");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(home), entryKey(missions)]),
		holdingFolderKey: null,
	};
	assert.equal(calculateLinkWeight(vault, missions, ctx).score, 122);
	assert.equal(calculateLinkWeight(vault, home, ctx).score, 118);
	assert.deepEqual(names(sortBacklinkEntries(vault, [home, missions], ctx)), ["Missions", "Home"]);
});

test("well-connected priority plain note overtakes unconnected Folder Note additively", () => {
	const refs = Array.from({ length: 7 }, (_, i) => `Ref${i + 1}.md`);
	const links: Record<string, string[]> = {
		"Home.md": ["Target.md"],
		"Missions/Missions.md": ["Target.md"],
	};
	for (const ref of refs) links[ref] = ["Home.md"];

	const vault = new FakeVault(["Home.md", "Missions/Missions.md", "Target.md", ...refs], links, [], {
		priority: ["home"],
	});
	const home = entryOfPath(vault, "Home.md");
	const missions = entryOfPath(vault, "Missions");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(home), entryKey(missions)]),
		holdingFolderKey: null,
	};
	assert.equal(calculateLinkWeight(vault, home, ctx).score, 127); // 100 + 9 (7-14 BL) + 18 priority
	assert.equal(calculateLinkWeight(vault, missions, ctx).score, 122); // 100 + 22 folderNote
	assert.deepEqual(names(sortBacklinkEntries(vault, [missions, home], ctx)), ["Home", "Missions"]);
});

test("Folder Note outranks plain note and canvas among direct backlinks of equal priority", () => {
	const vault = new FakeVault(
		["Alpha.md", "Missions/Missions.md", "Board.canvas", "Target.md"],
		{
			"Alpha.md": ["Target.md"],
			"Missions/Missions.md": ["Target.md"],
			"Board.canvas": ["Target.md"],
		},
	);
	const alpha = entryOfPath(vault, "Alpha.md");
	const missions = entryOfPath(vault, "Missions");
	const board = entryOfPath(vault, "Board.canvas");
	const sorted = sortBacklinkEntries(vault, [alpha, board, missions], {
		directBacklinkKeys: new Set([entryKey(alpha), entryKey(missions), entryKey(board)]),
		holdingFolderKey: null,
	});
	assert.deepEqual(names(sorted), ["Missions", "Alpha", "Board"]);
});

test("holding folder bonus outranks non-holding Folder Note at equal higher criteria", () => {
	const vault = new FakeVault(["FolderA/FolderA.md", "FolderB/FolderB.md", "FolderB/Target.md"]);
	const folderA = entryOfPath(vault, "FolderA");
	const folderB = entryOfPath(vault, "FolderB");
	const sorted = sortBacklinkEntries(vault, [folderA, folderB], {
		directBacklinkKeys: new Set(),
		holdingFolderKey: entryKey(folderB),
	});
	assert.deepEqual(names(sorted), ["FolderB", "FolderA"]);
});

test("logarithmic backlink buckets rank higher buckets above lower buckets", () => {
	const vault = new FakeVault(
		["Zed.md", "Alpha.md", "Ref1.md", "Ref2.md", "Ref3.md", "Target.md"],
		{
			"Zed.md": ["Target.md"],
			"Alpha.md": ["Target.md"],
			"Ref1.md": ["Zed.md", "Alpha.md"],
			"Ref2.md": ["Zed.md"],
			"Ref3.md": ["Zed.md"],
		},
	);
	const zed = entryOfPath(vault, "Zed.md");
	const alpha = entryOfPath(vault, "Alpha.md");
	const ctx = {
		directBacklinkKeys: new Set([entryKey(alpha), entryKey(zed)]),
		holdingFolderKey: null,
	};
	assert.equal(calculateLinkWeight(vault, zed, ctx).score, 106); // 3 backlinks -> +6
	assert.equal(calculateLinkWeight(vault, alpha, ctx).score, 103); // 1 backlink -> +3
	assert.deepEqual(names(sortBacklinkEntries(vault, [alpha, zed], ctx)), ["Zed", "Alpha"]);
});

test("Folder Note backlink count uses its backing note", () => {
	const vault = new FakeVault(
		["Alpha/Alpha.md", "Zed/Zed.md", "Ref1.md", "Ref2.md", "Target.md"],
		{
			"Alpha/Alpha.md": ["Target.md"],
			"Zed/Zed.md": ["Target.md"],
			"Ref1.md": ["Zed/Zed.md"],
			"Ref2.md": ["Zed/Zed.md"],
		},
	);
	const alpha = entryOfPath(vault, "Alpha");
	const zed = entryOfPath(vault, "Zed");
	const zedWeight = calculateLinkWeight(vault, zed, {
		directBacklinkKeys: new Set([entryKey(zed)]),
		holdingFolderKey: null,
	});
	assert.equal(zedWeight.isFolderNote, true);
	assert.equal(zedWeight.backlinkCount, 2);
	assert.equal(zedWeight.score, 125); // 100 + 22 + 3

	const sorted = sortBacklinkEntries(vault, [alpha, zed], {
		directBacklinkKeys: new Set([entryKey(alpha), entryKey(zed)]),
		holdingFolderKey: null,
	});
	assert.deepEqual(names(sorted), ["Zed", "Alpha"]);
});

test("case-insensitive natural alphabetical order breaks exact score ties", () => {
	const vault = new FakeVault(["beta.md", "Alpha.md", "Item 10.md", "Item 2.md", "Target.md"]);
	const candidates = ["beta.md", "Alpha.md", "Item 10.md", "Item 2.md"].map((p) => entryOfPath(vault, p));
	const sorted = sortBacklinkEntries(vault, candidates, {
		directBacklinkKeys: new Set(candidates.map(entryKey)),
		holdingFolderKey: null,
	});
	assert.deepEqual(names(sorted), ["Alpha", "beta", "Item 2", "Item 10"]);
});

test("backlinkCount ignores excluded paths and respects includeMedia", () => {
	const vault = new FakeVault(
		[
			"Zed.md",
			"Alpha.md",
			"Archive/Old1.md",
			"Archive/Old2.md",
			"Ref.md",
			"Pic.png",
			"Doc.pdf",
			"Board.canvas",
			"Target.md",
		],
		{
			"Zed.md": ["Target.md"],
			"Alpha.md": ["Target.md"],
			"Archive/Old1.md": ["Zed.md"],
			"Archive/Old2.md": ["Zed.md"],
			"Pic.png": ["Zed.md"],
			"Doc.pdf": ["Zed.md"],
			"Ref.md": ["Alpha.md"],
			"Board.canvas": ["Alpha.md"],
		},
	);
	const zed = entryOfPath(vault, "Zed.md");
	const alpha = entryOfPath(vault, "Alpha.md");
	const excluded = createExcludeMatcher(["Archive"]);
	const directBacklinkKeys = new Set([entryKey(alpha), entryKey(zed)]);

	// With media hidden and Archive excluded: Zed has 0 eligible backlinks, Alpha has 2 (Ref + Board).
	assert.equal(
		calculateLinkWeight(vault, zed, { directBacklinkKeys, holdingFolderKey: null, excluded, includeMedia: false })
			.backlinkCount,
		0,
	);
	assert.equal(
		calculateLinkWeight(vault, alpha, { directBacklinkKeys, holdingFolderKey: null, excluded, includeMedia: false })
			.backlinkCount,
		2,
	);
	assert.deepEqual(
		names(
			sortBacklinkEntries(vault, [zed, alpha], {
				directBacklinkKeys,
				holdingFolderKey: null,
				excluded,
				includeMedia: false,
			}),
		),
		["Alpha", "Zed"],
	);

	// With media enabled (Archive still excluded): Zed has 2 (Pic + Doc), tying Alpha (2), so Alpha still wins alphabetically.
	assert.equal(
		calculateLinkWeight(vault, zed, { directBacklinkKeys, holdingFolderKey: null, excluded, includeMedia: true })
			.backlinkCount,
		2,
	);
});
