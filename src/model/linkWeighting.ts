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
import { priorityRank } from "./priority";
import { PriorityRule, VaultView } from "./vaultAdapter";

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

const DIRECT_BACKLINK_WEIGHT = 100;
const FOLDER_NOTE_WEIGHT = 22;
const HOLDING_FOLDER_WEIGHT = 30;
const PRIORITY_MAX_WEIGHT = 18;
const PRIORITY_MIN_WEIGHT = 14;

export interface LinkWeight {
	isDirectBacklink: boolean;
	intermediatePeerCount: number;
	priorityRank: number;
	isFolderNote: boolean;
	isHoldingFolder: boolean;
	backlinkCount: number;
	score: number;
}

export interface BacklinkWeightContext {
	subjectKey?: string;
	directBacklinkKeys: ReadonlySet<string>;
	holdingFolderKey: string | null;
	excluded?: ExcludeMatcher;
	includeMedia?: boolean;
	rules?: PriorityRule[];
	/** Precomputed direct backlinks that are one-way upstream (not holding folder and not linked from subject). */
	upstreamDirectBacklinkKeys?: ReadonlySet<string>;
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
		const sourceKey = entryKey(sourceEntry);
		if (sourceKey === targetKey) continue;
		if (
			sourceEntry.kind === "file" &&
			!(includeMedia ? isListedFile(vault, sourceEntry.path) : isBacklinkListedFile(vault, sourceEntry.path))
		) {
			continue;
		}
		if (excluded && isEntryExcluded(vault, sourceEntry, excluded)) continue;
		byKey.set(sourceKey, sourceEntry);
	}
	return [...byKey.values()];
}

function backlinkCountPoints(count: number): number {
	if (count <= 0) return 0;
	if (count <= 2) return 3;
	if (count <= 6) return 6;
	if (count <= 14) return 9;
	return 12;
}

function priorityPoints(rank: number, ruleCount: number): number {
	if (ruleCount === 0 || rank >= ruleCount) return 0;
	if (ruleCount === 1) return PRIORITY_MAX_WEIGHT;
	return PRIORITY_MIN_WEIGHT + (PRIORITY_MAX_WEIGHT - PRIORITY_MIN_WEIGHT) * ((ruleCount - 1 - rank) / (ruleCount - 1));
}

function hasBacklinkFrom(backlinks: Entry[], key: string): boolean {
	return backlinks.some((b) => entryKey(b) === key);
}

function buildWeightFromBacklinks(
	vault: VaultView,
	entry: Entry,
	candidateBacklinks: Entry[],
	ctx: BacklinkWeightContext,
	rules: PriorityRule[],
): LinkWeight {
	const key = entryKey(entry);
	const isDirectBacklink = ctx.directBacklinkKeys.has(key);
	const backlinkCount = candidateBacklinks.length;
	let intermediatePeerCount = 0;
	if (isDirectBacklink) {
		for (const source of candidateBacklinks) {
			const sourceKey = entryKey(source);
			if (sourceKey === ctx.holdingFolderKey || !ctx.directBacklinkKeys.has(sourceKey)) continue;
			if (ctx.upstreamDirectBacklinkKeys) {
				if (ctx.upstreamDirectBacklinkKeys.has(sourceKey)) intermediatePeerCount++;
			} else if (ctx.subjectKey) {
				const sourceBacklinks = eligibleBacklinkEntries(vault, source, ctx.excluded, ctx.includeMedia ?? false);
				if (!hasBacklinkFrom(sourceBacklinks, ctx.subjectKey)) intermediatePeerCount++;
			} else {
				intermediatePeerCount++;
			}
		}
	}
	const rank = priorityRank(vault, entry, rules);
	const isFolderNote = entry.kind === "folderNote";
	const isHoldingFolder = ctx.holdingFolderKey !== null && key === ctx.holdingFolderKey;

	const score =
		(isDirectBacklink ? DIRECT_BACKLINK_WEIGHT : 0) +
		(isFolderNote ? FOLDER_NOTE_WEIGHT : 0) +
		(isHoldingFolder ? HOLDING_FOLDER_WEIGHT : 0) +
		backlinkCountPoints(backlinkCount) +
		priorityPoints(rank, rules.length);

	return {
		isDirectBacklink,
		intermediatePeerCount,
		priorityRank: rank,
		isFolderNote,
		isHoldingFolder,
		backlinkCount,
		score,
	};
}

