import { debounce, FileView, Plugin } from "obsidian";
import { createExcludeMatcher, ExcludeMatcher } from "./model/glob";
import { VaultNavigation } from "./obsidian/navigation";
import { ObsidianNoteReader } from "./obsidian/noteReader";
import { ObsidianVault } from "./obsidian/vaultAdapter";
import { NaviLinksSettingTab } from "./settings";
import { normalizeSettings } from "./settingsData";
import { NaviLinksSettings } from "./types";
import { BarHost, NaviBar } from "./ui/bar";
import { FloatingPanel } from "./ui/floatingPanel";

export default class NaviLinksPlugin extends Plugin {
	naviSettings!: NaviLinksSettings;

	private matcher: ExcludeMatcher = () => false;
	private vaultView!: ObsidianVault;
	private host!: BarHost;
	private readonly bars = new Map<FileView, NaviBar>();
	private readonly renderedKeys = new Map<FileView, string>();
	private generation = 0;

	async onload(): Promise<void> {
		this.naviSettings = normalizeSettings(await this.loadData());
		this.rebuildMatcher();

		this.vaultView = new ObsidianVault(this.app, {
			folderNoteNames: () => this.naviSettings.folderNoteNames,
			priorityNotes: () => this.naviSettings.priorityNotes,
		});
		this.host = {
			vault: this.vaultView,
			notes: new ObsidianNoteReader(this.app, this.vaultView),
			navigation: new VaultNavigation(this.app, this.vaultView),
			settings: () => this.naviSettings,
			excluded: () => (path) => this.matcher(path),
		};

		this.addSettingTab(new NaviLinksSettingTab(this.app, this));

		const refresh = debounce(() => this.refreshAll(false), 50, true);
		const refreshAfterChange = debounce(
			() => {
				this.vaultView.invalidate();
				this.generation++;
				this.refreshAll(false);
			},
			400,
			true,
		);

		this.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
		this.registerEvent(this.app.workspace.on("file-open", refresh));
		this.registerEvent(this.app.workspace.on("layout-change", refresh));
		this.registerEvent(this.app.metadataCache.on("resolved", refreshAfterChange));
		this.registerEvent(this.app.vault.on("create", refreshAfterChange));
		this.registerEvent(this.app.vault.on("delete", refreshAfterChange));
		this.registerEvent(this.app.vault.on("rename", refreshAfterChange));

		this.app.workspace.onLayoutReady(() => this.refreshAll(true));
	}

	onunload(): void {
		FloatingPanel.closeCurrent();
		for (const bar of this.bars.values()) bar.destroy();
		this.bars.clear();
		this.renderedKeys.clear();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.naviSettings);
		this.rebuildMatcher();
		this.vaultView.invalidate();
		this.generation++;
		this.refreshAll(true);
	}

	private rebuildMatcher(): void {
		this.matcher = createExcludeMatcher(this.naviSettings.excludedPaths);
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
				bar = new NaviBar(this.host, view);
				this.bars.set(view, bar);
			}
			const key = `${view.file?.path ?? ""}|${this.generation}`;
			if (force || this.renderedKeys.get(view) !== key) {
				void bar.render();
				this.renderedKeys.set(view, key);
			}
		});

		for (const [view, bar] of this.bars) {
			if (live.has(view)) continue;
			bar.destroy();
			this.bars.delete(view);
			this.renderedKeys.delete(view);
		}
	}
}
