import { DOCUMENT_EXTENSIONS, extensionOfPath, MEDIA_EXTENSIONS } from "./fileTypes";
import { ExcludeMatcher } from "./glob";

export type LinkKind =
	| "note"
	| "folderNote"
	| "heading"
	| "external"
	| "media"
	| "canvas"
	| "base"
	| "document"
	| "unknown"
	| "brokenNote"
	| "brokenOther";

export interface RawLink {
	/** Link target as written, e.g. `Note#Heading` or `https://example.com`. */
	link: string;
	displayText?: string;
	/** Zero-based line of the link in the note. */
	line: number;
	/** Zero-based column, to order links on the same line. */
	col?: number;
}

export interface ResolvedTarget {
	path: string;
	extension: string;
	isBackingNote: boolean;
}

export interface OutgoingLink {
	kind: LinkKind;
	label: string;
	link: string;
	line: number;
	targetPath?: string;
}

export interface LinkContext {
	/** Resolves a link path (without subpath) to an existing file. */
	resolve(linkPath: string): ResolvedTarget | null;
	/** Whether a heading or block subpath (`#Heading`) exists in the current note. */
	hasHeading(subpath: string): boolean;
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:|tel:)/i;

function splitLink(link: string): { path: string; subpath: string } {
	const hash = link.indexOf("#");
	if (hash === -1) return { path: link, subpath: "" };
	return { path: link.slice(0, hash), subpath: link.slice(hash) };
}

function kindForExtension(extension: string): LinkKind {
	if (extension === "md") return "note";
	if (extension === "canvas") return "canvas";
	if (extension === "base") return "base";
	if (MEDIA_EXTENSIONS.has(extension)) return "media";
	if (DOCUMENT_EXTENSIONS.has(extension)) return "document";
	return "unknown";
}

const EMBED_SIZE = /^\d+(?:x\d+)?$/i;
const TRAILING_EMBED_SIZE = /^(.*)\|\s*\d+(?:x\d+)?\s*$/i;

/** Strips Obsidian image/embed size suffixes (e.g. `300`, `300x200`, `Title|300`) from embed display text. */
export function stripEmbedSize(displayText?: string): string | undefined {
	if (!displayText) return undefined;
	const trimmed = displayText.trim();
	if (trimmed.length === 0 || EMBED_SIZE.test(trimmed)) return undefined;
	const match = TRAILING_EMBED_SIZE.exec(trimmed);
	if (match) {
		const title = match[1].trim();
		return title.length > 0 ? title : undefined;
	}
	return trimmed;
}

export function classifyLink(raw: RawLink, ctx: LinkContext): OutgoingLink {
	const label = raw.displayText && raw.displayText.length > 0 ? raw.displayText : raw.link;
	const base = { label, link: raw.link, line: raw.line };

	if (EXTERNAL.test(raw.link)) return { ...base, kind: "external" };

	const { path, subpath } = splitLink(raw.link);

	if (path === "") {
		return { ...base, kind: ctx.hasHeading(subpath) ? "heading" : "brokenOther" };
	}

	const target = ctx.resolve(path);
	if (target) {
		const kind = kindForExtension(target.extension.toLowerCase());
		if (kind === "note" && target.isBackingNote) {
			return { ...base, kind: "folderNote", targetPath: target.path };
		}
		return { ...base, kind, targetPath: target.path };
	}

	const ext = extensionOfPath(path);
	const knownFileType =
		MEDIA_EXTENSIONS.has(ext) || DOCUMENT_EXTENSIONS.has(ext) || ext === "canvas" || ext === "base";
	return { ...base, kind: knownFileType ? "brokenOther" : "brokenNote" };
}

/** Identity of a link's target: file plus heading or block, the URL, or the text of a broken link. */
function targetKey(link: OutgoingLink): string {
	if (link.targetPath) return `${link.targetPath}${splitLink(link.link).subpath.toLowerCase()}`;
	return `${link.kind}:${link.link}`;
}

/** Classifies every link in order, drops excluded targets and later links to an already listed target. */
export function buildOutgoing(
	raws: RawLink[],
	ctx: LinkContext,
	excluded: ExcludeMatcher,
): OutgoingLink[] {
	const result: OutgoingLink[] = [];
	const seen = new Set<string>();
	for (const raw of raws) {
		const link = classifyLink(raw, ctx);
		if (link.targetPath && excluded(link.targetPath)) continue;
		const key = targetKey(link);
		if (seen.has(key)) continue;
		seen.add(key);
		result.push(link);
	}
	return result;
}

/** Lenient heading matching: case and punctuation insensitive, last path segment wins. */
export function normalizeHeading(text: string): string {
	return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export function headingExists(subpath: string, headings: string[]): boolean {
	if (subpath.startsWith("#^")) return true;
	const parts = subpath.split("#").filter((part) => part.length > 0);
	const last = parts[parts.length - 1];
	if (!last) return true;
	const wanted = normalizeHeading(last);
	return headings.some((heading) => normalizeHeading(heading) === wanted);
}
