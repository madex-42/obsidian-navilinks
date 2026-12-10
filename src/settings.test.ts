/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import type { App, Plugin } from "obsidian";
import type { SettingsHost } from "./host";
import { NaviLinksSettingTab } from "./settings";
import { clampDepth, hasLegacyPriorityNotes, normalizeSettings, parseFolderNoteNames, parseLineList } from "./settingsData";
import { DEFAULT_SETTINGS, NaviLinksSettings } from "./types";

test("clampDepth keeps values in 1..5", () => {
	assert.equal(clampDepth(0), 1);
	assert.equal(clampDepth(9), 5);
	assert.equal(clampDepth(3), 3);
	assert.equal(clampDepth("x"), 2);
});

test("normalizeSettings falls back to defaults", () => {
	assert.deepEqual(normalizeSettings(null), {
		barMode: "replace",
		mobileBarEnabled: true,
		maxBacklinkDepth: 2,
		excludedPaths: [],
		folderNoteNames: ["index"],
		parentProperties: ["parent", "parents", "up"],
		topicProperties: [],
		parentNotes: ["#moc"],
		backlinkClickOpensSelector: false,
		includeExternalLinks: true,
		includeMediaInBacklinks: false,
		colorfulTocHeadings: true,
	});
});

test("an old disabled switch migrates to off, an old enabled one to the default mode", () => {
	assert.equal(normalizeSettings({ enabled: false }).barMode, "off");
	assert.equal(normalizeSettings({ enabled: true }).barMode, "replace");
});

test("a valid bar mode is kept and an invalid one falls back to the default", () => {
	assert.equal(normalizeSettings({ barMode: "add" }).barMode, "add");
	assert.equal(normalizeSettings({ barMode: "bogus" }).barMode, "replace");
	assert.equal(normalizeSettings({ barMode: "off", enabled: true }).barMode, "off");
});

test("an explicitly empty Folder Note names list is kept", () => {
	assert.deepEqual(normalizeSettings({ folderNoteNames: [] }).folderNoteNames, []);
});

test("legacy priorityNotes migrate into parentNotes with case-insensitive deduplication", () => {
	assert.equal(hasLegacyPriorityNotes(null), false);
	assert.equal(hasLegacyPriorityNotes({ parentNotes: ["#moc"] }), false);
	assert.equal(hasLegacyPriorityNotes({ priorityNotes: [] }), true);

	assert.deepEqual(normalizeSettings({ priorityNotes: [" home ", "", " #pinned "] }).parentNotes, [
		"#moc",
		"home",
		"#pinned",
	]);
	assert.deepEqual(
		normalizeSettings({ parentNotes: ["#moc", "Home"], priorityNotes: ["#MOC", "home", "#pinned"] }).parentNotes,
		["#moc", "Home", "#pinned"],
	);
	assert.deepEqual(normalizeSettings({ parentNotes: [], priorityNotes: ["home"] }).parentNotes, ["home"]);
	assert.deepEqual(normalizeSettings({ parentNotes: ["#moc"], priorityNotes: [] }).parentNotes, ["#moc"]);
	assert.equal("priorityNotes" in normalizeSettings({ priorityNotes: ["home"] }), false);
	assert.deepEqual(normalizeSettings({ excludedPaths: [" Archive/** ", "  ", "Temp/*"] }).excludedPaths, [
		"Archive/**",
		"Temp/*",
	]);
});

test("parentProperties, topicProperties, and parentNotes use defaults when omitted, keep empty lists, and trim entries", () => {
	assert.deepEqual(normalizeSettings({}).parentProperties, ["parent", "parents", "up"]);
	assert.deepEqual(normalizeSettings({}).topicProperties, []);
	assert.deepEqual(normalizeSettings({}).parentNotes, ["#moc"]);
	assert.deepEqual(normalizeSettings({ parentProperties: [] }).parentProperties, []);
	assert.deepEqual(normalizeSettings({ topicProperties: [] }).topicProperties, []);
	assert.deepEqual(normalizeSettings({ parentNotes: [] }).parentNotes, []);
	assert.deepEqual(normalizeSettings({ parentProperties: [" parent ", "", "  up"] }).parentProperties, [
		"parent",
		"up",
	]);
	assert.deepEqual(normalizeSettings({ topicProperties: [" topics ", "", "  categories "] }).topicProperties, [
		"topics",
		"categories",
	]);
	assert.deepEqual(normalizeSettings({ parentNotes: [" #moc ", "  ", "Home "] }).parentNotes, ["#moc", "Home"]);
});

test("open backlink selector on click is off by default and a saved true is kept", () => {
	assert.equal(normalizeSettings({}).backlinkClickOpensSelector, false);
	assert.equal(normalizeSettings({ backlinkClickOpensSelector: true }).backlinkClickOpensSelector, true);
	assert.equal(normalizeSettings({ backlinkClickOpensSelector: "yes" }).backlinkClickOpensSelector, false);
});

