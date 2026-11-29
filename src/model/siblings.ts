import { Entry } from "../types";
import {
	entryKey,
	folderEntry,
	fileEntry,
	folderNotePath,
	isBacklinkListedFile,
	isEntryExcluded,
	isListedFile,
	noteEntry,
	parentPath,
} from "./folderNote";
import { ExcludeMatcher } from "./glob";
import { priorityRank } from "./priority";
import { ROOT, VaultView } from "./vaultAdapter";

const TIER: Record<Entry["kind"], number> = {
	folderNote: 0,
	folder: 1,
	note: 2,
	file: 3,
};

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/**
 * Priority notes first (by rule order), then tiers: Folder Notes, Folders,
 * Notes, Files; alphabetical within each tier.
 */
export function sortEntries(vault: VaultView, entries: Entry[]): Entry[] {
	const rules = vault.priorityRules();
	const rank = new Map<string, number>();
	for (const entry of entries) rank.set(entryKey(entry), priorityRank(vault, entry, rules));

	return [...entries].sort((a, b) => {
		const byRank = (rank.get(entryKey(a)) ?? 0) - (rank.get(entryKey(b)) ?? 0);
		if (byRank !== 0) return byRank;
		const tier = TIER[a.kind] - TIER[b.kind];
		if (tier !== 0) return tier;
		return collator.compare(a.name, b.name);
	});
}

function listChildren(
	vault: VaultView,
	folderPath: string,
	excluded: ExcludeMatcher,
	skipPath?: string,
	includeMedia = true,
): Entry[] {
	const entries: Entry[] = [];
	for (const child of vault.children(folderPath)) {
		if (child === skipPath) continue;
		if (vault.isFolder(child)) entries.push(folderEntry(vault, child));
		else if (vault.isNote(child)) entries.push(noteEntry(child));
		else if (includeMedia ? isListedFile(vault, child) : isBacklinkListedFile(vault, child)) {
			entries.push(fileEntry(child));
		}
	}
	return sortEntries(
		vault,
		entries.filter((entry) => !isEntryExcluded(vault, entry, excluded)),
	);
}

/**
 * Notes and folders in the same folder as the entry (the entry itself left
 * out). A Folder Note sits in the parent of its folder.
 */
export function siblingsOf(vault: VaultView, current: Entry, excluded: ExcludeMatcher): Entry[] {
	const parent = parentPath(current.path);
	const currentKey = entryKey(current);
	return listChildren(vault, parent, excluded).filter((entry) => entryKey(entry) !== currentKey);
}

/**
 * All entries inside a folder (including any active note located here),
 * sorted by standard tiers and excluding backing notes of a Folder Note folder.
 */
export function listFolderEntries(
	vault: VaultView,
	folderPath: string,
	excluded: ExcludeMatcher,
	includeMedia = true,
): Entry[] {
	const backing = folderPath !== ROOT ? folderNotePath(vault, folderPath) : null;
	return listChildren(vault, folderPath, excluded, backing ?? undefined, includeMedia);
}

/**
 * Returns true if the folder has a parent (i.e. is not vault root).
 */
export function canExpandUpward(folderPath: string): boolean {
	return folderPath !== ROOT && folderPath !== "";
}

/**
 * Ancestor folder paths starting with the parent of the given path,
 * walking upward to ROOT ("").
 */
export function folderAncestors(path: string): string[] {
	const ancestors: string[] = [];
	let curr = parentPath(path);
	while (true) {
		ancestors.push(curr);
		if (curr === ROOT) break;
		curr = parentPath(curr);
	}
	return ancestors;
}

/**
 * The current note dropdown button is inactive only when it has no siblings
 * AND is already at vault root (meaning it cannot expand upward).
 */
export function isCurrentNoteInactive(
	vault: VaultView,
	current: Entry,
	excluded: ExcludeMatcher,
): boolean {
	const parent = parentPath(current.path);
	if (canExpandUpward(parent)) return false;
	return siblingsOf(vault, current, excluded).length === 0;
}
