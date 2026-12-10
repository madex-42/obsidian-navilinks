import { Entry } from "../types";
import { fileKindOf, isBacklinkFileKind } from "./fileTypes";
import { ExcludeMatcher } from "./glob";
import { ROOT, VaultView } from "./vaultAdapter";

export function parentPath(path: string): string {
	const idx = path.lastIndexOf("/");
	return idx <= 0 ? ROOT : path.slice(0, idx);
}

export function baseName(path: string): string {
	const idx = path.lastIndexOf("/");
	return idx === -1 ? path : path.slice(idx + 1);
}

export function noteName(path: string): string {
	return baseName(path).replace(/\.md$/i, "");
}

export function fileName(path: string): string {
	const name = baseName(path);
	const dot = name.lastIndexOf(".");
	return dot <= 0 ? name : name.slice(0, dot);
}

export function entryKey(entry: Entry): string {
	return `${entry.kind}:${entry.path}`;
}

/**
 * Path of the note backing a folder: a note directly inside it named like the
 * folder (wins) or like one of the configured Folder Note names. Names compare
 * case-insensitively.
 */
export function folderNotePath(vault: VaultView, folderPath: string): string | null {
	if (folderPath === ROOT || vault.allowFolderNotes?.() === false) return null;
	const notes = vault.children(folderPath).filter((child) => vault.isNote(child));
	if (notes.length === 0) return null;

	const find = (name: string) => {
		const wanted = name.replace(/\.md$/i, "").trim().toLowerCase();
		if (wanted.length === 0) return undefined;
		return notes.find((note) => noteName(note).toLowerCase() === wanted);
	};

	const same = find(baseName(folderPath));
	if (same) return same;
	for (const name of vault.folderNoteNames()) {
		const match = find(name);
		if (match) return match;
	}
	return null;
}

export function isFolderNote(vault: VaultView, folderPath: string): boolean {
	return folderNotePath(vault, folderPath) !== null;
}

/** True when the note is the backing note of its own parent folder. */
export function isBackingNote(vault: VaultView, notePath: string): boolean {
	const parent = parentPath(notePath);
	return parent !== ROOT && folderNotePath(vault, parent) === notePath;
}

export function folderEntry(vault: VaultView, folderPath: string): Entry {
	return {
		kind: isFolderNote(vault, folderPath) ? "folderNote" : "folder",
		path: folderPath,
		name: baseName(folderPath),
	};
}

export function noteEntry(notePath: string): Entry {
	return { kind: "note", path: notePath, name: noteName(notePath) };
}

export function fileEntry(path: string): Entry {
	return { kind: "file", path, name: fileName(path) };
}

/** True for a non-note file the bar lists and opens (canvas, base, image, audio, video, pdf). */
export function isListedFile(vault: VaultView, path: string): boolean {
	return vault.isFile(path) && fileKindOf(path) !== null;
}

/** True for a non-note file listed in backlinks dropdowns when media and documents are hidden. */
export function isBacklinkListedFile(vault: VaultView, path: string): boolean {
	return vault.isFile(path) && isBacklinkFileKind(fileKindOf(path));
}

/** Entry for any path. A Folder Note's backing note maps to the Folder Note entry. */
export function entryOfPath(vault: VaultView, path: string): Entry {
	if (vault.isFolder(path)) return folderEntry(vault, path);
	if (!vault.isNote(path) && vault.isFile(path)) return fileEntry(path);
	if (isBackingNote(vault, path)) return folderEntry(vault, parentPath(path));
	return noteEntry(path);
}

/** The file an entry opens; null for a plain Folder, which opens a children list instead. */
export function noteOfEntry(vault: VaultView, entry: Entry): string | null {
	if (entry.kind === "note" || entry.kind === "file") return entry.path;
	if (entry.kind === "folderNote") return folderNotePath(vault, entry.path);
	return null;
}

/** True when the entry, or the note backing it, is excluded. */
export function isEntryExcluded(vault: VaultView, entry: Entry, excluded: ExcludeMatcher): boolean {
	if (excluded(entry.path)) return true;
	if (entry.kind === "folderNote") {
		const backing = folderNotePath(vault, entry.path);
		return backing !== null && excluded(backing);
	}
	return false;
}

/**
 * Folder that holds an entry. For a Folder or Folder Note it is the parent of
 * its folder (the note and folder are one entity). The vault root is never an
 * entry, so top-level items have no holder.
 */
export function holdingFolder(vault: VaultView, entry: Entry): Entry | null {
	const parent = parentPath(entry.path);
	if (parent === ROOT || !vault.isFolder(parent)) return null;
	return folderEntry(vault, parent);
}
