import { App, debounce, Platform, Plugin, PluginSettingTab, Setting } from "obsidian";
import { clampDepth, normalizeBarMode, parseFolderNoteNames, parseLineList } from "./settingsData";
import { MAX_BACKLINK_DEPTH, MIN_BACKLINK_DEPTH, NaviLinksSettings } from "./types";

export interface SettingsHost extends Plugin {
	naviSettings: NaviLinksSettings;
	saveSettings(): Promise<void>;
}

export class NaviLinksSettingTab extends PluginSettingTab {
	private readonly saveDebounced = debounce(() => {
		void this.host.saveSettings();
	}, 300, true);

	constructor(app: App, private readonly host: SettingsHost) {
		super(app, host);
	}

	display(): void {
		const { containerEl } = this;
		const settings = this.host.naviSettings;
		containerEl.empty();

		if (Platform.isPhone) {
			new Setting(containerEl)
				.setName("Navigation bar")
				.setDesc("Show the navigation bar in the view header on phones.")
				.addToggle((toggle) =>
					toggle.setValue(settings.mobileBarEnabled).onChange(async (value) => {
						settings.mobileBarEnabled = value;
						await this.host.saveSettings();
					}),
				);
		} else {
			new Setting(containerEl)
				.setName("Navigation bar")
				.setDesc("Add the bar below the path bar, replace the path bar with it, or turn it off.")
				.addDropdown((dropdown) =>
					dropdown
						.addOption("add", "Add below the path bar")
						.addOption("replace", "Replace the path bar")
						.addOption("off", "Off")
						.setValue(settings.barMode)
						.onChange(async (value) => {
							settings.barMode = normalizeBarMode({ barMode: value });
							await this.host.saveSettings();
						}),
				);
		}

		new Setting(containerEl)
			.setName("Backlink selectors")
			.setDesc("Maximum number of backlink selectors shown left of the current note.")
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
			name: "Excluded paths",
			desc: "Glob patterns, one per line, matched against vault paths (for example Archive/** or **/*.excalidraw.md). Matching notes and folders are hidden from every dropdown and selector, and notes that match show no bar.",
			placeholder: "Archive/**",
			rows: 5,
			value: settings.excludedPaths,
			parse: parseLineList,
			onUpdate: (lines) => {
				settings.excludedPaths = lines;
			},
		});

		this.addLineListSetting(containerEl, {
			name: "Folder note names",
			desc: "Note names, one per line, that make their folder a folder note when the note sits directly inside it (case-insensitive). A note named like its folder always counts.",
			placeholder: "index",
			rows: 3,
			value: settings.folderNoteNames,
			parse: parseFolderNoteNames,
			onUpdate: (lines) => {
				settings.folderNoteNames = lines;
			},
		});

		new Setting(containerEl)
			.setName("External links")
			.setDesc(
				"List web links written as [text](https://...) or <https://...> in the outgoing links. Reads the note text; bare URLs are not listed.",
			)
			.addToggle((toggle) =>
				toggle.setValue(settings.includeExternalLinks).onChange(async (value) => {
					settings.includeExternalLinks = value;
					await this.host.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName("Media and document files in backlinks")
			.setDesc(
				"Show image, audio, video, and PDF files in backlinks selectors and folders expanded inside them. Siblings and outgoing links are unaffected.",
			)
			.addToggle((toggle) =>
				toggle.setValue(settings.includeMediaInBacklinks).onChange(async (value) => {
					settings.includeMediaInBacklinks = value;
					await this.host.saveSettings();
				}),
			);

		this.addLineListSetting(containerEl, {
			name: "Priority notes",
			desc: "Notes and canvases listed above all others in every list. One rule per line: a note or canvas name (for example home) or a tag (for example #pinned, which also matches nested tags; tags apply to notes only). Case-insensitive; earlier lines rank higher.",
			placeholder: "home\n#pinned",
			rows: 3,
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
