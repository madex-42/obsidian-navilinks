import { App, Platform, Plugin, PluginSettingTab, SettingDefinition, SettingDefinitionItem } from "obsidian";
import { getAdvancedSettingDefinitions } from "./extensions";
import type { SettingsHost } from "./host";
import { clampDepth, normalizeBarMode, parseFolderNoteNames, parseLineList } from "./settingsData";
import { MAX_BACKLINK_DEPTH, MIN_BACKLINK_DEPTH, NaviLinksSettings } from "./types";

const BAR_MODE_OPTIONS: Record<string, string> = {
	add: "Add below the path bar",
	replace: "Replace the path bar",
	off: "Off",
};

interface SettingSpec {
	key: keyof NaviLinksSettings;
	definition: SettingDefinition;
	read: (settings: NaviLinksSettings) => unknown;
	write: (value: unknown) => Partial<NaviLinksSettings>;
	debounced?: boolean;
	when?: () => boolean;
}

interface SettingGroupSpec {
	heading: string;
	items: readonly SettingSpec[];
}

function lineListSpec(opts: {
	key: "excludedPaths" | "folderNoteNames" | "parentProperties" | "topicProperties" | "parentNotes";
	name: string;
	desc: string;
	placeholder: string;
	rows: number;
	parse?: (raw: string) => string[];
}): SettingSpec {
	const parse = opts.parse ?? parseLineList;
	return {
		key: opts.key,
		definition: {
			name: opts.name,
			desc: opts.desc,
			control: {
				type: "textarea",
				key: opts.key,
				placeholder: opts.placeholder,
				rows: opts.rows,
			},
		},
		read: (settings) => settings[opts.key].join("\n"),
		write: (value) => ({ [opts.key]: parse(typeof value === "string" ? value : "") }),
		debounced: true,
	};
}

const GENERAL_SPECS: readonly SettingSpec[] = [
	{
		key: "mobileBarEnabled",
		when: () => Platform.isPhone,
		definition: {
			name: "Navigation bar",
			desc: "Show the navigation bar in the view header on phones.",
			control: { type: "toggle", key: "mobileBarEnabled" },
		},
		read: (settings) => settings.mobileBarEnabled,
		write: (value) => ({ mobileBarEnabled: Boolean(value) }),
	},
	{
		key: "barMode",
		when: () => !Platform.isPhone,
		definition: {
			name: "Navigation bar",
			desc: "Add the bar below the path bar, replace the path bar with it, or turn it off.",
			control: { type: "dropdown", key: "barMode", options: BAR_MODE_OPTIONS },
		},
		read: (settings) => settings.barMode,
		write: (value) => ({ barMode: normalizeBarMode({ barMode: value }) }),
	},
	{
		key: "maxBacklinkDepth",
		definition: {
			name: "Backlink selectors",
			desc: "Maximum number of backlink selectors shown left of the current note.",
			control: {
				type: "slider",
				key: "maxBacklinkDepth",
				min: MIN_BACKLINK_DEPTH,
				max: MAX_BACKLINK_DEPTH,
				step: 1,
			},
		},
		read: (settings) => settings.maxBacklinkDepth,
		write: (value) => ({ maxBacklinkDepth: clampDepth(Number(value)) }),
	},
	lineListSpec({
		key: "excludedPaths",
		name: "Excluded paths",
		desc: "Glob patterns, one per line, matched against vault paths. Matching notes and folders are hidden from every dropdown and selector, and notes that match show no bar.",
		placeholder: "Archive/**",
		rows: 5,
	}),
	lineListSpec({
		key: "folderNoteNames",
		name: "Folder note names",
		desc: "Note names, one per line, that make their folder a folder note when the note sits directly inside it (case-insensitive). A note named like its folder always counts.",
		placeholder: "index",
		rows: 3,
		parse: parseFolderNoteNames,
	}),
];

const GROUP_SPECS: readonly SettingGroupSpec[] = [
	{
		heading: "Appearance",
		items: [
			{
				key: "backlinkClickOpensSelector",
				definition: {
					name: "Open backlink selector on click (double click opens a note)",
					desc: "Clicking a selected backlink opens its selector instead of opening the note directly. Click the first item again to open it.",
					control: { type: "toggle", key: "backlinkClickOpensSelector" },
				},
				read: (settings) => settings.backlinkClickOpensSelector,
				write: (value) => ({ backlinkClickOpensSelector: Boolean(value) }),
			},
			{
				key: "includeExternalLinks",
				definition: {
					name: "Outgoing external links",
					desc: "List web links written as [text](https://...) or <https://...> in the outgoing links. Reads the note text; bare URLs are not listed.",
					control: { type: "toggle", key: "includeExternalLinks" },
				},
				read: (settings) => settings.includeExternalLinks,
				write: (value) => ({ includeExternalLinks: Boolean(value) }),
			},
			{
				key: "includeMediaInBacklinks",
				definition: {
					name: "Media and document files in backlinks",
					desc: "Show image, audio, video, and PDF files in backlinks selectors and folders expanded inside them.",
					control: { type: "toggle", key: "includeMediaInBacklinks" },
				},
				read: (settings) => settings.includeMediaInBacklinks,
				write: (value) => ({ includeMediaInBacklinks: Boolean(value) }),
			},
			{
				key: "colorfulTocHeadings",
				definition: {
					name: "Colorful headings in outline/ToC",
					desc: "Use the active theme's heading colors for heading labels in the table of contents (outline).",
					control: { type: "toggle", key: "colorfulTocHeadings" },
				},
				read: (settings) => settings.colorfulTocHeadings,
				write: (value) => ({ colorfulTocHeadings: Boolean(value) }),
			},
		],
	},
	{
		heading: "Navigation",
		items: [
			lineListSpec({
				key: "parentProperties",
				name: "Direct parent properties",
				desc: "Frontmatter property names, one per line (case-insensitive), whose linked notes are treated as explicit direct parents.",
				placeholder: "parent\nparents\nup",
				rows: 3,
			}),
			lineListSpec({
				key: "topicProperties",
				name: "Topic properties",
				desc: "Frontmatter property names, one per line (case-insensitive), whose linked notes are treated as topics, subjects, knowledge hubs.",
				placeholder: "topics\ncategories",
				rows: 3,
			}),
			lineListSpec({
				key: "parentNotes",
				name: "Hub notes",
				desc: "Notes and canvases treated as marked parents/hubs. One rule per line: a tag or a name (case-insensitive).",
				placeholder: "#moc",
				rows: 3,
			}),
		],
	},
];

const SPEC_BY_KEY = new Map<string, SettingSpec>(
	[...GENERAL_SPECS, ...GROUP_SPECS.flatMap((group) => group.items)].map((spec) => [spec.key, spec]),
);

export class NaviLinksSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		plugin: Plugin,
		private readonly host: SettingsHost,
	) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...GENERAL_SPECS.filter((spec) => spec.when?.() ?? true).map((spec) => spec.definition),
			...GROUP_SPECS.map((group): SettingDefinitionItem => ({
				type: "group",
				heading: group.heading,
				items: group.items.map((spec) => spec.definition),
			})),
			...getAdvancedSettingDefinitions(this.app, this.host),
		];
	}

	getControlValue(key: string): unknown {
		return SPEC_BY_KEY.get(key)?.read(this.host.settings());
	}

	setControlValue(key: string, value: unknown): void | Promise<void> {
		const spec = SPEC_BY_KEY.get(key);
		if (!spec) return;
		return this.host.updateSettings(spec.write(value), { debounced: spec.debounced });
	}
}
