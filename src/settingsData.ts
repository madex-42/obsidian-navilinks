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

function sanitizeLineList(
	raw: unknown,
	fallback: readonly string[],
	transform: (item: string) => string = (item) => item.trim(),
): string[] {
	if (!Array.isArray(raw)) return [...fallback];
	return raw
		.filter((item): item is string => typeof item === "string")
		.map(transform)
		.filter((item) => item.length > 0);
}

function mergeUniqueCaseInsensitive(base: string[], extra: string[]): string[] {
	if (extra.length === 0) return base;
	const seen = new Set(base.map((item) => item.toLowerCase()));
	const merged = [...base];
	for (const item of extra) {
		const lower = item.toLowerCase();
		if (seen.has(lower)) continue;
		seen.add(lower);
		merged.push(item);
	}
	return merged;
}

export function hasLegacyPriorityNotes(raw: unknown): boolean {
	return Boolean(raw && typeof raw === "object" && "priorityNotes" in raw);
}

export function normalizeSettings(raw: unknown): NaviLinksSettings {
	const data = (raw && typeof raw === "object" ? raw : {}) as Partial<NaviLinksSettings> & {
		enabled?: unknown;
		priorityNotes?: unknown;
	};
	const baseParentNotes = sanitizeLineList(data.parentNotes, DEFAULT_SETTINGS.parentNotes);
	const legacyPriorityNotes = sanitizeLineList(data.priorityNotes, []);
	return {
		barMode: normalizeBarMode(data),
		mobileBarEnabled:
			typeof data.mobileBarEnabled === "boolean"
				? data.mobileBarEnabled
				: DEFAULT_SETTINGS.mobileBarEnabled,
		maxBacklinkDepth: clampDepth(data.maxBacklinkDepth ?? DEFAULT_SETTINGS.maxBacklinkDepth),
		excludedPaths: sanitizeLineList(data.excludedPaths, DEFAULT_SETTINGS.excludedPaths),
		folderNoteNames: sanitizeLineList(
			data.folderNoteNames,
			DEFAULT_SETTINGS.folderNoteNames,
			normalizeFolderNoteName,
		),
		parentProperties: sanitizeLineList(data.parentProperties, DEFAULT_SETTINGS.parentProperties),
		topicProperties: sanitizeLineList(data.topicProperties, DEFAULT_SETTINGS.topicProperties),
		parentNotes: mergeUniqueCaseInsensitive(baseParentNotes, legacyPriorityNotes),
		backlinkClickOpensSelector:
			typeof data.backlinkClickOpensSelector === "boolean"
				? data.backlinkClickOpensSelector
				: DEFAULT_SETTINGS.backlinkClickOpensSelector,
		includeExternalLinks:
			typeof data.includeExternalLinks === "boolean"
				? data.includeExternalLinks
				: DEFAULT_SETTINGS.includeExternalLinks,
		includeMediaInBacklinks:
			typeof data.includeMediaInBacklinks === "boolean"
				? data.includeMediaInBacklinks
				: DEFAULT_SETTINGS.includeMediaInBacklinks,
		colorfulTocHeadings:
			typeof data.colorfulTocHeadings === "boolean"
				? data.colorfulTocHeadings
				: DEFAULT_SETTINGS.colorfulTocHeadings,
		...(typeof data.parentChainStrategy === "string" && data.parentChainStrategy.trim().length > 0
			? { parentChainStrategy: data.parentChainStrategy.trim() }
			: {}),
	};
}
