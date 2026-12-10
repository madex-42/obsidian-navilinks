import { App, FileView, Keymap, MarkdownView, TAbstractFile, TFile, UserEvent } from "obsidian";
import type { BarNavigation } from "../host";
import { noteOfEntry } from "../model/folderNote";
import { OutgoingLink } from "../model/outgoing";
import { VaultView } from "../model/vaultAdapter";
import { Entry } from "../types";

interface FileExplorerView {
	revealInFolder?(file: TAbstractFile): void;
}

interface CommandsApi {
	commands?: { executeCommandById(id: string): boolean };
}

export class VaultNavigation {
	constructor(
		private readonly app: App,
		private readonly vault: VaultView,
	) {}

	forView(view: FileView): BarNavigation {
		return {
			activateEntry: (entry, evt) => this.activateEntry(entry, view, evt),
			revealFolder: (path) => this.revealFolder(path),
			scrollToHeading: (line) => this.scrollToHeading(view, line),
			activateLink: (link, evt) => this.activateLink(link, view, evt),
		};
	}

	async openNote(path: string, view: FileView, evt?: UserEvent | null): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) return;
		const pane = Keymap.isModEvent(evt);
		const leaf = pane ? this.app.workspace.getLeaf(pane) : view.leaf;
		await leaf.openFile(file);
	}

	/** Opens a Note, a File or the note backing a Folder Note. Plain Folders open a children list in the UI instead. */
	async activateEntry(entry: Entry, view: FileView, evt?: UserEvent | null): Promise<void> {
		const notePath = noteOfEntry(this.vault, entry);
		if (notePath) await this.openNote(notePath, view, evt);
	}

	/** Reveals a folder in the Files pane (no public API exists, so the file explorer view is used). */
	async revealFolder(path: string): Promise<void> {
		const folder = this.app.vault.getAbstractFileByPath(path);
		if (!folder) return;

		const find = () => this.app.workspace.getLeavesOfType("file-explorer")[0];
		let leaf = find();
		if (!leaf) {
			(this.app as unknown as CommandsApi).commands?.executeCommandById("file-explorer:open");
			leaf = find();
		}
		if (!leaf) return;
		await this.app.workspace.revealLeaf(leaf);
		(leaf.view as unknown as FileExplorerView).revealInFolder?.(folder);
	}

	/** Scrolls to a heading and puts the cursor at the end of its line, without selecting anything. */
	scrollToHeading(view: FileView, line: number): void {
		if (!(view instanceof MarkdownView)) return;
		if (view.getMode() !== "source") {
			view.setEphemeralState({ line });
			return;
		}
		const editor = view.editor;
		const pos = { line, ch: editor.getLine(line).length };
		editor.setCursor(pos);
		editor.scrollIntoView({ from: pos, to: pos }, true);
		editor.focus();
	}

	scrollToLine(view: MarkdownView, line: number): void {
		view.setEphemeralState({ line });
		if (view.getMode() === "source") {
			const pos = { line, ch: 0 };
			view.editor.setCursor(pos);
			view.editor.scrollIntoView({ from: pos, to: pos }, true);
		}
	}

	async activateLink(link: OutgoingLink, view: FileView, evt?: UserEvent | null): Promise<void> {
		if (link.kind === "external") {
			window.open(link.link, "_blank");
			return;
		}
		if (link.kind === "brokenOther") {
			if (view instanceof MarkdownView) this.scrollToLine(view, link.line);
			return;
		}
		const sourcePath = view.file?.path ?? "";
		this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
		// openLinkText is Obsidian's default link behavior, including creating a missing note.
		await this.app.workspace.openLinkText(link.link, sourcePath, Keymap.isModEvent(evt));
	}
}
