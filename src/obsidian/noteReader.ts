import { App, TFile } from "obsidian";
import { extractExternalLinks, mergeByLine } from "../model/externalLinks";
import { isBackingNote } from "../model/folderNote";
import { ExcludeMatcher } from "../model/glob";
import { buildOutgoing, headingExists, OutgoingLink, RawLink, stripEmbedSize } from "../model/outgoing";
import { VaultView } from "../model/vaultAdapter";

export interface NoteHeading {
	heading: string;
	level: number;
	line: number;
}

export interface NoteReader {
	headings(file: TFile): NoteHeading[];
	outgoingLinks(file: TFile, includeExternal: boolean, excluded: ExcludeMatcher): Promise<OutgoingLink[]>;
}

/** Reads headings and outgoing links for a note via Obsidian's MetadataCache and Vault. */
export class ObsidianNoteReader implements NoteReader {
	constructor(
		private readonly app: App,
		private readonly vault: VaultView,
	) {}

	headings(file: TFile): NoteHeading[] {
		const raw = this.app.metadataCache.getFileCache(file)?.headings ?? [];
		return raw.map((h) => ({
			heading: h.heading,
			level: h.level,
			line: h.position.start.line,
		}));
	}

	async outgoingLinks(
		file: TFile,
		includeExternal: boolean,
		excluded: ExcludeMatcher,
	): Promise<OutgoingLink[]> {
		const external =
			includeExternal && file.extension === "md" ? await this.readExternalLinks(file) : [];
		return this.collectLinks(file, external, excluded);
	}

	private async readExternalLinks(file: TFile): Promise<RawLink[]> {
		try {
			return extractExternalLinks(await this.app.vault.cachedRead(file));
		} catch {
			return [];
		}
	}

	private collectLinks(file: TFile, external: RawLink[], excluded: ExcludeMatcher): OutgoingLink[] {
		const cache = this.app.metadataCache.getFileCache(file);
		const headings = (cache?.headings ?? []).map((h) => h.heading);
		const cached: RawLink[] = (cache?.links ?? []).map((link) => ({
			link: link.link,
			displayText: link.displayText,
			line: link.position.start.line,
			col: link.position.start.col,
		}));
		// Embedded files count as links too; their order follows the note.
		const embedded: RawLink[] = (cache?.embeds ?? []).map((embed) => ({
			link: embed.link,
			displayText: stripEmbedSize(embed.displayText),
			line: embed.position.start.line,
			col: embed.position.start.col,
		}));
		const raws = mergeByLine(mergeByLine(cached, embedded), external);
		return buildOutgoing(
			raws,
			{
				resolve: (linkPath) => {
					const target = this.app.metadataCache.getFirstLinkpathDest(linkPath, file.path);
					if (!target) return null;
					return {
						path: target.path,
						extension: target.extension,
						isBackingNote: isBackingNote(this.vault, target.path),
					};
				},
				hasHeading: (subpath) => headingExists(subpath, headings),
			},
			excluded,
		);
	}
}