test("external links are on by default and a saved false is kept", () => {
	assert.equal(normalizeSettings({}).includeExternalLinks, true);
	assert.equal(normalizeSettings({ includeExternalLinks: false }).includeExternalLinks, false);
	assert.equal(normalizeSettings({ includeExternalLinks: "no" }).includeExternalLinks, true);
});

test("media in backlinks is off by default and a saved true is kept", () => {
	assert.equal(normalizeSettings({}).includeMediaInBacklinks, false);
	assert.equal(normalizeSettings({ includeMediaInBacklinks: true }).includeMediaInBacklinks, true);
	assert.equal(normalizeSettings({ includeMediaInBacklinks: "yes" }).includeMediaInBacklinks, false);
});

test("colorful TOC headings is on by default and a saved false is kept", () => {
	assert.equal(normalizeSettings({}).colorfulTocHeadings, true);
	assert.equal(normalizeSettings({ colorfulTocHeadings: false }).colorfulTocHeadings, false);
	assert.equal(normalizeSettings({ colorfulTocHeadings: true }).colorfulTocHeadings, true);
	assert.equal(normalizeSettings({ colorfulTocHeadings: "no" }).colorfulTocHeadings, true);
});

test("mobile bar is enabled by default and a saved false is kept", () => {
	assert.equal(normalizeSettings({}).mobileBarEnabled, true);
	assert.equal(normalizeSettings({ mobileBarEnabled: false }).mobileBarEnabled, false);
	assert.equal(normalizeSettings({ mobileBarEnabled: "no" }).mobileBarEnabled, true);
});

test("parseLineList trims lines and drops empty entries", () => {
	assert.deepEqual(parseLineList(" Archive/** \n\n  #pinned  \n"), ["Archive/**", "#pinned"]);
});

test("parseFolderNoteNames and normalizeSettings strip .md extensions", () => {
	assert.deepEqual(parseFolderNoteNames(" index.md \nREADME.MD\n\noverview"), ["index", "README", "overview"]);
	assert.deepEqual(normalizeSettings({ folderNoteNames: [" index.md ", "home.MD", "  "] }).folderNoteNames, [
		"index",
		"home",
	]);
});

test("normalizeSettings preserves non-empty parentChainStrategy and omits blank or invalid values", () => {
	assert.equal(normalizeSettings({}).parentChainStrategy, undefined);
	assert.equal(normalizeSettings({ parentChainStrategy: "   " }).parentChainStrategy, undefined);
	assert.equal(normalizeSettings({ parentChainStrategy: 42 }).parentChainStrategy, undefined);
	assert.equal(
		normalizeSettings({ parentChainStrategy: " neighborhood-specificity " }).parentChainStrategy,
		"neighborhood-specificity",
	);
});

test("NaviLinksSettingTab places Interface group before Backlink weights and wires control read/write", async () => {
	let current: NaviLinksSettings = { ...DEFAULT_SETTINGS };
	const host = {
		settings: () => current,
		updateSettings: (patch: Partial<NaviLinksSettings>) => {
			current = { ...current, ...patch };
		},
	} as unknown as SettingsHost;
	const tab = new NaviLinksSettingTab({} as App, {} as Plugin, host);

	const definitions = tab.getSettingDefinitions();
	interface GroupItem {
		type: "group";
		heading: string;
		items: Array<{ name: string }>;
	}
	const groups = definitions.filter(
		(item): item is GroupItem => typeof item === "object" && item !== null && "type" in item && item.type === "group",
	);
	assert.deepEqual(
		groups.map((g) => g.heading),
		["Appearance", "Navigation"],
	);
	assert.deepEqual(
		groups[0].items.map((item) => item.name),
		[
			"Open backlink selector on click (double click opens a note)",
			"Outgoing external links",
			"Media and document files in backlinks",
			"Colorful headings in outline/ToC",
		],
	);
	assert.deepEqual(
		groups[1].items.map((item) => item.name),
		["Direct parent properties", "Topic properties", "Hub notes"],
	);
	assert.equal(
		(groups[1].items[1] as { control?: { placeholder?: string } }).control?.placeholder,
		"topics\ncategories",
	);

	assert.equal(tab.getControlValue("topicProperties"), "");
	await tab.setControlValue("topicProperties", "topics\n categories ");
	assert.deepEqual(current.topicProperties, ["topics", "categories"]);
	assert.equal(tab.getControlValue("topicProperties"), "topics\ncategories");

	assert.equal(tab.getControlValue("backlinkClickOpensSelector"), false);
	await tab.setControlValue("backlinkClickOpensSelector", true);
	assert.equal(current.backlinkClickOpensSelector, true);
	assert.equal(tab.getControlValue("backlinkClickOpensSelector"), true);

	assert.equal(tab.getControlValue("colorfulTocHeadings"), true);
	await tab.setControlValue("colorfulTocHeadings", false);
	assert.equal(current.colorfulTocHeadings, false);
	assert.equal(tab.getControlValue("colorfulTocHeadings"), false);
});
