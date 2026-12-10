import { App, getAllTags, TFile, TFolder } from "obsidian";
import { extensionOfPath, isOpenableExtension } from "../model/fileTypes";
import { parseParentRules } from "../model/parentRules";
import { ExplicitParentRef, ListNestedLinkPair, ParentRule, ROOT, VaultView } from "../model/vaultAdapter";

function toLowerPropSet(props: string[]): Set<string> {
	return new Set(props.map((prop) => prop.trim().toLowerCase()).filter((prop) => prop.length > 0));
}

export interface VaultSettingsSource {
	folderNoteNames(): string[];
	parentProperties(): string[];
	topicProperties(): string[];
	parentNotes(): string[];
}

/**
 * {@link VaultView} over the live vault. Backlinks come from an inverted
 * index of `metadataCache.resolvedLinks`, rebuilt lazily after the cache
 * reports `resolved`.
 */
export class ObsidianVault implements VaultView {
	private index: Map<string, Set<string>> | null = null;
	private cachedParentProperties: Set<string> | null = null;
	private cachedTopicProperties: Set<string> | null = null;
	private cachedParentRules: ParentRule[] | null = null;
	private cachedListNestedLinks = new Map<string, ListNestedLinkPair[]>();

	constructor(
		private readonly app: App,
		private readonly source: VaultSettingsSource,
	) {}

	folderNoteNames(): string[] {
		return this.source.folderNoteNames();
	}

	parentRules(): ParentRule[] {
		if (!this.cachedParentRules) {
			this.cachedParentRules = parseParentRules(this.source.parentNotes());
		}
		return this.cachedParentRules;
	}

