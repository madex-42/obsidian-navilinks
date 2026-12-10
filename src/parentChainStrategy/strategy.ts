// Copied from src/internal/strategies/neighborhood-specificity-v2/strategy.ts — do not edit directly.
// Run `npm run select-release-strategy -- <strategy-id>` to update or switch the released strategy.
import { Entry } from "../types";
import {
	entryKey,
	entryOfPath,
	folderEntry,
	holdingFolder,
	isEntryExcluded,
	noteOfEntry,
	parentPath,
} from "../model/folderNote";
import { ExcludeMatcher } from "../model/glob";
import {
	eligibleBacklinkEntries,
	eligibleExplicitParentEntries,
	eligibleOutgoingEntries,
	eligibleTopicParentEntries,
	ExplicitParentMeta,
	formatWeightNumber,
	TopicParentMeta,
} from "../model/linkCandidates";
import { buildGreedyChain, ChainStep, ParentChainStrategy, RankedCandidate } from "../model/parentChainStrategy";
import { parentRuleRank } from "../model/parentRules";
import { ROOT, VaultView } from "../model/vaultAdapter";

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

interface CandidateData {
	entry: Entry;
	key: string;
	explicitMeta: ExplicitParentMeta | null;
	topicMeta: TopicParentMeta | null;
	isDirectBacklink: boolean;
	isHoldingFolder: boolean;
	isFolderNote: boolean;
	isMarkedParent: boolean;
	outgoingKeys: Set<string>;
	backlinkKeys: Set<string>;
	explicitParentKeys: Set<string>;
	topicParentKeys: Set<string>;
	/** Direct backlink keys of subject whose markdown list indents subject under this candidate. */
	listNestingSources: Set<string>;
}

function folderPathOf(vault: VaultView, entry: Entry): string {
	if (entry.kind === "folder" || entry.kind === "folderNote") {
		return vault.isFolder(entry.path) ? entry.path : ROOT;
	}
	const idx = entry.path.lastIndexOf("/");
	if (idx === -1) return ROOT;
	const dir = entry.path.slice(0, idx);
	return vault.isFolder(dir) ? dir : ROOT;
}

function folderDepthOf(folderPath: string): number {
	if (folderPath === ROOT || folderPath === "") return 0;
	return folderPath.split("/").length;
}

/**
 * Returns how many folder levels `candidateFolder` sits strictly above `subjectFolder`
 * along the subject's ancestor folder chain, or 0 if not a strict ancestor.
 */
function ancestorFolderLevelsUp(subjectFolder: string, candidateFolder: string): number {
	if (subjectFolder === ROOT || candidateFolder === subjectFolder) return 0;
	if (candidateFolder === ROOT) return folderDepthOf(subjectFolder);
	if (subjectFolder.startsWith(`${candidateFolder}/`)) {
		return folderDepthOf(subjectFolder) - folderDepthOf(candidateFolder);
	}
	return 0;
}

function isWithinFolderSubtree(vault: VaultView, entry: Entry, folderPath: string): boolean {
	if (folderPath === ROOT) return true;
	const entryFolder = folderPathOf(vault, entry);
	return entryFolder === folderPath || entryFolder.startsWith(`${folderPath}/`);
}

/**
 * Returns the folder-tree distance (steps up from `subjectFolder` to the lowest common
 * ancestor + steps down to `candidateFolder`) when `candidateFolder` sits in a disjoint
 * folder branch (neither same folder, nor ancestor, nor descendant of `subjectFolder`),
 * or 0 otherwise.
 */
function crossBranchFolderDistance(subjectFolder: string, candidateFolder: string): number {
	if (subjectFolder === ROOT || candidateFolder === ROOT) return 0;
	if (candidateFolder === subjectFolder) return 0;
	if (subjectFolder.startsWith(`${candidateFolder}/`)) return 0;
	if (candidateFolder.startsWith(`${subjectFolder}/`)) return 0;

	const subParts = subjectFolder.split("/");
	const candParts = candidateFolder.split("/");
	let common = 0;
	while (common < subParts.length && common < candParts.length && subParts[common] === candParts[common]) {
		common++;
	}
	return subParts.length - common + (candParts.length - common);
}

