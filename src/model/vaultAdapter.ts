/** Path of the vault root, as Obsidian reports it. */
export const ROOT = "/";

/** A marked-parent (hub) rule: values are lowercase; tags have no `#`. */
export interface ParentRule {
	type: "name" | "tag";
	value: string;
}

/** One resolved explicit parent reference declared in a note's frontmatter property. */
export interface ExplicitParentRef {
	property: string;
	path: string;
}

/** One parent-to-child link nesting observed in a note's indented list items. */
export interface ListNestedLinkPair {
	parent: string;
	child: string;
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
	/** Paths of resolved openable targets linked from the given note (unique, no self link). */
	outgoingLinks(notePath: string): string[];
	/** Resolved explicit parent targets from configured frontmatter properties, in declaration order. */
	parentPropertyTargets(notePath: string): ExplicitParentRef[];
	/** Resolved topic/hub parent targets from configured frontmatter properties, in declaration order. */
	topicPropertyTargets?(notePath: string): ExplicitParentRef[];
	/** Configured Folder Note names besides the folder's own name (without `.md`). */
	folderNoteNames(): string[];
	/** Marked parent rules in configured order. */
	parentRules(): ParentRule[];
	/** Tags of a note, lowercase and without `#`. */
	tagsOf(notePath: string): string[];
	/** Whether Folder Note pairing is enabled (defaults to true when omitted). */
	allowFolderNotes?(): boolean;
	/** Direct parent->child link pairs inferred from nested list items inside a note. */
	listNestedLinks?(notePath: string): ListNestedLinkPair[];
}
