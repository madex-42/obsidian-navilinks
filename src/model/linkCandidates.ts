import { Entry } from "../types";
import {
	entryKey,
	entryOfPath,
	isBacklinkListedFile,
	isEntryExcluded,
	isListedFile,
	noteOfEntry,
} from "./folderNote";
import { ExcludeMatcher } from "./glob";
import { ExplicitParentRef, ParentRule, VaultView } from "./vaultAdapter";

export interface ExplicitParentMeta {
	property: string;
	order: number;
}

export type TopicParentMeta = ExplicitParentMeta;

function isEligibleBacklinkNeighbor(
	vault: VaultView,
	entry: Entry,
	selfKey: string,
	excluded?: ExcludeMatcher,
	includeMedia = false,
): boolean {
	if (entryKey(entry) === selfKey) return false;
	if (
		entry.kind === "file" &&
		!(includeMedia ? isListedFile(vault, entry.path) : isBacklinkListedFile(vault, entry.path))
	) {
		return false;
	}
	if (excluded && isEntryExcluded(vault, entry, excluded)) return false;
	return true;
}

/**
 * Returns unique, eligible direct backlink entries for `entry`:
 * excludes self-links, non-listed/media files (unless `includeMedia`), and excluded paths.
 */
export function eligibleBacklinkEntries(
	vault: VaultView,
	entry: Entry,
	excluded?: ExcludeMatcher,
	includeMedia = false,
): Entry[] {
	const target = noteOfEntry(vault, entry);
	if (!target) return [];
	const targetKey = entryKey(entry);
	const byKey = new Map<string, Entry>();
	for (const source of vault.backlinks(target)) {
		const sourceEntry = entryOfPath(vault, source);
		if (!isEligibleBacklinkNeighbor(vault, sourceEntry, targetKey, excluded, includeMedia)) continue;
		byKey.set(entryKey(sourceEntry), sourceEntry);
	}
	return [...byKey.values()];
}

/**
 * Returns unique, eligible outgoing link entries from `entry`:
 * excludes self-links, non-listed/media files (unless `includeMedia`), and excluded paths.
 */
export function eligibleOutgoingEntries(
	vault: VaultView,
	entry: Entry,
	excluded?: ExcludeMatcher,
	includeMedia = false,
): Entry[] {
	const source = noteOfEntry(vault, entry);
	if (!source) return [];
	const sourceKey = entryKey(entry);
	const byKey = new Map<string, Entry>();
	for (const target of vault.outgoingLinks(source)) {
		const targetEntry = entryOfPath(vault, target);
		if (!isEligibleBacklinkNeighbor(vault, targetEntry, sourceKey, excluded, includeMedia)) continue;
		byKey.set(entryKey(targetEntry), targetEntry);
	}
	return [...byKey.values()];
}

function filterPropertyTargets(
	vault: VaultView,
	entry: Entry,
	readTargets: (source: string) => ExplicitParentRef[],
	excluded?: ExcludeMatcher,
	includeMedia = false,
): { entry: Entry; property: string; order: number }[] {
	const source = noteOfEntry(vault, entry);
	if (!source) return [];
	const sourceKey = entryKey(entry);
	const seen = new Set<string>();
	const out: { entry: Entry; property: string; order: number }[] = [];
	for (const ref of readTargets(source)) {
		const targetEntry = entryOfPath(vault, ref.path);
		if (!isEligibleBacklinkNeighbor(vault, targetEntry, sourceKey, excluded, includeMedia)) continue;
		const key = entryKey(targetEntry);
		if (seen.has(key)) continue;
		seen.add(key);
		out.push({ entry: targetEntry, property: ref.property, order: out.length });
	}
	return out;
}

/**
 * Returns eligible explicit parent property target entries for `entry` in declaration order,
 * excluding self-links, filtered media/document files, and excluded paths.
 */
export function eligibleExplicitParentEntries(
	vault: VaultView,
	entry: Entry,
	excluded?: ExcludeMatcher,
	includeMedia = false,
): { entry: Entry; property: string; order: number }[] {
	return filterPropertyTargets(vault, entry, (s) => vault.parentPropertyTargets(s), excluded, includeMedia);
}

/**
 * Returns eligible topic-property parent target entries for `entry` in declaration order,
 * excluding self-links, filtered media/document files, and excluded paths.
 */
export function eligibleTopicParentEntries(
	vault: VaultView,
	entry: Entry,
	excluded?: ExcludeMatcher,
	includeMedia = false,
): { entry: Entry; property: string; order: number }[] {
	return filterPropertyTargets(vault, entry, (s) => vault.topicPropertyTargets?.(s) ?? [], excluded, includeMedia);
}

export function formatWeightNumber(value: number): string {
	return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

export function formatParentRule(rule: ParentRule): string {
	return rule.type === "tag" ? `#${rule.value}` : rule.value;
}
