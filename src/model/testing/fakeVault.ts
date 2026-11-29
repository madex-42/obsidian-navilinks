import { parsePriorityRules } from "../priority";
import { PriorityRule, VaultView } from "../vaultAdapter";

export interface FakeVaultOptions {
	/** Priority rules as configured lines (`#tag` or a note name). */
	priority?: string[];
	/** Tags by note path, without `#`. */
	tags?: Record<string, string[]>;
}

/** In-memory vault for unit tests. Paths ending in `.md` are notes; paths ending in `/` are folders. */
export class FakeVault implements VaultView {
	private readonly folders = new Set<string>(["/"]);
	private readonly notes = new Set<string>();
	private readonly order = new Map<string, string[]>();
	private readonly links = new Map<string, string[]>();
	private readonly rules: PriorityRule[];

	constructor(
		paths: string[],
		links: Record<string, string[]> = {},
		private readonly names: string[] = [],
		private readonly options: FakeVaultOptions = {},
	) {
		this.rules = parsePriorityRules(options.priority ?? []);
		for (const raw of paths) {
			const isFolder = raw.endsWith("/");
			const path = isFolder ? raw.slice(0, -1) : raw;
			this.add(path, isFolder);
		}
		for (const [source, targets] of Object.entries(links)) this.links.set(source, targets);
	}

	private add(path: string, isFolder: boolean): void {
		const parts = path.split("/");
		for (let i = 1; i < parts.length; i++) this.register(parts.slice(0, i).join("/"), true);
		this.register(path, isFolder);
	}

	private register(path: string, isFolder: boolean): void {
		if (isFolder ? this.folders.has(path) : this.notes.has(path)) return;
		if (isFolder) this.folders.add(path);
		else this.notes.add(path);
		const idx = path.lastIndexOf("/");
		const parent = idx === -1 ? "/" : path.slice(0, idx);
		const list = this.order.get(parent) ?? [];
		list.push(path);
		this.order.set(parent, list);
	}

	isFolder(path: string): boolean {
		return this.folders.has(path);
	}

	isNote(path: string): boolean {
		return this.notes.has(path) && path.toLowerCase().endsWith(".md");
	}

	isFile(path: string): boolean {
		return this.notes.has(path) && !path.toLowerCase().endsWith(".md");
	}

	children(folderPath: string): string[] {
		return [...(this.order.get(folderPath) ?? [])];
	}

	backlinks(notePath: string): string[] {
		const out: string[] = [];
		for (const [source, targets] of this.links) {
			if (source !== notePath && targets.includes(notePath)) out.push(source);
		}
		return out;
	}

	folderNoteNames(): string[] {
		return this.names;
	}

	priorityRules(): PriorityRule[] {
		return this.rules;
	}

	tagsOf(notePath: string): string[] {
		return this.options.tags?.[notePath] ?? [];
	}
}
