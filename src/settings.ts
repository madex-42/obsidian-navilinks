import { App, debounce, Platform, Plugin, PluginSettingTab, Setting, SettingDefinitionItem } from "obsidian";
import { clampDepth, normalizeBarMode, parseFolderNoteNames, parseLineList } from "./settingsData";
import { MAX_BACKLINK_DEPTH, MIN_BACKLINK_DEPTH, NaviLinksSettings } from "./types";

export interface SettingsHost extends Plugin {
	naviSettings: NaviLinksSettings;
	saveSettings(): Promise<void>;
}

const BAR_MODE_OPTIONS: Record<string, string> = {
	add: "Add below the path bar",
	replace: "Replace the path bar",
	off: "Off",
};

const COPY = {
	mobileBar: {
		name: "Navigation bar",
		desc: "Show the navigation bar in the view header on phones.",
	},
	barMode: {
		name: "Navigation bar",
		desc: "Add the bar below the path bar, replace the path bar with it, or turn it off.",
	},
	maxBacklinkDepth: {
		name: "Backlink selectors",
		desc: "Maximum number of backlink selectors shown left of the current note.",
	},
	excludedPaths: {
		name: "Excluded paths",
		desc: "Glob patterns, one per line, matched against vault paths (for example Archive/** or **/*.excalidraw.md). Matching notes and folders are hidden from every dropdown and selector, and notes that match show no bar.",
		placeholder: "Archive/**",
		rows: 5,
	},
	folderNoteNames: {
		name: "Folder note names",
		desc: "Note names, one per line, that make their folder a folder note when the note sits directly inside it (case-insensitive). A note named like its folder always counts.",
		placeholder: "index",
		rows: 3,
	},
	includeExternalLinks: {
		name: "External links",
		desc: "List web links written as [text](https://...) or <https://...> in the outgoing links. Reads the note text; bare URLs are not listed.",
	},
	includeMediaInBacklinks: {
		name: "Media and document files in backlinks",
		desc: "Show image, audio, video, and PDF files in backlinks selectors and folders expanded inside them. Siblings and outgoing links are unaffected.",
	},
	priorityNotes: {
		name: "Priority notes",
		desc: "Notes and canvases listed above all others in every list. One rule per line: a note or canvas name (for example home) or a tag (for example #pinned, which also matches nested tags; tags apply to notes only). Case-insensitive; earlier lines rank higher.",
		placeholder: "home\n#pinned",
		rows: 3,
	},
} as const;

export class NaviLinksSettingTab extends PluginSettingTab {
	private readonly saveDebounced = debounce(() => {
		void this.host.saveSettings();
	}, 300, true);

