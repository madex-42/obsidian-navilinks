/** Path of the vault root, as Obsidian reports it. */
export const ROOT = "/";

/** A priority rule: entries matching it are sorted above all others. Values are lowercase; tags have no `#`. */
export interface PriorityRule {
	type: "name" | "tag";
	value: string;
}

/**
 * What the model needs to know about the vault. Paths are vault-relative
 * (`Folder/Note.md`); the root is {@link ROOT}.
 */
export interface VaultView {
	isFolder(path: string): boolean;
	/** True for markdown note files. */
	isNote(path: string): boolean;
	/** True for non-markdown files (the model only lists the types Obsidian opens). */
	isFile(path: string): boolean;
	/** Direct children paths of a folder, in Obsidian's own order. */
	children(folderPath: string): string[];
	/** Paths of the notes that link to the given note (unique, no self link). */
	backlinks(notePath: string): string[];
	/** Configured Folder Note names besides the folder's own name (without `.md`). */
	folderNoteNames(): string[];
	/** Priority rules in configured order. */
	priorityRules(): PriorityRule[];
	/** Tags of a note, lowercase and without `#`. */
	tagsOf(notePath: string): string[];
}
