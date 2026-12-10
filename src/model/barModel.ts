import { Entry, NaviLinksSettings } from "../types";
import { strategy as releasedStrategy } from "../parentChainStrategy/strategy";
import { isOpenableExtension } from "./fileTypes";
import { entryOfPath, folderEntry, parentPath } from "./folderNote";
import { ExcludeMatcher } from "./glob";
import { OutgoingLink } from "./outgoing";
import { ChainStep, ParentChainStrategy } from "./parentChainStrategy";
import { canExpandUpward, folderAncestors, isCurrentNoteInactive, listFolderEntries } from "./siblings";
import { ROOT, VaultView } from "./vaultAdapter";

export type BarMountMode = "add" | "replace" | "phone";

export interface BarFileInfo {
	path: string;
	extension: string;
}

export interface BarModel {
	mountMode: BarMountMode;
	current: Entry;
	currentParentPath: string;
	isCurrentInactive: boolean;
	chain: ChainStep[];
	hasEarlierBacklinks: boolean;
	links: OutgoingLink[];
}

export interface ResolveBarModelParams {
	file: BarFileInfo | null;
	isPhone: boolean;
	settings: NaviLinksSettings;
	vault: VaultView;
	excluded: ExcludeMatcher;
	extraBacklinkSteps: number;
	internalOutgoingLinks: () => OutgoingLink[];
	parentChainStrategy?: ParentChainStrategy;
}

/** Resolves all domain data needed to render a note pane's navigation bar, or null when the bar should be hidden. */
export function resolveBarModel(params: ResolveBarModelParams): BarModel | null {
	const { file, isPhone, settings, vault, excluded, extraBacklinkSteps } = params;
	const disabled = isPhone ? !settings.mobileBarEnabled : settings.barMode === "off";
	if (disabled || !file || !isOpenableExtension(file.extension) || excluded(file.path)) {
		return null;
	}

	const current = entryOfPath(vault, file.path);
	const links = current.kind !== "file" ? params.internalOutgoingLinks() : [];

	const totalDepth = settings.maxBacklinkDepth + extraBacklinkSteps;
	const activeStrategy = params.parentChainStrategy ?? releasedStrategy;
	const fullChain = activeStrategy.buildChain(
		vault,
		current,
		totalDepth + 1,
		excluded,
		settings.includeMediaInBacklinks,
	);
	const chain = fullChain.slice(0, totalDepth);
	const hasEarlierBacklinks = chain.length > 0 && fullChain.length > chain.length;

	return {
		mountMode: isPhone ? "phone" : settings.barMode === "add" ? "add" : "replace",
		current,
		currentParentPath: parentPath(current.path),
		isCurrentInactive: isCurrentNoteInactive(vault, current, excluded),
		chain,
		hasEarlierBacklinks,
		links,
	};
}

export interface FolderUpwardNavigation {
	canExpand(folderPath: string): boolean;
	folderEntry(folderPath: string): Entry;
	expand(folderPath: string): { nextRoot: string; autoExpand: string[] };
	expandAll(): { nextRoot: string; autoExpand: string[] };
}

/** Builds a folder-listing callback bound to the current vault, exclude matcher, and media visibility. */
export function createFolderLoader(
	vault: VaultView,
	excluded: ExcludeMatcher,
	includeMedia: boolean,
): (folderPath: string) => Entry[] {
	return (folderPath) => listFolderEntries(vault, folderPath, excluded, includeMedia);
}

/** Builds upward-expansion rules for a folder tree rooted at a note's parent folder. */
export function createUpwardNavigation(vault: VaultView, currentPath: string): FolderUpwardNavigation {
	return {
		canExpand: (folderPath) => canExpandUpward(folderPath),
		folderEntry: (folderPath) => folderEntry(vault, folderPath),
		expand: (folderPath) => {
			const nextRoot = parentPath(folderPath);
			const autoExpand = folderAncestors(currentPath).filter((ancestor) => ancestor !== nextRoot);
			return { nextRoot, autoExpand };
		},
		expandAll: () => ({
			nextRoot: ROOT,
			autoExpand: folderAncestors(currentPath).filter((ancestor) => ancestor !== ROOT),
		}),
	};
}
