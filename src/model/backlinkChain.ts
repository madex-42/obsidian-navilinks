import { Entry } from "../types";
import { entryKey, holdingFolder, isEntryExcluded } from "./folderNote";
import { ExcludeMatcher } from "./glob";
import { eligibleBacklinkEntries, sortBacklinkEntries } from "./linkWeighting";
import { VaultView } from "./vaultAdapter";

/** The weighted sorted list shown for an item: its backlinks plus the folder that holds it. */
export function entriesFor(
	vault: VaultView,
	item: Entry,
	excluded: ExcludeMatcher,
	includeMedia = false,
): Entry[] {
	const byKey = new Map<string, Entry>();
	const directBacklinkKeys = new Set<string>();

	for (const entry of eligibleBacklinkEntries(vault, item, excluded, includeMedia)) {
		const key = entryKey(entry);
		byKey.set(key, entry);
		directBacklinkKeys.add(key);
	}

	const holder = holdingFolder(vault, item);
	if (holder && !isEntryExcluded(vault, holder, excluded)) {
		byKey.set(entryKey(holder), holder);
	}

	return sortBacklinkEntries(vault, [...byKey.values()], {
		subjectKey: entryKey(item),
		directBacklinkKeys,
		holdingFolderKey: holder ? entryKey(holder) : null,
		excluded,
		includeMedia,
	});
}

export interface ChainStep {
	/** The item whose list this dropdown shows. */
	subject: Entry;
	/** Full list with `selected` at index 0 and remaining entries in weighted order. */
	list: Entry[];
	selected: Entry;
	/** The list without the selected item, as shown below `selected` when the dropdown opens. */
	rest: Entry[];
}

/**
 * Builds the backlink dropdowns, nearest to the current note first. Each step
 * selects the first entry in the subject's weighted list not already selected
 * earlier in the chain (without pre-excluding the current note) and promotes
 * that entry to row 0 of `list`.
 */
export function buildChain(
	vault: VaultView,
	current: Entry,
	maxDepth: number,
	excluded: ExcludeMatcher,
	includeMedia = false,
): ChainStep[] {
	const steps: ChainStep[] = [];
	const seen = new Set<string>();
	let subject = current;

	while (steps.length < maxDepth) {
		const weightedList = entriesFor(vault, subject, excluded, includeMedia);
		const selectedIndex = weightedList.findIndex((entry) => !seen.has(entryKey(entry)));
		if (selectedIndex === -1) break;
		const selected = weightedList[selectedIndex];
		const rest =
			selectedIndex === 0
				? weightedList.slice(1)
				: [...weightedList.slice(0, selectedIndex), ...weightedList.slice(selectedIndex + 1)];
		const list = selectedIndex === 0 ? weightedList : [selected, ...rest];
		steps.push({ subject, list, selected, rest });
		seen.add(entryKey(selected));
		subject = selected;
	}
	return steps;
}