function collectCandidates(
	vault: VaultView,
	subject: Entry,
	excluded: ExcludeMatcher,
	includeMedia: boolean,
): {
	subjectKey: string;
	candidates: CandidateData[];
	subjectBacklinkKeys: Set<string>;
	subjectOutgoingKeys: Set<string>;
	subjectExplicitKeys: Set<string>;
	subjectTopicKeys: Set<string>;
} {
	const subjectKey = entryKey(subject);
	const byKey = new Map<string, Entry>();
	const explicitInfo = new Map<string, ExplicitParentMeta>();
	const topicInfo = new Map<string, TopicParentMeta>();
	const subjectTopicKeys = new Set<string>();
	const directBacklinkKeys = new Set<string>();

	for (const ref of eligibleExplicitParentEntries(vault, subject, excluded, includeMedia)) {
		const key = entryKey(ref.entry);
		byKey.set(key, ref.entry);
		explicitInfo.set(key, { property: ref.property, order: ref.order });
	}
	for (const ref of eligibleTopicParentEntries(vault, subject, excluded, includeMedia)) {
		const key = entryKey(ref.entry);
		subjectTopicKeys.add(key);
		if (explicitInfo.has(key)) continue;
		byKey.set(key, ref.entry);
		topicInfo.set(key, { property: ref.property, order: ref.order });
	}
	const directBacklinks = eligibleBacklinkEntries(vault, subject, excluded, includeMedia);
	for (const entry of directBacklinks) {
		const key = entryKey(entry);
		byKey.set(key, entry);
		directBacklinkKeys.add(key);
	}
	const holder = holdingFolder(vault, subject);
	const holderKey = holder && !isEntryExcluded(vault, holder, excluded) ? entryKey(holder) : null;
	if (holder && holderKey) {
		byKey.set(holderKey, holder);
	}
	// Virtual backlink: when the holding folder is a regular (plain) folder, climb ancestor
	// folders until the nearest non-excluded Folder Note is found.
	if (holder && holder.kind === "folder") {
		let cur = parentPath(holder.path);
		while (cur !== ROOT && vault.isFolder(cur)) {
			const ancestor = folderEntry(vault, cur);
			if (ancestor.kind === "folderNote" && !isEntryExcluded(vault, ancestor, excluded)) {
				byKey.set(entryKey(ancestor), ancestor);
				break;
			}
			cur = parentPath(cur);
		}
	}

	// Collect MOC bullet-list nesting: if an upstream direct backlink U indents Subject under C,
	// record U as a list-nesting source for C.
	const listNestingSourcesByParent = new Map<string, Set<string>>();
	if (vault.listNestedLinks) {
		for (const upstream of directBacklinks) {
			const upNotePath = noteOfEntry(vault, upstream);
			if (!upNotePath) continue;
			const upKey = entryKey(upstream);
			for (const pair of vault.listNestedLinks(upNotePath)) {
				const childEntry = entryOfPath(vault, pair.child);
				if (entryKey(childEntry) !== subjectKey) continue;
				const parentEntry = entryOfPath(vault, pair.parent);
				if (isEntryExcluded(vault, parentEntry, excluded)) continue;
				const parentKey = entryKey(parentEntry);
				if (parentKey === subjectKey || parentKey === upKey) continue;
				let sources = listNestingSourcesByParent.get(parentKey);
				if (!sources) {
					sources = new Set<string>();
					listNestingSourcesByParent.set(parentKey, sources);
				}
				sources.add(upKey);
			}
		}
	}

	const subjectOutgoing = eligibleOutgoingEntries(vault, subject, excluded, includeMedia);
	const subjectOutgoingKeys = new Set(subjectOutgoing.map(entryKey));

	const parentRules = vault.parentRules();
	const candidates: CandidateData[] = [];

	for (const [key, entry] of byKey) {
		const outEntries = eligibleOutgoingEntries(vault, entry, excluded, includeMedia);
		const backEntries = eligibleBacklinkEntries(vault, entry, excluded, includeMedia);
		const explicitParents = eligibleExplicitParentEntries(vault, entry, excluded, includeMedia);
		const topicParents = eligibleTopicParentEntries(vault, entry, excluded, includeMedia);
		const pRank = parentRuleRank(vault, entry, parentRules);

		candidates.push({
			entry,
			key,
			explicitMeta: explicitInfo.get(key) ?? null,
			topicMeta: topicInfo.get(key) ?? null,
			isDirectBacklink: directBacklinkKeys.has(key),
			isHoldingFolder: holderKey !== null && key === holderKey,
			isFolderNote: entry.kind === "folderNote",
			isMarkedParent: pRank < parentRules.length,
			outgoingKeys: new Set(outEntries.map(entryKey)),
			backlinkKeys: new Set(backEntries.map(entryKey)),
			explicitParentKeys: new Set(explicitParents.map((r) => entryKey(r.entry))),
			topicParentKeys: new Set(topicParents.map((r) => entryKey(r.entry))),
			listNestingSources: listNestingSourcesByParent.get(key) ?? new Set<string>(),
		});
	}

	return {
		subjectKey,
		candidates,
		subjectBacklinkKeys: directBacklinkKeys,
		subjectOutgoingKeys,
		subjectExplicitKeys: new Set(explicitInfo.keys()),
		subjectTopicKeys,
	};
}

