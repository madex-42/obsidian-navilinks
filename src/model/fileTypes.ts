export type FileKind = "canvas" | "base" | "image" | "audio" | "video" | "pdf";

const IMAGE = ["png", "jpg", "jpeg", "gif", "svg", "webp", "bmp", "avif"];
const AUDIO = ["mp3", "wav", "m4a", "ogg", "3gp", "flac"];
const VIDEO = ["mp4", "webm", "ogv", "mov", "mkv"];

export const MEDIA_EXTENSIONS = new Set<string>([...IMAGE, ...AUDIO, ...VIDEO]);

export const DOCUMENT_EXTENSIONS = new Set<string>([
	"pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "rtf", "odt", "csv",
]);

const BY_EXTENSION = new Map<string, FileKind>([
	["canvas", "canvas"],
	["base", "base"],
	["pdf", "pdf"],
	...IMAGE.map((ext): [string, FileKind] => [ext, "image"]),
	...AUDIO.map((ext): [string, FileKind] => [ext, "audio"]),
	...VIDEO.map((ext): [string, FileKind] => [ext, "video"]),
]);

export function extensionOfPath(path: string): string {
	const name = path.slice(path.lastIndexOf("/") + 1);
	const dot = name.lastIndexOf(".");
	return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** Kind of a non-note file Obsidian opens; null for markdown and for types it does not open. */
export function fileKindOf(path: string): FileKind | null {
	return BY_EXTENSION.get(extensionOfPath(path)) ?? null;
}

/** True when a non-note file kind belongs in backlinks dropdowns by default (canvas and base). */
export function isBacklinkFileKind(kind: FileKind | null): boolean {
	return kind === "canvas" || kind === "base";
}

/** True when the extension belongs to a file the bar lists and opens (notes included). */
export function isOpenableExtension(extension: string): boolean {
	const ext = extension.toLowerCase();
	return ext === "md" || BY_EXTENSION.has(ext);
}
