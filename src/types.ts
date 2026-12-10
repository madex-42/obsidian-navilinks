export type EntryKind = "note" | "folder" | "folderNote" | "file";

/**
 * One item of a dropdown list. A Folder Note is a single entry whose `path`
 * is its folder path; opening it opens its backing note. A `file` is any other
 * file Obsidian opens (canvas, base, image, ...); its name drops the extension.
 */
export interface Entry {
	kind: EntryKind;
	path: string;
	name: string;
}

export type BarMode = "add" | "replace" | "off";

export interface NaviLinksSettings {
	barMode: BarMode;
	/** Whether the navigation bar is shown in the view header on phones. */
	mobileBarEnabled: boolean;
	maxBacklinkDepth: number;
	excludedPaths: string[];
	folderNoteNames: string[];
	/** Frontmatter property names whose linked notes are treated as explicit direct parents. */
	parentProperties: string[];
	/** Frontmatter property names whose linked notes are treated as virtual topic/hub parents. */
	topicProperties: string[];
	/** Marked parent rules, one per entry: `#tag` or a note/canvas name. */
	parentNotes: string[];
	/** Whether clicking a selected backlink opens its selector instead of opening the note directly. */
	backlinkClickOpensSelector: boolean;
	/** Whether external (web) links are read from the note text and listed. */
	includeExternalLinks: boolean;
	/** Whether media and document files are shown in backlinks dropdowns. */
	includeMediaInBacklinks: boolean;
	/** Whether TOC heading labels use the active theme's heading colors (--h1-color..--h6-color). */
	colorfulTocHeadings: boolean;
	/** Optional internal-only parent-chain strategy ID; ignored in public builds. */
	parentChainStrategy?: string;
}

export const MIN_BACKLINK_DEPTH = 1;
export const MAX_BACKLINK_DEPTH = 5;

export const DEFAULT_SETTINGS: NaviLinksSettings = {
	barMode: "replace",
	mobileBarEnabled: true,
	maxBacklinkDepth: 2,
	excludedPaths: [],
	folderNoteNames: ["index"],
	parentProperties: ["parent", "parents", "up"],
	topicProperties: [],
	parentNotes: ["#moc"],
	backlinkClickOpensSelector: false,
	includeExternalLinks: true,
	includeMediaInBacklinks: false,
	colorfulTocHeadings: true,
};