/**
 * Neighborhood Specificity v2:
 * Incorporates all recommendations from docs/Internal/parent-chain-graph-experiments.md:
 * 1. Splits shared neighbors into the 4 directed motifs (C->X->S, S->X->C, both->X, X->both)
 * 2. Holding-folder boundary guard + bounded pure-graph weights below holding+folderNote (+55)
 * 3. MOC bullet-list nesting signal (from VaultView.listNestedLinks)
 * 4. Symmetric-overlap sibling detection (ratios on both->X and X->both)
 * 5. Adamic-Adar cluster gravitation restricted to a narrow tie-breaker (0..+6 on both->X only)
 * 6. Explicit parent: frontmatter authoritative override (+1000)
 */
export const strategy: ParentChainStrategy = {
	id: "neighborhood-specificity-v2",
	name: "Neighborhood Specificity v2 (Experimental)",
	description:
		"Directed shared-link motifs, MOC list nesting, symmetric sibling damping, holding-folder guard, and narrow Adamic-Adar tie-breaker.",
	rankCandidates(
		vault: VaultView,
		subject: Entry,
		excluded: ExcludeMatcher,
		includeMedia = false,
	): RankedCandidate[] {
		const {
			subjectKey,
			candidates,
			subjectBacklinkKeys,
			subjectOutgoingKeys,
			subjectExplicitKeys,
			subjectTopicKeys,
		} = collectCandidates(vault, subject, excluded, includeMedia);

		// Cache neighbor degrees for Adamic-Adar tie-breaker on shared outgoing links
		const degreeCache = new Map<string, number>();
		const entryByKey = new Map<string, Entry>();
		for (const e of eligibleOutgoingEntries(vault, subject, excluded, includeMedia)) {
			entryByKey.set(entryKey(e), e);
		}
		const degreeOf = (neighborKey: string): number => {
			const cached = degreeCache.get(neighborKey);
			if (cached !== undefined) return cached;
			const entry = entryByKey.get(neighborKey);
			if (!entry) {
				degreeCache.set(neighborKey, 2);
				return 2;
			}
			const uniq = new Set<string>();
			for (const e of eligibleOutgoingEntries(vault, entry, excluded, includeMedia)) uniq.add(entryKey(e));
			for (const e of eligibleBacklinkEntries(vault, entry, excluded, includeMedia)) uniq.add(entryKey(e));
			const deg = Math.max(2, uniq.size);
			degreeCache.set(neighborKey, deg);
			return deg;
		};

		const subjectFolder = folderPathOf(vault, subject);
		const parentRules = vault.parentRules();
		const subjectIsMarkedParent = parentRuleRank(vault, subject, parentRules) < parentRules.length;
		const subjectIsFolderNote = subject.kind === "folderNote";
		const subjectOutCount = subjectOutgoingKeys.size;
		const subjectBackCount = subjectBacklinkKeys.size;
		const subjectIsStrongHub = subjectOutCount >= 4 && subjectOutCount >= subjectBackCount * 1.5;

		const isDescendantInSubjectFolder = (c: CandidateData): boolean => {
			if (!subjectIsFolderNote || c.explicitMeta) return false;
			const cFolder = folderPathOf(vault, c.entry);
			return cFolder === subjectFolder || cFolder.startsWith(`${subjectFolder}/`);
		};
		const isLocalFolderNote = (c: CandidateData): boolean => {
			if (!c.isFolderNote) return false;
			if (c.isHoldingFolder) return true;
			if (isDescendantInSubjectFolder(c)) return false;
			const cFolder = folderPathOf(vault, c.entry);
			return ancestorFolderLevelsUp(subjectFolder, cFolder) > 0 || isWithinFolderSubtree(vault, c.entry, subjectFolder);
		};
		const symmetricSiblingKeys = new Set<string>();
		const inferredHubKeys = new Set<string>();
		const penalizedChildOrLowerKeys = new Set<string>();

		const scored = candidates.map((c) => {
			const parts: string[] = [];
			let score = 0;

			// Structural & explicit layers (shared backbone)
			if (c.explicitMeta) {
				score += 1000;
				parts.push(`parent (${c.explicitMeta.property}) +1000`);
			}
			if (c.topicMeta) {
				score += 320;
				parts.push(`topic (${c.topicMeta.property}) +320`);
			}
			if (c.isDirectBacklink) {
				score += 200;
				parts.push("direct +200");
			}
			if (c.isMarkedParent) {
				score += 75;
				parts.push("marked parent +75");
			}
			if (c.isHoldingFolder) {
				score += 30;
				parts.push("holding +30");
			}
			if (isLocalFolderNote(c)) {
				score += 25;
				parts.push("folder note +25");
			}

			// Folder distance penalties:
			// - Ancestor folders: mild penalty so coarser upper-level notes compete less with closer local notes.
			// - Cross-branch folders: heavy penalty when a candidate lives in a disjoint folder branch
			//   (neither same folder, nor ancestor, nor descendant of subjectFolder).
			let isCrossBranch = false;
			if (!c.explicitMeta && !c.topicMeta && !c.isHoldingFolder) {
				const cFolder = folderPathOf(vault, c.entry);
				const levelsUp = ancestorFolderLevelsUp(subjectFolder, cFolder);
				if (levelsUp > 0) {
					const distPen = Math.min(15, levelsUp * 5);
					score -= distPen;
					parts.push(`upper-folder (${levelsUp}) -${formatWeightNumber(distPen)}`);
				} else {
					const branchDist = crossBranchFolderDistance(subjectFolder, cFolder);
					if (branchDist > 0) {
						isCrossBranch = true;
						const branchPen = Math.min(45, 15 + branchDist * 10);
						score -= branchPen;
						parts.push(`cross-branch (${branchDist}) -${formatWeightNumber(branchPen)}`);
					}
				}
			}

			// Directed local-graph signals for direct backlinks
			if (c.isDirectBacklink) {
				const isOneWayDownward = !subjectOutgoingKeys.has(c.key);
				const isListParent = c.listNestingSources.size > 0;

				if (isOneWayDownward) {
					score += 16;
					parts.push("one-way +16");
				}
				if (isListParent) {
					score += 24;
					parts.push(`list-parent (${c.listNestingSources.size}) +24`);
				}

				// Split shared neighbors X (X != S, C) into the 4 directed structural patterns:
				// 1. C -> X -> S (ancestor bridge: X in out(C), X -> S one-way)
				// 2. S -> X -> C (downstream bridge: X in back(C), S -> X one-way)
				// 3. both -> X   (shared outgoing: X in out(S) and out(C))
				// 4. X -> both   (shared backlinks: X in back(S) and back(C))
				let ancestorBridges = 0;
				let downstreamBridges = 0;
				const sharedOutKeys: string[] = [];
				let sharedBack = 0;

				for (const xKey of c.outgoingKeys) {
					if (xKey === subjectKey || xKey === c.key) continue;
					if (subjectBacklinkKeys.has(xKey) && !subjectOutgoingKeys.has(xKey)) ancestorBridges++;
					if (subjectOutgoingKeys.has(xKey)) sharedOutKeys.push(xKey);
				}
				for (const xKey of c.backlinkKeys) {
					if (xKey === subjectKey || xKey === c.key) continue;
					if (subjectOutgoingKeys.has(xKey) && !subjectBacklinkKeys.has(xKey)) downstreamBridges++;
					if (subjectBacklinkKeys.has(xKey)) sharedBack++;
				}

				// 1. Ancestor bridge penalty (C -> X -> S means X is a closer parent than C)
				if (ancestorBridges > 0) {
					const ancPen = Math.min(6, ancestorBridges * 2);
					score -= ancPen;
					parts.push(`ancestor-bridge (${ancestorBridges}) -${formatWeightNumber(ancPen)}`);
				}

				// 2. Downstream bridge penalty (S -> X -> C proves C is below S)
				if (downstreamBridges > 0) {
					const downPen = Math.min(18, downstreamBridges * 6);
					score -= downPen;
					parts.push(`downstream-bridge (${downstreamBridges}) -${formatWeightNumber(downPen)}`);
				}

				// 3 & 4. Symmetric-overlap sibling detection (ratios on both->X and X->both)
				// A subject's own holding Folder Note is structurally its parent container, never a sibling.
				if (!isListParent && !c.explicitMeta && !c.isHoldingFolder) {
					const sOutOther = subjectOutgoingKeys.size - (subjectOutgoingKeys.has(c.key) ? 1 : 0);
					const cOutOther = c.outgoingKeys.size - (c.outgoingKeys.has(subjectKey) ? 1 : 0);
					let outPeerScore = 0;
					if (sharedOutKeys.length > 0 && sOutOther > 0 && cOutOther > 0) {
						const cCoversS = sharedOutKeys.length / sOutOther;
						const sCoversC = sharedOutKeys.length / cOutOther;
						const minCov = Math.min(cCoversS, sCoversC);
						const maxCov = Math.max(cCoversS, sCoversC);
						const symmetry = maxCov > 0 ? minCov / maxCov : 0;
						outPeerScore = minCov * symmetry;
					}

					const sBackOther = subjectBacklinkKeys.size - (subjectBacklinkKeys.has(c.key) ? 1 : 0);
					const cBackOther = c.backlinkKeys.size - (c.backlinkKeys.has(subjectKey) ? 1 : 0);
					const backUnion = sBackOther + cBackOther - sharedBack;
					const backJaccard = backUnion > 0 ? sharedBack / backUnion : 0;

					// Trigger sibling damping:
					// - Mutual links: symmetric outgoing overlap OR strong shared-backlink co-membership
					// - One-way links: only when sharing an upstream backlink AND strong symmetric outgoing overlap
					let sibPen = 0;
					if (!isOneWayDownward) {
						if (outPeerScore >= 0.4) sibPen += outPeerScore * 12;
						if (backJaccard >= 0.5 && sharedBack > 0) sibPen += backJaccard * 6;
					} else if (sharedBack > 0 && sharedOutKeys.length >= 2 && outPeerScore >= 0.6) {
						sibPen += outPeerScore * 12;
					}

					const roundedSibPen = Math.round(Math.min(16, sibPen) * 100) / 100;
					if (roundedSibPen > 0) {
						symmetricSiblingKeys.add(c.key);
						score -= roundedSibPen;
						parts.push(`sibling-sym -${formatWeightNumber(roundedSibPen)}`);
					}
				}

				// 5. Cluster gravitation (Adamic-Adar on both->X only, narrow tie-breaker 0..+8)
				if (sharedOutKeys.length > 0) {
					let aa = 0;
					for (const xKey of sharedOutKeys) {
						aa += 1 / Math.log2(degreeOf(xKey) + 1);
					}
					const aaPts = Math.round(8 * (1 - Math.exp(-aa / 1.5)) * 100) / 100;
					if (aaPts > 0) {
						score += aaPts;
						parts.push(`aa-cluster (${sharedOutKeys.length}) +${formatWeightNumber(aaPts)}`);
					}
				}

				// Hub-role ratio (-8..+8): outlines have out >= back; glossary traps have back >> out
				const outCount = c.outgoingKeys.size;
				const backCount = c.backlinkKeys.size;
				const hubRatio = (outCount + 1) / (outCount + backCount + 2);
				const hubPts = Math.round((hubRatio - 0.5) * 16 * 100) / 100;
				if (hubPts !== 0) {
					score += hubPts;
					parts.push(`hub-ratio ${hubPts >= 0 ? "+" : ""}${formatWeightNumber(hubPts)}`);
				}

				// Mild outgoing-structure reward (0..+6)
				const outlinePts = Math.round(Math.min(6, Math.log2(outCount + 1) * 2) * 100) / 100;
				if (outlinePts > 0) {
					score += outlinePts;
					parts.push(`out (${outCount}) +${formatWeightNumber(outlinePts)}`);
				}

				// Confident inferred hub bonus (+12): narrows the gap between untagged topic hubs
				// and #moc-tagged hubs without rewarding glossary traps or siblings.
				// Strong asymmetric outline hubs (out >= 4 and out >= 1.5 * back) qualify even if
				// the child links back to the hub as a breadcrumb.
				const isStrongOutlineHub = outCount >= 4 && outCount >= backCount * 1.5;

				// Structural child & hub-subject stature penalties:
				// - Notes/subfolders inside a Folder Note subject's own folder subtree are structurally children.
				// - Direct backlinks that declare the subject in their topicProperties/parentProperties without
				//   reciprocation are declared children (frontmatter links indexed in resolvedLinks).
				// - When the subject itself is a Marked Parent, Folder Note, or strong heuristic hub,
				//   lower-stature regular backlinks (plain non-hub notes, mutual children, cross-branch mentions)
				//   are penalized below virtual backlinks (upper Folder Note / holding folder).
				const isDescendantChild = isDescendantInSubjectFolder(c);
				const isDeclaredChild =
					!c.explicitMeta &&
					!c.topicMeta &&
					(c.topicParentKeys.has(subjectKey) || c.explicitParentKeys.has(subjectKey)) &&
					!subjectTopicKeys.has(c.key) &&
					!subjectExplicitKeys.has(c.key);
				const isLowerStatureForHubSubject =
					!c.explicitMeta &&
					!c.topicMeta &&
					!isDescendantChild &&
					!isDeclaredChild &&
					!isListParent &&
					!c.isMarkedParent &&
					!isLocalFolderNote(c) &&
					(subjectIsMarkedParent || subjectIsFolderNote
						? !(isStrongOutlineHub && isOneWayDownward && !isCrossBranch)
						: subjectIsStrongHub && !isStrongOutlineHub && (!isOneWayDownward || isCrossBranch));

				if (isDescendantChild) {
					penalizedChildOrLowerKeys.add(c.key);
					score -= 225;
					parts.push("child-in-folder -225");
				} else if (isDeclaredChild) {
					penalizedChildOrLowerKeys.add(c.key);
					score -= 225;
					parts.push("declared-child -225");
				} else if (isLowerStatureForHubSubject) {
					penalizedChildOrLowerKeys.add(c.key);
					score -= 220;
					parts.push("hub-subject -220");
				}

				if (
					!c.isMarkedParent &&
					!symmetricSiblingKeys.has(c.key) &&
					!penalizedChildOrLowerKeys.has(c.key) &&
					outCount >= 3 &&
					outCount > backCount &&
					(isOneWayDownward || isListParent || c.isHoldingFolder || isStrongOutlineHub)
				) {
					inferredHubKeys.add(c.key);
					score += 12;
					parts.push("inferred-hub +12");
				}
			}

			return {
				candidate: c,
				score: Math.round(score * 100) / 100,
				breakdown: parts.length > 0 ? parts.join(" | ") : "base 0",
			};
		});

		scored.sort((a, b) => {
			if (a.score !== b.score) return b.score - a.score;
			if (
				a.candidate.explicitMeta &&
				b.candidate.explicitMeta &&
				a.candidate.explicitMeta.order !== b.candidate.explicitMeta.order
			) {
				return a.candidate.explicitMeta.order - b.candidate.explicitMeta.order;
			}
			if (
				a.candidate.topicMeta &&
				b.candidate.topicMeta &&
				a.candidate.topicMeta.order !== b.candidate.topicMeta.order
			) {
				return a.candidate.topicMeta.order - b.candidate.topicMeta.order;
			}
			return collator.compare(a.candidate.entry.name, b.candidate.entry.name);
		});

		// Promote downstream intermediate parents ahead of upstream ancestors:
		// - Builds direct upstream edges (A -> B) via list nesting, explicit/topic property, folder containment, or one-way link
		// - Computes transitive reachability (e.g. Home -> Missions -> Apollo) so 2-hop ancestors are recognized
		// - Respects parent class (Marked Parent / Topic Hub 3 > Folder Note 2 > Plain 1), while allowing a Folder Note,
		//   list-nested parent, inferred hub, or one-way intermediate under a virtual topic hub to promote ahead of it
		// - Mutual-link & symmetric-sibling guard: blocks mutual/symmetric siblings unless explicit, topic, or list-nested parent
		// - Holding-folder boundary guard: blocks same-class notes outside the holding folder subtree
		const isPromotable = (c: CandidateData): boolean => c.isDirectBacklink || c.topicMeta !== null;
		const classOf = (c: CandidateData): number =>
			c.isMarkedParent || c.topicMeta !== null ? 3 : isLocalFolderNote(c) ? 2 : 1;
		const candidateByKey = new Map<string, CandidateData>(scored.map((item) => [item.candidate.key, item.candidate]));

		// Direct downward edges among direct backlinks and topic-property candidates: edge A -> B means A is
		// directly upstream of B (or 2-hop strictly one-way A -> M -> B even if M does not link directly to S).
		const directUpstreamOf = new Map<string, Set<string>>();
		for (const itemB of scored) {
			const cB = itemB.candidate;
			if (!isPromotable(cB) || penalizedChildOrLowerKeys.has(cB.key)) continue;
			const parents = new Set<string>();
			for (const itemA of scored) {
				const cA = itemA.candidate;
				if (cA.key === cB.key || !isPromotable(cA) || penalizedChildOrLowerKeys.has(cA.key) || cA.explicitMeta) {
					continue;
				}
				const listDown = cB.listNestingSources.has(cA.key);
				const explicitDown = cB.explicitParentKeys.has(cA.key) && !cA.explicitParentKeys.has(cB.key);
				const topicDown = cB.topicParentKeys.has(cA.key) && !cA.topicParentKeys.has(cB.key);
				const folderSubtreeDown =
					cA.isFolderNote &&
					(cB.topicMeta !== null || cB.isFolderNote) &&
					isWithinFolderSubtree(vault, cB.entry, cA.entry.path) &&
					!(cB.isFolderNote && cB.entry.path === cA.entry.path);
				const oneWayDown = cB.backlinkKeys.has(cA.key) && !cA.backlinkKeys.has(cB.key);
				let twoHopOneWayDown = false;
				if (!listDown && !explicitDown && !topicDown && !folderSubtreeDown && !oneWayDown && !cA.backlinkKeys.has(cB.key)) {
					for (const mKey of cB.backlinkKeys) {
						if (mKey === subjectKey || mKey === cA.key || mKey === cB.key) continue;
						if (cA.outgoingKeys.has(mKey) && !cA.backlinkKeys.has(mKey) && !cB.outgoingKeys.has(mKey)) {
							twoHopOneWayDown = true;
							break;
						}
					}
				}
				if (listDown || explicitDown || topicDown || folderSubtreeDown || oneWayDown || twoHopOneWayDown) {
					parents.add(cA.key);
				}
			}
			if (parents.size > 0) directUpstreamOf.set(cB.key, parents);
		}

		const upstreamByKey = new Map<string, Set<string>>();
		for (const itemB of scored) {
			const cB = itemB.candidate;
			if (!isPromotable(cB) || penalizedChildOrLowerKeys.has(cB.key)) continue;
			const isListParent = cB.listNestingSources.size > 0;
			if (
				(subjectOutgoingKeys.has(cB.key) || symmetricSiblingKeys.has(cB.key)) &&
				!cB.explicitMeta &&
				!cB.topicMeta &&
				!isListParent &&
				!cB.isHoldingFolder
			) {
				continue;
			}

			// BFS upward through directUpstreamOf to find all transitive upstream ancestors
			const reachableAncestors = new Set<string>();
			const queue: string[] = [...(directUpstreamOf.get(cB.key) ?? [])];
			while (queue.length > 0) {
				const ancKey = queue.shift();
				if (!ancKey || ancKey === cB.key || reachableAncestors.has(ancKey)) continue;
				reachableAncestors.add(ancKey);
				for (const nextAnc of directUpstreamOf.get(ancKey) ?? []) {
					if (!reachableAncestors.has(nextAnc)) queue.push(nextAnc);
				}
			}

			const peers = new Set<string>();
			for (const ancKey of reachableAncestors) {
				const cA = candidateByKey.get(ancKey);
				if (!cA || cA.explicitMeta) continue;

				// Parent class check: allow Folder Notes, list-nested parents, confident inferred hubs, and clean
				// one-way intermediates beneath a virtual (non-linking) topic hub to promote ahead of upstream peers,
				// while blocking plain non-hub notes from overtaking higher-class direct parents.
				const isOneWayUnderVirtualTopic =
					cA.topicMeta !== null &&
					!cA.isDirectBacklink &&
					cB.isDirectBacklink &&
					!subjectOutgoingKeys.has(cB.key) &&
					!symmetricSiblingKeys.has(cB.key);
				if (
					classOf(cB) < classOf(cA) &&
					!(isLocalFolderNote(cB) || isListParent || inferredHubKeys.has(cB.key) || isOneWayUnderVirtualTopic)
				) {
					continue;
				}

				// Holding-folder boundary guard
				if (
					cA.isHoldingFolder &&
					classOf(cB) === classOf(cA) &&
					!cB.isHoldingFolder &&
					!cB.listNestingSources.has(cA.key) &&
					!isWithinFolderSubtree(vault, cB.entry, cA.entry.path)
				) {
					continue;
				}

				peers.add(cA.key);
			}
			if (peers.size > 0) upstreamByKey.set(cB.key, peers);
		}

		const ordered = [...scored];
		const promotedNotes = new Map<string, string>();
		for (const item of [...ordered]) {
			const peers = upstreamByKey.get(item.candidate.key);
			if (!peers) continue;
			const curIdx = ordered.indexOf(item);
			const firstPeerIdx = ordered.findIndex((other, idx) => idx < curIdx && peers.has(other.candidate.key));
			if (firstPeerIdx !== -1) {
				const ahead = ordered
					.slice(firstPeerIdx, curIdx)
					.filter((other) => peers.has(other.candidate.key))
					.map((other) => other.candidate.entry.name);
				promotedNotes.set(
					item.candidate.key,
					`Promoted ahead of: ${ahead.join(", ")} (upstream ${ahead.length === 1 ? "peer" : "peers"})`,
				);
				ordered.splice(curIdx, 1);
				ordered.splice(firstPeerIdx, 0, item);
			}
		}

		return ordered.map((item) => {
			const note = promotedNotes.get(item.candidate.key);
			return {
				entry: item.candidate.entry,
				score: item.score,
				breakdown: item.breakdown,
				note,
				badge: note ? "promoted" : undefined,
			};
		});
	},
	buildChain(
		vault: VaultView,
		current: Entry,
		maxDepth: number,
		excluded: ExcludeMatcher,
		includeMedia = false,
	): ChainStep[] {
		return buildGreedyChain(
			(v, s, ex, inc) => this.rankCandidates(v, s, ex, inc),
			vault,
			current,
			maxDepth,
			excluded,
			includeMedia,
		);
	},
};

export const neighborhoodSpecificityV2Strategy = strategy;
