import type { BarFileInfo } from "./model/barModel";
import type { ExcludeMatcher } from "./model/glob";
import type { NoteReader } from "./model/noteReader";
import type { OutgoingLink } from "./model/outgoing";
import type { ParentChainStrategy } from "./model/parentChainStrategy";
import type { VaultView } from "./model/vaultAdapter";
import type { Entry, NaviLinksSettings } from "./types";

export interface SettingsHost {
	settings(): NaviLinksSettings;
	updateSettings(patch: Partial<NaviLinksSettings>, opts?: { debounced?: boolean }): Promise<void> | void;
	readonly vault: VaultView;
	excluded(): ExcludeMatcher;
}

export interface BarNavigation {
	activateEntry(entry: Entry, evt?: MouseEvent | KeyboardEvent): Promise<void>;
	revealFolder(path: string): Promise<void>;
	scrollToHeading(line: number): void;
	activateLink(link: OutgoingLink, evt?: MouseEvent | KeyboardEvent): Promise<void>;
}

export interface BarPane {
	readonly containerEl: HTMLElement;
	file(): BarFileInfo | null;
	readonly navigation: BarNavigation;
}

export interface BarHost {
	readonly vault: VaultView;
	readonly notes: NoteReader;
	readonly isPhone: boolean;
	settings(): NaviLinksSettings;
	excluded(): ExcludeMatcher;
	strategy(): ParentChainStrategy;
}
