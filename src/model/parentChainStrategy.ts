import { Entry } from "../types";
import { entryKey } from "./folderNote";
import { ExcludeMatcher } from "./glob";
import { VaultView } from "./vaultAdapter";

export interface ChainStep {
	/** The item whose list this dropdown shows. */
	subject: Entry;
	/** Full list with `selected` at index 0 and remaining entries in weighted order. */
	list: Entry[];
	selected: Entry;
	/** The list without the selected item, as shown below `selected` when the dropdown opens. */
	rest: Entry[];
}

export interface RankedCandidate {
	entry: Entry;
	score: number;
	/** Human-readable single-line breakdown for inspection in the Weight Viewer. */
	breakdown: string;
	/** Optional annotation explaining ranking adjustments (e.g., upstream peer promotion). */
	note?: string;
	/** Optional short badge appended to the score label (e.g., "promoted"). */
	badge?: string;
}

/**
 * Shared protocol for all parent-chain strategies.
 * Every strategy owns both per-subject candidate ranking and end-to-end chain resolution.
 */
export interface ParentChainStrategy {
	readonly id: string;
	readonly name: string;
	readonly description: string;
	rankCandidates(
		vault: VaultView,
		subject: Entry,
		excluded: ExcludeMatcher,
		includeMedia?: boolean,
	): RankedCandidate[];
	buildChain(
		vault: VaultView,
		current: Entry,
		maxDepth: number,
		excluded: ExcludeMatcher,
		includeMedia?: boolean,
	): ChainStep[];
}

/**
 * Shared greedy step-by-step chain builder that strategies may reuse:
 * selects the first ranked candidate not yet visited and promotes it to row 0 of `list`.
 */
export function buildGreedyChain(
	rankCandidates: ParentChainStrategy["rankCandidates"],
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
		const weightedList = rankCandidates(vault, subject, excluded, includeMedia).map((c) => c.entry);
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
