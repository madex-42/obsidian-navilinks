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
	/** Priority rules, one per entry: `#tag` or a note name. */
	priorityNotes: string[];
	/** Whether external (web) links are read from the note text and listed. */
	includeExternalLinks: boolean;
	/** Whether media and document files are shown in backlinks dropdowns. */
	includeMediaInBacklinks: boolean;
}

export const MIN_BACKLINK_DEPTH = 1;
export const MAX_BACKLINK_DEPTH = 5;

export const DEFAULT_SETTINGS: NaviLinksSettings = {
	barMode: "replace",
	mobileBarEnabled: true,
	maxBacklinkDepth: 2,
	excludedPaths: [],
	folderNoteNames: ["index"],
	priorityNotes: [],
	includeExternalLinks: true,
	includeMediaInBacklinks: false,
};
