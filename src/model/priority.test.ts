/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeVault } from "./testing/fakeVault";
import { entriesFor } from "./backlinkChain";
import { entryOfPath } from "./folderNote";
import { createExcludeMatcher } from "./glob";
import { parsePriorityRules, priorityRank } from "./priority";
import { siblingsOf } from "./siblings";

const none = createExcludeMatcher([]);
const names = (list: { name: string }[]) => list.map((e) => e.name);

test("rules: #tag is a tag rule, anything else a note name, all lowercase", () => {
	assert.deepEqual(parsePriorityRules(["Home", " #Pinned ", "", "Start.md"]), [
		{ type: "name", value: "home" },
		{ type: "tag", value: "pinned" },
		{ type: "name", value: "start" },
	]);
});

test("the default home rule puts a note named Home above folders and alphabetical notes", () => {
	const vault = new FakeVault(["Zone/Note.md", "Apple.md", "HOME.md", "Planets/Mars.md"], {}, [], {
		priority: ["home"],
	});
	const list = siblingsOf(vault, entryOfPath(vault, "Apple.md"), none);
	assert.deepEqual(names(list), ["HOME", "Planets", "Zone"]);
});

test("a priority note outranks the holding folder and non-priority direct backlinks in a backlink list", () => {
	const vault = new FakeVault(
		["Planets/Mars.md", "Home.md", "Other.md"],
		{ "Home.md": ["Planets/Mars.md"], "Other.md": ["Planets/Mars.md"] },
		[],
		{ priority: ["home"] },
	);
	const list = entriesFor(vault, entryOfPath(vault, "Planets/Mars.md"), none);
	assert.deepEqual(names(list), ["Home", "Other", "Planets"]);
});

test("tag rules match the tag and nested tags, case-insensitively", () => {
	const vault = new FakeVault(["A.md", "B.md", "C.md", "D.md"], {}, [], {
		priority: ["#Pinned"],
		tags: { "B.md": ["pinned"], "C.md": ["PINNED/deep"], "D.md": ["unpinned"] },
	});
	const rules = vault.priorityRules();
	assert.equal(priorityRank(vault, entryOfPath(vault, "B.md"), rules), 0);
	assert.equal(priorityRank(vault, entryOfPath(vault, "C.md"), rules), 0);
	assert.equal(priorityRank(vault, entryOfPath(vault, "A.md"), rules), 1);
	assert.equal(priorityRank(vault, entryOfPath(vault, "D.md"), rules), 1);
});

test("earlier rules rank higher", () => {
	const vault = new FakeVault(["Start.md", "Home.md", "Other.md", "Root.md"], {}, [], {
		priority: ["home", "start"],
	});
	const list = siblingsOf(vault, entryOfPath(vault, "Root.md"), none);
	assert.deepEqual(names(list), ["Home", "Start", "Other"]);
});

test("a Folder Note matches by folder name, backing note name or backing note tags; plain folders never", () => {
	const vault = new FakeVault(["Home/Home.md", "Docs/index.md", "Tagged/Tagged.md", "Plain/x.md", "Plain2/"], {}, ["index"], {
		priority: ["home", "#pinned"],
		tags: { "Tagged/Tagged.md": ["pinned"] },
	});
	const rules = vault.priorityRules();
	assert.equal(priorityRank(vault, entryOfPath(vault, "Home"), rules), 0);
	assert.equal(priorityRank(vault, entryOfPath(vault, "Tagged"), rules), 1);
	assert.equal(priorityRank(vault, entryOfPath(vault, "Docs"), rules), 2);
	assert.equal(priorityRank(vault, entryOfPath(vault, "Plain"), rules), 2);
});

test("without rules the order is unchanged", () => {
	const vault = new FakeVault(["B.md", "A.md", "Home.md", "Root.md"]);
	const list = siblingsOf(vault, entryOfPath(vault, "Root.md"), none);
	assert.deepEqual(names(list), ["A", "B", "Home"]);
});

test("canvases match priority name rules while other files do not", () => {
	const vault = new FakeVault(["Docs/A.md", "Docs/Board.canvas", "Docs/pic.png", "Docs/Root.md"], {}, [], {
		priority: ["board.canvas", "pic.png"],
	});
	const rules = vault.priorityRules();
	assert.equal(priorityRank(vault, entryOfPath(vault, "Docs/Board.canvas"), rules), 0);
	assert.equal(priorityRank(vault, entryOfPath(vault, "Docs/pic.png"), rules), 2);
	assert.deepEqual(names(siblingsOf(vault, entryOfPath(vault, "Docs/Root.md"), none)), ["Board", "A", "pic"]);
});
