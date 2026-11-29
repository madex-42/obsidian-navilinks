import {
	BarMode,
	DEFAULT_SETTINGS,
	MAX_BACKLINK_DEPTH,
	MIN_BACKLINK_DEPTH,
	NaviLinksSettings,
} from "./types";

export function clampDepth(value: unknown): number {
	const n = typeof value === "number" ? Math.round(value) : Number.NaN;
	if (Number.isNaN(n)) return DEFAULT_SETTINGS.maxBacklinkDepth;
	return Math.min(MAX_BACKLINK_DEPTH, Math.max(MIN_BACKLINK_DEPTH, n));
}

export function normalizeBarMode(data: { barMode?: unknown; enabled?: unknown }): BarMode {
	if (data.barMode === "add" || data.barMode === "replace" || data.barMode === "off") return data.barMode;
	// Settings saved before bar modes existed only had an on/off switch.
	return data.enabled === false ? "off" : DEFAULT_SETTINGS.barMode;
}

export function parseLineList(value: string): string[] {
	return value
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
}

export function normalizeFolderNoteName(name: string): string {
	return name.trim().replace(/\.md$/i, "");
}

export function parseFolderNoteNames(value: string): string[] {
	return value
		.split("\n")
		.map(normalizeFolderNoteName)
		.filter((line) => line.length > 0);
}

export function normalizeSettings(raw: unknown): NaviLinksSettings {
	const data = (raw && typeof raw === "object" ? raw : {}) as Partial<NaviLinksSettings> & { enabled?: unknown };
	return {
		barMode: normalizeBarMode(data),
		mobileBarEnabled:
			typeof data.mobileBarEnabled === "boolean"
				? data.mobileBarEnabled
				: DEFAULT_SETTINGS.mobileBarEnabled,
		maxBacklinkDepth: clampDepth(data.maxBacklinkDepth ?? DEFAULT_SETTINGS.maxBacklinkDepth),
		excludedPaths: Array.isArray(data.excludedPaths)
			? data.excludedPaths.filter((p): p is string => typeof p === "string")
			: [],
		folderNoteNames: Array.isArray(data.folderNoteNames)
			? data.folderNoteNames
					.filter((p): p is string => typeof p === "string")
					.map(normalizeFolderNoteName)
					.filter((p) => p.length > 0)
			: [...DEFAULT_SETTINGS.folderNoteNames],
		priorityNotes: Array.isArray(data.priorityNotes)
			? data.priorityNotes.filter((p): p is string => typeof p === "string")
			: [...DEFAULT_SETTINGS.priorityNotes],
		includeExternalLinks:
			typeof data.includeExternalLinks === "boolean"
				? data.includeExternalLinks
				: DEFAULT_SETTINGS.includeExternalLinks,
		includeMediaInBacklinks:
			typeof data.includeMediaInBacklinks === "boolean"
				? data.includeMediaInBacklinks
				: DEFAULT_SETTINGS.includeMediaInBacklinks,
	};
}
