/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeVault } from "./testing/fakeVault";
import { entryOfPath } from "./folderNote";
import { createExcludeMatcher } from "./glob";
import { parseParentRules, parentRuleRank } from "./parentRules";
import { siblingsOf } from "./siblings";

const none = createExcludeMatcher([]);
const names = (list: { name: string }[]) => list.map((e) => e.name);

test("rules: #tag is a tag rule, anything else a note name, all lowercase", () => {
	assert.deepEqual(parseParentRules(["Home", " #MOC ", "", "Start.md", "Board.canvas"]), [
		{ type: "name", value: "home" },
		{ type: "tag", value: "moc" },
		{ type: "name", value: "start" },
		{ type: "name", value: "board" },
	]);
});

test("tag rules match the tag and nested tags, case-insensitively", () => {
	const vault = new FakeVault(["A.md", "B.md", "C.md", "D.md"], {}, [], {
		parentRules: ["#MOC"],
		tags: { "B.md": ["moc"], "C.md": ["MOC/topic"], "D.md": ["other"] },
	});
	const rules = vault.parentRules();
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "B.md"), rules), 0);
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "C.md"), rules), 0);
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "A.md"), rules), 1);
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "D.md"), rules), 1);
});

test("a Folder Note matches by folder name, backing note name or backing note tags; plain folders never", () => {
	const vault = new FakeVault(["Home/Home.md", "Docs/index.md", "Tagged/Tagged.md", "Plain/x.md", "Plain2/"], {}, ["index"], {
		parentRules: ["home", "#moc"],
		tags: { "Tagged/Tagged.md": ["moc"] },
	});
	const rules = vault.parentRules();
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "Home"), rules), 0);
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "Tagged"), rules), 1);
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "Docs"), rules), 2);
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "Plain"), rules), 2);
});

test("canvases match parent name rules while other files do not", () => {
	const vault = new FakeVault(["Docs/A.md", "Docs/Board.canvas", "Docs/pic.png", "Docs/Root.md"], {}, [], {
		parentRules: ["board.canvas", "pic.png"],
	});
	const rules = vault.parentRules();
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "Docs/Board.canvas"), rules), 0);
	assert.equal(parentRuleRank(vault, entryOfPath(vault, "Docs/pic.png"), rules), 2);
});

test("sibling and folder lists do not pin hub notes ahead of standard tiers", () => {
	const vault = new FakeVault(["Zone/Note.md", "Apple.md", "Zed.md", "Planets/Mars.md"], {}, [], {
		parentRules: ["#moc", "zed"],
		tags: { "Zed.md": ["moc"] },
	});
	const list = siblingsOf(vault, entryOfPath(vault, "Apple.md"), none);
	assert.deepEqual(names(list), ["Planets", "Zone", "Zed"]);
});
