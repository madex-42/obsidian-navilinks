import { Entry } from "../types";
import { fileKindOf } from "./fileTypes";
import { folderNotePath, noteName } from "./folderNote";
import { PriorityRule, VaultView } from "./vaultAdapter";

/** One rule per line: `#tag` is a tag rule, anything else a note or canvas name. Case-insensitive. */
export function parsePriorityRules(lines: string[]): PriorityRule[] {
	const rules: PriorityRule[] = [];
	for (const raw of lines) {
		const line = raw.trim();
		if (line.length === 0) continue;
		if (line.startsWith("#")) {
			const tag = line.replace(/^#+/, "").trim().toLowerCase();
			if (tag.length > 0) rules.push({ type: "tag", value: tag });
		} else {
			rules.push({ type: "name", value: line.replace(/\.(md|canvas)$/i, "").toLowerCase() });
		}
	}
	return rules;
}

function tagMatches(tag: string, rule: string): boolean {
	return tag === rule || tag.startsWith(`${rule}/`);
}

/**
 * Index of the first matching rule; entries without a match rank after every
 * rule. A Folder Note is checked by folder name and by its backing note's name
 * and tags; canvases match name rules; plain Folders and other files never match.
 */
export function priorityRank(vault: VaultView, entry: Entry, rules: PriorityRule[]): number {
	const none = rules.length;
	if (none === 0 || entry.kind === "folder") return none;
	if (entry.kind === "file" && fileKindOf(entry.path) !== "canvas") return none;

	let names: string[];
	let tags: string[];
	if (entry.kind === "note") {
		names = [noteName(entry.path)];
		tags = vault.tagsOf(entry.path);
	} else if (entry.kind === "file") {
		names = [entry.name];
		tags = [];
	} else {
		const backing = folderNotePath(vault, entry.path);
		names = [entry.name, backing ? noteName(backing) : ""];
		tags = backing ? vault.tagsOf(backing) : [];
	}

	const lowerNames = names.map((n) => n.toLowerCase());
	const lowerTags = tags.map((t) => t.toLowerCase().replace(/^#/, ""));
	for (let i = 0; i < rules.length; i++) {
		const rule = rules[i];
		const hit =
			rule.type === "name"
				? lowerNames.includes(rule.value)
				: lowerTags.some((tag) => tagMatches(tag, rule.value));
		if (hit) return i;
	}
	return none;
}
