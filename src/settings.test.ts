/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { clampDepth, normalizeSettings, parseFolderNoteNames, parseLineList } from "./settingsData";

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
		priorityNotes: [],
		includeExternalLinks: true,
		includeMediaInBacklinks: false,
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

test("an explicitly empty priority list is kept", () => {
	assert.deepEqual(normalizeSettings({ priorityNotes: [] }).priorityNotes, []);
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
