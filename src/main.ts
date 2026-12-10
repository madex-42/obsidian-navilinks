import { debounce, FileView, Platform, Plugin } from "obsidian";
import { resolveParentChainStrategy } from "./extensions";
import type { BarHost, BarPane, SettingsHost } from "./host";
import { createExcludeMatcher, ExcludeMatcher } from "./model/glob";
import { VaultNavigation } from "./obsidian/navigation";
import { ObsidianNoteReader } from "./obsidian/noteReader";
import { ObsidianVault } from "./obsidian/vaultAdapter";
import { NaviLinksSettingTab } from "./settings";
import { hasLegacyPriorityNotes, normalizeSettings } from "./settingsData";
import { NaviLinksSettings } from "./types";
import { NaviBar } from "./ui/bar";

export default class NaviLinksPlugin extends Plugin {
	private naviSettings!: NaviLinksSettings;
	private matcher: ExcludeMatcher = () => false;
	private vaultView!: ObsidianVault;
	private navigation!: VaultNavigation;
	private host!: BarHost;
	private readonly bars = new Map<FileView, NaviBar>();
	private generation = 0;
	private unloaded = false;
	private refreshScheduled = false;
	private refreshAfterChange: { cancel(): void } | null = null;
	private readonly saveSettingsDebounced = debounce(
		() => {
			void this.saveSettings();
		},
		300,
		true,
	);

	async onload(): Promise<void> {
		const rawData: unknown = await this.loadData();
		if (this.unloaded) return;
		this.naviSettings = normalizeSettings(rawData);
		if (hasLegacyPriorityNotes(rawData)) {
			await this.saveData(this.naviSettings);
			if (this.unloaded) return;
		}
		this.rebuildMatcher();

		this.vaultView = new ObsidianVault(this.app, {
			folderNoteNames: () => this.naviSettings.folderNoteNames,
			parentProperties: () => this.naviSettings.parentProperties,
			topicProperties: () => this.naviSettings.topicProperties,
			parentNotes: () => this.naviSettings.parentNotes,
		});
		this.navigation = new VaultNavigation(this.app, this.vaultView);
		this.host = {
			vault: this.vaultView,
			notes: new ObsidianNoteReader(this.app, this.vaultView),
			isPhone: Platform.isPhone,
			settings: () => this.naviSettings,
			excluded: () => this.matcher,
			strategy: () => resolveParentChainStrategy(this.naviSettings.parentChainStrategy),
		};

		const settingsHost: SettingsHost = {
			settings: () => this.naviSettings,
			updateSettings: (patch, opts) => this.updateSettings(patch, opts),
			vault: this.vaultView,
			excluded: () => this.matcher,
		};
		this.addSettingTab(new NaviLinksSettingTab(this.app, this, settingsHost));

		const refresh = () => this.scheduleRefresh();
		const refreshAfterChange = debounce(
			() => {
				if (this.unloaded) return;
				this.vaultView.invalidate();
				this.generation++;
				this.refreshAll(false);
			},
			400,
			true,
		);
		this.refreshAfterChange = refreshAfterChange;

		this.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
		this.registerEvent(this.app.workspace.on("file-open", refresh));
		this.registerEvent(this.app.workspace.on("layout-change", refresh));
		this.registerEvent(this.app.metadataCache.on("resolved", refreshAfterChange));
		this.registerEvent(this.app.vault.on("create", refreshAfterChange));
		this.registerEvent(this.app.vault.on("delete", refreshAfterChange));
		this.registerEvent(this.app.vault.on("rename", refreshAfterChange));

		this.app.workspace.onLayoutReady(() => {
			if (this.unloaded) return;
			this.refreshAll(true);
		});
	}

	onunload(): void {
		this.unloaded = true;
		this.saveSettingsDebounced.cancel();
		this.refreshAfterChange?.cancel();
		this.refreshAfterChange = null;
		for (const bar of this.bars.values()) bar.destroy();
		this.bars.clear();
	}

	private updateSettings(
		patch: Partial<NaviLinksSettings>,
		opts?: { debounced?: boolean },
	): Promise<void> | void {
		this.naviSettings = { ...this.naviSettings, ...patch };
		if (opts?.debounced) {
			this.saveSettingsDebounced();
			return;
		}
		return this.saveSettings();
	}

	private async saveSettings(): Promise<void> {
		this.saveSettingsDebounced.cancel();
		await this.saveData(this.naviSettings);
		if (this.unloaded) return;
		this.rebuildMatcher();
		this.vaultView.invalidate();
		this.generation++;
		this.refreshAll(true);
	}

	private scheduleRefresh(): void {
		if (this.unloaded || this.refreshScheduled) return;
		this.refreshScheduled = true;
		queueMicrotask(() => {
			this.refreshScheduled = false;
			if (this.unloaded) return;
			this.refreshAll(false);
		});
	}

	private rebuildMatcher(): void {
		this.matcher = createExcludeMatcher(this.naviSettings.excludedPaths);
	}

	private createBarPane(view: FileView): BarPane {
		return {
			containerEl: view.containerEl,
			file: () => (view.file ? { path: view.file.path, extension: view.file.extension } : null),
			navigation: this.navigation.forView(view),
		};
	}

	/** Makes every file pane (note, canvas, base, image, ...) show an up-to-date bar and drops bars of panes that are gone. */
	private refreshAll(force: boolean): void {
		const live = new Set<FileView>();
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof FileView)) return;
			live.add(view);

			let bar = this.bars.get(view);
			if (!bar) {
				bar = new NaviBar(this.host, this.createBarPane(view));
				this.bars.set(view, bar);
			}
			bar.sync(this.generation, force);
		});

		for (const [view, bar] of this.bars) {
			if (live.has(view)) continue;
			bar.destroy();
			this.bars.delete(view);
		}
	}
}