	tagsOf(notePath: string): string[] {
		const file = this.app.vault.getAbstractFileByPath(notePath);
		if (!(file instanceof TFile)) return [];
		const cache = this.app.metadataCache.getFileCache(file);
		const tags = cache ? (getAllTags(cache) ?? []) : [];
		return tags.map((tag) => tag.replace(/^#/, "").toLowerCase());
	}

	invalidate(): void {
		this.index = null;
		this.cachedParentProperties = null;
		this.cachedTopicProperties = null;
		this.cachedParentRules = null;
		this.cachedListNestedLinks.clear();
	}

	isFolder(path: string): boolean {
		if (path === ROOT) return true;
		return this.app.vault.getAbstractFileByPath(path) instanceof TFolder;
	}

	isNote(path: string): boolean {
		const file = this.app.vault.getAbstractFileByPath(path);
		return file instanceof TFile && file.extension === "md";
	}

	isFile(path: string): boolean {
		const file = this.app.vault.getAbstractFileByPath(path);
		return file instanceof TFile && file.extension !== "md";
	}

	children(folderPath: string): string[] {
		const folder =
			folderPath === ROOT ? this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(folderPath);
		return folder instanceof TFolder ? folder.children.map((child) => child.path) : [];
	}

	backlinks(notePath: string): string[] {
		const sources = this.getIndex().get(notePath);
		return sources ? [...sources] : [];
	}

	outgoingLinks(notePath: string): string[] {
		const targets = this.app.metadataCache.resolvedLinks[notePath];
		if (!targets) return [];
		const out: string[] = [];
		for (const target of Object.keys(targets)) {
			if (target === notePath) continue;
			if (!isOpenableExtension(extensionOfPath(target))) continue;
			out.push(target);
		}
		return out;
	}

	parentPropertyTargets(notePath: string): ExplicitParentRef[] {
		return this.resolvePropertyTargets(notePath, this.getParentProperties());
	}

	topicPropertyTargets(notePath: string): ExplicitParentRef[] {
		return this.resolvePropertyTargets(notePath, this.getTopicProperties());
	}

	listNestedLinks(notePath: string): ListNestedLinkPair[] {
		const cached = this.cachedListNestedLinks.get(notePath);
		if (cached) return cached;
		const pairs = this.computeListNestedLinks(notePath);
		this.cachedListNestedLinks.set(notePath, pairs);
		return pairs;
	}

	private resolvePropertyTargets(notePath: string, configured: Set<string>): ExplicitParentRef[] {
		if (configured.size === 0) return [];
		const file = this.app.vault.getAbstractFileByPath(notePath);
		if (!(file instanceof TFile)) return [];
		const fmLinks = this.app.metadataCache.getFileCache(file)?.frontmatterLinks;
		if (!fmLinks || fmLinks.length === 0) return [];
		const seen = new Set<string>();
		const out: ExplicitParentRef[] = [];
		for (const link of fmLinks) {
			const topKey = (link.key.split(".")[0] ?? "").trim();
			if (!configured.has(topKey.toLowerCase())) continue;
			const dest = this.app.metadataCache.getFirstLinkpathDest(link.link, notePath);
			if (!dest || dest.path === notePath || !isOpenableExtension(dest.extension)) continue;
			if (seen.has(dest.path)) continue;
			seen.add(dest.path);
			out.push({ property: topKey, path: dest.path });
		}
		return out;
	}

	private getParentProperties(): Set<string> {
		if (!this.cachedParentProperties) {
			this.cachedParentProperties = toLowerPropSet(this.source.parentProperties());
		}
		return this.cachedParentProperties;
	}

	private getTopicProperties(): Set<string> {
		if (!this.cachedTopicProperties) {
			this.cachedTopicProperties = toLowerPropSet(this.source.topicProperties());
		}
		return this.cachedTopicProperties;
	}

	private computeListNestedLinks(notePath: string): ListNestedLinkPair[] {
		const file = this.app.vault.getAbstractFileByPath(notePath);
		if (!(file instanceof TFile)) return [];
		const cache = this.app.metadataCache.getFileCache(file);
		const listItems = cache?.listItems;
		const links = cache?.links;
		if (!listItems || listItems.length === 0 || !links || links.length === 0) return [];

		const targetsByLine = new Map<number, string[]>();
		for (const link of links) {
			const dest = this.app.metadataCache.getFirstLinkpathDest(link.link, notePath);
			if (!dest || dest.path === notePath || !isOpenableExtension(dest.extension)) continue;
			const line = link.position.start.line;
			let list = targetsByLine.get(line);
			if (!list) {
				list = [];
				targetsByLine.set(line, list);
			}
			if (!list.includes(dest.path)) list.push(dest.path);
		}

		const parentLineByLine = new Map<number, number>();
		for (const item of listItems) {
			parentLineByLine.set(item.position.start.line, item.parent);
		}

		const seen = new Set<string>();
		const pairs: ListNestedLinkPair[] = [];
		for (const item of listItems) {
			if (item.parent < 0) continue;
			const childTargets = targetsByLine.get(item.position.start.line);
			if (!childTargets || childTargets.length === 0) continue;

			// Walk up to the nearest ancestor list item that contains a resolved link
			let ancestorLine = item.parent;
			let parentTargets: string[] | undefined;
			const visitedLines = new Set<number>([item.position.start.line]);
			while (ancestorLine >= 0 && !visitedLines.has(ancestorLine)) {
				visitedLines.add(ancestorLine);
				const found = targetsByLine.get(ancestorLine);
				if (found && found.length > 0) {
					parentTargets = found;
					break;
				}
				ancestorLine = parentLineByLine.get(ancestorLine) ?? -1;
			}
			if (!parentTargets) continue;

			for (const parent of parentTargets) {
				for (const child of childTargets) {
					if (parent === child) continue;
					const pairKey = `${parent}=>${child}`;
					if (seen.has(pairKey)) continue;
					seen.add(pairKey);
					pairs.push({ parent, child });
				}
			}
		}

		return pairs;
	}

	private getIndex(): Map<string, Set<string>> {
		if (this.index) return this.index;
		const index = new Map<string, Set<string>>();
		for (const [source, targets] of Object.entries(this.app.metadataCache.resolvedLinks)) {
			if (!isOpenableExtension(extensionOfPath(source))) continue;
			for (const target of Object.keys(targets)) {
				if (target === source) continue;
				let set = index.get(target);
				if (!set) {
					set = new Set();
					index.set(target, set);
				}
				set.add(source);
			}
		}
		this.index = index;
		return index;
	}
}