	constructor(app: App, private readonly host: SettingsHost) {
		super(app, host);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: COPY.mobileBar.name,
				desc: COPY.mobileBar.desc,
				visible: () => Platform.isPhone,
				control: { type: "toggle", key: "mobileBarEnabled" },
			},
			{
				name: COPY.barMode.name,
				desc: COPY.barMode.desc,
				visible: () => !Platform.isPhone,
				control: { type: "dropdown", key: "barMode", options: BAR_MODE_OPTIONS },
			},
			{
				name: COPY.maxBacklinkDepth.name,
				desc: COPY.maxBacklinkDepth.desc,
				control: {
					type: "slider",
					key: "maxBacklinkDepth",
					min: MIN_BACKLINK_DEPTH,
					max: MAX_BACKLINK_DEPTH,
					step: 1,
				},
			},
			{
				name: COPY.excludedPaths.name,
				desc: COPY.excludedPaths.desc,
				control: {
					type: "textarea",
					key: "excludedPaths",
					placeholder: COPY.excludedPaths.placeholder,
					rows: COPY.excludedPaths.rows,
				},
			},
			{
				name: COPY.folderNoteNames.name,
				desc: COPY.folderNoteNames.desc,
				control: {
					type: "textarea",
					key: "folderNoteNames",
					placeholder: COPY.folderNoteNames.placeholder,
					rows: COPY.folderNoteNames.rows,
				},
			},
			{
				name: COPY.includeExternalLinks.name,
				desc: COPY.includeExternalLinks.desc,
				control: { type: "toggle", key: "includeExternalLinks" },
			},
			{
				name: COPY.includeMediaInBacklinks.name,
				desc: COPY.includeMediaInBacklinks.desc,
				control: { type: "toggle", key: "includeMediaInBacklinks" },
			},
			{
				name: COPY.priorityNotes.name,
				desc: COPY.priorityNotes.desc,
				control: {
					type: "textarea",
					key: "priorityNotes",
					placeholder: COPY.priorityNotes.placeholder,
					rows: COPY.priorityNotes.rows,
				},
			},
		];
	}

	getControlValue(key: string): unknown {
		const settings = this.host.naviSettings;
		switch (key) {
			case "mobileBarEnabled":
				return settings.mobileBarEnabled;
			case "barMode":
				return settings.barMode;
			case "maxBacklinkDepth":
				return settings.maxBacklinkDepth;
			case "excludedPaths":
				return settings.excludedPaths.join("\n");
			case "folderNoteNames":
				return settings.folderNoteNames.join("\n");
			case "includeExternalLinks":
				return settings.includeExternalLinks;
			case "includeMediaInBacklinks":
				return settings.includeMediaInBacklinks;
			case "priorityNotes":
				return settings.priorityNotes.join("\n");
			default:
				return undefined;
		}
	}

	setControlValue(key: string, value: unknown): void | Promise<void> {
		const settings = this.host.naviSettings;
		switch (key) {
			case "mobileBarEnabled":
				settings.mobileBarEnabled = Boolean(value);
				return this.host.saveSettings();
			case "barMode":
				settings.barMode = normalizeBarMode({ barMode: value });
				return this.host.saveSettings();
			case "maxBacklinkDepth":
				settings.maxBacklinkDepth = clampDepth(Number(value));
				return this.host.saveSettings();
			case "excludedPaths":
				settings.excludedPaths = parseLineList(typeof value === "string" ? value : "");
				this.saveDebounced();
				return;
			case "folderNoteNames":
				settings.folderNoteNames = parseFolderNoteNames(typeof value === "string" ? value : "");
				this.saveDebounced();
				return;
			case "includeExternalLinks":
				settings.includeExternalLinks = Boolean(value);
				return this.host.saveSettings();
			case "includeMediaInBacklinks":
				settings.includeMediaInBacklinks = Boolean(value);
				return this.host.saveSettings();
			case "priorityNotes":
				settings.priorityNotes = parseLineList(typeof value === "string" ? value : "");
				this.saveDebounced();
				return;
		}
	}

	/** Fallback for Obsidian versions older than 1.13.0. */
	display(): void {
		const { containerEl } = this;
		const settings = this.host.naviSettings;
		containerEl.empty();

		if (Platform.isPhone) {
			new Setting(containerEl)
				.setName(COPY.mobileBar.name)
				.setDesc(COPY.mobileBar.desc)
				.addToggle((toggle) =>
					toggle.setValue(settings.mobileBarEnabled).onChange(async (value) => {
						settings.mobileBarEnabled = value;
						await this.host.saveSettings();
					}),
				);
		} else {
			new Setting(containerEl)
				.setName(COPY.barMode.name)
				.setDesc(COPY.barMode.desc)
				.addDropdown((dropdown) =>
					dropdown
						.addOptions(BAR_MODE_OPTIONS)
						.setValue(settings.barMode)
						.onChange(async (value) => {
							settings.barMode = normalizeBarMode({ barMode: value });
							await this.host.saveSettings();
						}),
				);
		}

		new Setting(containerEl)
			.setName(COPY.maxBacklinkDepth.name)
			.setDesc(COPY.maxBacklinkDepth.desc)
			.addSlider((slider) =>
				slider
					.setLimits(MIN_BACKLINK_DEPTH, MAX_BACKLINK_DEPTH, 1)
					.setValue(settings.maxBacklinkDepth)
					.onChange(async (value) => {
						settings.maxBacklinkDepth = clampDepth(value);
						await this.host.saveSettings();
					}),
			);

		this.addLineListSetting(containerEl, {
			...COPY.excludedPaths,
			value: settings.excludedPaths,
			parse: parseLineList,
			onUpdate: (lines) => {
				settings.excludedPaths = lines;
			},
		});

		this.addLineListSetting(containerEl, {
			...COPY.folderNoteNames,
			value: settings.folderNoteNames,
			parse: parseFolderNoteNames,
			onUpdate: (lines) => {
				settings.folderNoteNames = lines;
			},
		});

		new Setting(containerEl)
			.setName(COPY.includeExternalLinks.name)
			.setDesc(COPY.includeExternalLinks.desc)
			.addToggle((toggle) =>
				toggle.setValue(settings.includeExternalLinks).onChange(async (value) => {
					settings.includeExternalLinks = value;
					await this.host.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(COPY.includeMediaInBacklinks.name)
			.setDesc(COPY.includeMediaInBacklinks.desc)
			.addToggle((toggle) =>
				toggle.setValue(settings.includeMediaInBacklinks).onChange(async (value) => {
					settings.includeMediaInBacklinks = value;
					await this.host.saveSettings();
				}),
			);

		this.addLineListSetting(containerEl, {
			...COPY.priorityNotes,
			value: settings.priorityNotes,
			parse: parseLineList,
			onUpdate: (lines) => {
				settings.priorityNotes = lines;
			},
		});
	}

	private addLineListSetting(
		containerEl: HTMLElement,
		opts: {
			name: string;
			desc: string;
			placeholder: string;
			rows: number;
			value: string[];
			parse: (raw: string) => string[];
			onUpdate: (lines: string[]) => void;
		},
	): void {
		new Setting(containerEl)
			.setName(opts.name)
			.setDesc(opts.desc)
			.addTextArea((area) => {
				area.setPlaceholder(opts.placeholder)
					.setValue(opts.value.join("\n"))
					.onChange((value) => {
						opts.onUpdate(opts.parse(value));
						this.saveDebounced();
					});
				area.inputEl.rows = opts.rows;
			});
	}
}
