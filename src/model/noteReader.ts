import type { ExcludeMatcher } from "./glob";
import type { OutgoingLink } from "./outgoing";

export interface NoteHeading {
	heading: string;
	level: number;
	line: number;
}

export interface NoteReader {
	headings(notePath: string): NoteHeading[];
	internalOutgoingLinks(notePath: string, excluded: ExcludeMatcher): OutgoingLink[];
	outgoingLinksWithExternal(notePath: string, excluded: ExcludeMatcher): Promise<OutgoingLink[] | null>;
}
