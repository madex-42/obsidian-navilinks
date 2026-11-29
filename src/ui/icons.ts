import { getIconIds, setIcon } from "obsidian";
import { Entry, EntryKind } from "../types";
import { fileKindOf } from "../model/fileTypes";
import { LinkKind } from "../model/outgoing";

export type IconKey =
	| EntryKind
	| "toc"
	| "outgoing"
	| "heading"
	| "external"
	| "media"
	| "canvas"
	| "base"
	| "audio"
	| "video"
	| "document"
	| "createNote"
	| "warning"
	| "chevronDown"
	| "chevronRight"
	| "chevronUp"
	| "chevronLeft"
	| "chevronsUpDown"
	| "triangleLeft"
	| "triangleUp"
	| `h${1 | 2 | 3 | 4 | 5 | 6}`;

/** Preferred Obsidian (Lucide) icon ids with fallbacks for older app versions. */
const CANDIDATES: Record<IconKey, string[]> = {
	note: ["sticky-note", "file-text", "file"],
	file: ["file"],
	canvas: ["layout-dashboard", "network", "file"],
	base: ["database", "table", "file"],
	audio: ["music", "file-audio", "file"],
	video: ["video", "file-video", "file"],
	folder: ["folder"],
	folderNote: ["folder-dot", "notebook", "book-marked", "book-open", "folder"],
	toc: ["align-left", "list"],
	outgoing: ["arrow-down-right", "external-link", "link"],
	heading: ["hash"],
	external: ["globe", "link"],
	media: ["image", "file"],
	document: ["file", "file-text"],
	createNote: ["file-plus", "plus"],
	warning: ["triangle-alert", "alert-triangle", "alert-circle"],
	chevronDown: ["chevron-down"],
	chevronRight: ["chevron-right"],
	chevronUp: ["chevron-up", "arrow-up"],
	chevronLeft: ["chevron-left", "arrow-left"],
	chevronsUpDown: ["chevrons-up-down", "chevron-down"],
	triangleLeft: ["triangle", "play", "arrow-left"],
	triangleUp: ["triangle", "chevron-up", "arrow-up"],
	h1: ["heading-1", "heading"],
	h2: ["heading-2", "heading"],
	h3: ["heading-3", "heading"],
	h4: ["heading-4", "heading"],
	h5: ["heading-5", "heading"],
	h6: ["heading-6", "heading"],
};

let available: Set<string> | null = null;

function isAvailable(id: string): boolean {
	if (!available) available = new Set(getIconIds());
	return available.has(id) || available.has(`lucide-${id}`);
}

export function resolveIcon(key: IconKey): string {
	const candidates = CANDIDATES[key];
	return candidates.find(isAvailable) ?? candidates[candidates.length - 1];
}

function applyTriangleSvg(el: HTMLElement, className: string, points: string): void {
	el.empty();
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", `svg-icon ${className}`);
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("width", "100%");
	svg.setAttribute("height", "100%");
	svg.setAttribute("fill", "currentColor");
	svg.setAttribute("stroke", "none");
	svg.setAttribute("aria-hidden", "true");
	const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
	polygon.setAttribute("points", points);
	svg.appendChild(polygon);
	el.appendChild(svg);
}

export function applyIcon(el: HTMLElement, key: IconKey): void {
	if (key === "triangleLeft") {
		applyTriangleSvg(el, "navilinks-triangle-left", "17,6 7,12 17,18");
		return;
	}
	if (key === "triangleUp") {
		applyTriangleSvg(el, "navilinks-triangle-up", "6,17 12,7 18,17");
		return;
	}
	setIcon(el, resolveIcon(key));
	if (key === "toc") {
		el.firstElementChild?.classList.add("navilinks-icon-mirrored");
	}
}

/** Icon of a list entry; files get an icon of their own type. */
export function iconForEntry(entry: Entry): IconKey {
	if (entry.kind !== "file") return entry.kind;
	switch (fileKindOf(entry.path)) {
		case "canvas":
			return "canvas";
		case "base":
			return "base";
		case "image":
			return "media";
		case "audio":
			return "audio";
		case "video":
			return "video";
		case "pdf":
			return "document";
		default:
			return "file";
	}
}

/** Icon of an outgoing link by type only; unrecognized types have none. */
export function iconForLink(kind: LinkKind): IconKey | null {
	switch (kind) {
		case "note":
			return "note";
		case "folderNote":
			return "folderNote";
		case "heading":
			return "heading";
		case "external":
			return "external";
		case "media":
			return "media";
		case "canvas":
			return "canvas";
		case "base":
			return "base";
		case "document":
			return "document";
		case "brokenNote":
			return "createNote";
		case "brokenOther":
			return "warning";
		default:
			return null;
	}
}