/**
 * Computes the additive link weight and breakdown of a candidate entry relative
 * to a backlink dropdown's subject.
 */
export function calculateLinkWeight(
	vault: VaultView,
	entry: Entry,
	ctx: BacklinkWeightContext,
): LinkWeight {
	const rules = ctx.rules ?? vault.priorityRules();
	const candidateBacklinks = eligibleBacklinkEntries(vault, entry, ctx.excluded, ctx.includeMedia ?? false);
	return buildWeightFromBacklinks(vault, entry, candidateBacklinks, ctx, rules);
}

/**
 * Compares two link weights by descending additive score, breaking exact ties
 * with case-insensitive natural alphabetical order.
 */
export function compareLinkWeights(
	a: LinkWeight,
	b: LinkWeight,
	nameA: string,
	nameB: string,
): number {
	if (a.score !== b.score) return b.score - a.score;
	return collator.compare(nameA, nameB);
}

/**
 * Returns a new array of backlink candidates sorted from highest to lowest
 * weight relative to the dropdown's subject.
 */
export function sortBacklinkEntries(
	vault: VaultView,
	entries: Entry[],
	ctx: BacklinkWeightContext,
): Entry[] {
	const rules = ctx.rules ?? vault.priorityRules();
	const includeMedia = ctx.includeMedia ?? false;
	const backlinksByKey = new Map<string, Entry[]>();
	for (const entry of entries) {
		backlinksByKey.set(entryKey(entry), eligibleBacklinkEntries(vault, entry, ctx.excluded, includeMedia));
	}

	let upstreamDirectBacklinkKeys = ctx.upstreamDirectBacklinkKeys;
	if (!upstreamDirectBacklinkKeys) {
		const upstream = new Set<string>();
		for (const key of ctx.directBacklinkKeys) {
			if (key === ctx.holdingFolderKey) continue;
			if (ctx.subjectKey) {
				const peerBacklinks = backlinksByKey.get(key);
				if (peerBacklinks && hasBacklinkFrom(peerBacklinks, ctx.subjectKey)) continue;
			}
			upstream.add(key);
		}
		upstreamDirectBacklinkKeys = upstream;
	}

	const resolvedCtx: BacklinkWeightContext = {
		...ctx,
		rules,
		upstreamDirectBacklinkKeys,
	};
	const weights = new Map<string, LinkWeight>();
	const oneWayUpstreamPeers = new Map<string, Set<string>>();
	for (const entry of entries) {
		const key = entryKey(entry);
		const candidateBacklinks = backlinksByKey.get(key) ?? [];
		weights.set(key, buildWeightFromBacklinks(vault, entry, candidateBacklinks, resolvedCtx, rules));
		if (ctx.directBacklinkKeys.has(key)) {
			const peers = new Set<string>();
			for (const source of candidateBacklinks) {
				const sourceKey = entryKey(source);
				if (!upstreamDirectBacklinkKeys.has(sourceKey)) continue;
				const sourceBacklinks = backlinksByKey.get(sourceKey);
				if (sourceBacklinks && hasBacklinkFrom(sourceBacklinks, key)) continue;
				peers.add(sourceKey);
			}
			if (peers.size > 0) oneWayUpstreamPeers.set(key, peers);
		}
	}
	const ordered = [...entries].sort((a, b) => {
		const weightA = weights.get(entryKey(a));
		const weightB = weights.get(entryKey(b));
		if (!weightA || !weightB) return collator.compare(a.name, b.name);
		return compareLinkWeights(weightA, weightB, a.name, b.name);
	});
	// Promote each candidate ahead of its highest-ranked one-way upstream peer
	// without inflating its global score above unrelated higher-scoring notes.
	for (const entry of [...ordered]) {
		const peers = oneWayUpstreamPeers.get(entryKey(entry));
		if (!peers) continue;
		const currentIndex = ordered.indexOf(entry);
		const earliestPeerIndex = ordered.findIndex((candidate, idx) => idx < currentIndex && peers.has(entryKey(candidate)));
		if (earliestPeerIndex !== -1) {
			ordered.splice(currentIndex, 1);
			ordered.splice(earliestPeerIndex, 0, entry);
		}
	}
	return ordered;
}
