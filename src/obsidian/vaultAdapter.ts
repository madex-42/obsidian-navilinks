import { App, getAllTags, TFile, TFolder } from "obsidian";
import { extensionOfPath, isOpenableExtension } from "../model/fileTypes";
import { parsePriorityRules } from "../model/priority";
import { PriorityRule, ROOT, VaultView } from "../model/vaultAdapter";

export interface VaultSettingsSource {
	folderNoteNames(): string[];
	priorityNotes(): string[];
}

/**
 * {@link VaultView} over the live vault. Backlinks come from an inverted
 * index of `metadataCache.resolvedLinks`, rebuilt lazily after the cache
 * reports `resolved`.
 */
export class ObsidianVault implements VaultView {
	private index: Map<string, Set<string>> | null = null;
	private cachedPriorityRules: PriorityRule[] | null = null;

	constructor(
		private readonly app: App,
		private readonly source: VaultSettingsSource,
	) {}

	folderNoteNames(): string[] {
		return this.source.folderNoteNames();
	}

	priorityRules(): PriorityRule[] {
		if (!this.cachedPriorityRules) {
			this.cachedPriorityRules = parsePriorityRules(this.source.priorityNotes());
		}
		return this.cachedPriorityRules;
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
		this.cachedPriorityRules = null;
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
