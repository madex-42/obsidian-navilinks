import { FileView, Platform, TFile, UserEvent } from "obsidian";
import type { ChainStep } from "../model/backlinkChain";
import { BarModel, createFolderLoader, createUpwardNavigation, resolveBarModel } from "../model/barModel";
import type { ExcludeMatcher } from "../model/glob";
import type { OutgoingLink } from "../model/outgoing";
import type { VaultView } from "../model/vaultAdapter";
import type { VaultNavigation } from "../obsidian/navigation";
import type { NoteReader } from "../obsidian/noteReader";
import type { Entry, NaviLinksSettings } from "../types";
import {
	attachSelector,
	BAR_ICON_ALIGN,
	renderArrowButton,
	renderExpandBacklinksButton,
	renderIconDropdown,
	renderLabelButton,
} from "./barControls";
import { BarMount } from "./barMount";
import { BarScrollController } from "./barScroll";
import { FloatingPanel } from "./floatingPanel";
import { renderTreePopover } from "./folderTree";
import { iconForEntry } from "./icons";
import { renderOutgoingPanel } from "./outgoingPanel";
import { renderToc } from "./tocList";

export interface BarHost {
	vault: VaultView;
	notes: NoteReader;
	navigation: VaultNavigation;
	settings(): NaviLinksSettings;
	excluded(): ExcludeMatcher;
}

/** The navigation bar of one note pane, placed in or below the view header. */
export class NaviBar {
	private readonly mount: BarMount;
	private readonly scroll = new BarScrollController();
	private renderToken = 0;
	private extraBacklinkSteps = 0;
	private lastRenderedPath: string | null = null;

	constructor(
		private readonly host: BarHost,
		readonly view: FileView,
	) {
		this.mount = new BarMount(view.containerEl);
	}

	/** Rebuilds the bar, or removes it when the pane should not show one. */
	async render(): Promise<void> {
		try {
			const token = ++this.renderToken;
			const file = this.view.file;
			const settings = this.host.settings();
			const excluded = this.host.excluded();

			if (file && this.lastRenderedPath !== file.path) {
				this.lastRenderedPath = file.path;
				this.extraBacklinkSteps = 0;
				this.scroll.request("end");
			}

			const model = await resolveBarModel({
				file,
				isPhone: Platform.isPhone,
				settings,
				vault: this.host.vault,
				excluded,
				extraBacklinkSteps: this.extraBacklinkSteps,
				loadOutgoingLinks: () =>
					file ? this.host.notes.outgoingLinks(file, settings.includeExternalLinks, excluded) : Promise.resolve([]),
			});
			if (token !== this.renderToken) return;
			if (!model || !file) {
				this.remove();
				return;
			}

			FloatingPanel.closeIfInside(this.mount.element);
			const { el: bar, modeChanged } = this.mount.ensure(
				model.mountMode,
				(el) => this.scroll.attach(el),
				() => this.scroll.detach(),
			);
			if (modeChanged) this.scroll.request("end");

			const preservedTarget = this.scroll.capturePreserved(bar);
			bar.empty();
			const track = bar.createDiv({ cls: "navilinks-bar-track" });

			if (model.hasEarlierBacklinks) {
				renderExpandBacklinksButton(track, () => {
					this.extraBacklinkSteps++;
					this.scroll.request("start");
					void this.render();
				});
			}

			for (const step of [...model.chain].reverse()) {
				this.renderBacklinkPart(track, step, model.current.path);
			}
			this.renderCurrentPart(track, file, model);
			if (model.links.length > 0) {
				this.renderOutgoing(track, model.links);
			}

			this.scroll.applyAfterRender(bar, preservedTarget);
		} catch (err) {
			console.error("NaviBar render error:", err);
		}
	}

	destroy(): void {
		this.remove();
	}

	private remove(): void {
		this.renderToken++;
		FloatingPanel.closeIfInside(this.mount.element);
		this.mount.teardown(() => this.scroll.detach());
		this.scroll.reset();
		this.lastRenderedPath = null;
		this.extraBacklinkSteps = 0;
	}

	private openEntry(entry: Entry, evt: MouseEvent | KeyboardEvent): void {
		FloatingPanel.closeCurrent();
		void this.host.navigation.activateEntry(entry, this.view, evt as UserEvent);
	}

	private handleEntryActivation(entry: Entry, evt: MouseEvent | KeyboardEvent, panel: FloatingPanel): void {
		panel.close();
		if (entry.kind === "folder") {
			void this.host.navigation.revealFolder(entry.path);
		} else {
			this.openEntry(entry, evt);
		}
	}

	private renderBacklinkPart(bar: HTMLElement, step: ChainStep, currentPath: string): void {
		const { list, selected, rest } = step;
		const part = bar.createDiv({ cls: "navilinks-part navilinks-part--backlink" });
		const loadChildren = createFolderLoader(
			this.host.vault,
			this.host.excluded(),
			this.host.settings().includeMediaInBacklinks,
		);

		const itemButton = renderLabelButton(part, {
			icon: iconForEntry(selected),
			label: selected.name,
			className: "navilinks-selected",
		});

		if (selected.kind === "folder") {
			attachSelector(
				itemButton,
				(container, selector) =>
					renderTreePopover(container, {
						loadChildren,
						source: { kind: "entries", entries: [selected] },
						activePath: currentPath,
						initialExpandedPaths: [selected.path],
						borderedSubtrees: false,
						onActivate: (entry, evt) => this.handleEntryActivation(entry, evt, selector),
						onLayoutChange: () => selector.reposition(),
					}),
				{ coverEl: itemButton, role: "tree", alignIcon: BAR_ICON_ALIGN },
			);
		} else {
			itemButton.addEventListener("click", (evt) => this.openEntry(selected, evt));
		}

		const arrowInactive = rest.length === 0 && selected.kind !== "folderNote";
		const arrowButton = renderArrowButton(part, arrowInactive);
		if (!arrowInactive) {
			attachSelector(
				arrowButton,
				(container, selector) =>
					renderTreePopover(container, {
						loadChildren,
						source: { kind: "entries", entries: list },
						activePath: currentPath,
						borderedSubtrees: true,
						onActivate: (entry, evt) => this.handleEntryActivation(entry, evt, selector),
						onLayoutChange: () => selector.reposition(),
					}),
				{ coverEl: itemButton, role: "tree", alignIcon: BAR_ICON_ALIGN },
			);
		}
	}

	private renderCurrentPart(bar: HTMLElement, file: TFile, model: BarModel): void {
		const { current, currentParentPath, isCurrentInactive } = model;
		const part = bar.createDiv({ cls: "navilinks-part navilinks-part--current" });

		// Only notes and Folder Notes have a table of contents; other files show just the title.
		if (current.kind !== "file") this.renderTocButton(part, file);

		const itemButton = renderLabelButton(part, {
			icon: iconForEntry(current),
			label: current.name,
			className: "navilinks-current",
			inactive: isCurrentInactive,
			withChevron: true,
		});
		if (!isCurrentInactive) {
			const loadChildren = createFolderLoader(this.host.vault, this.host.excluded(), true);
			const upward = createUpwardNavigation(this.host.vault, current.path);
			attachSelector(
				itemButton,
				(container, selector) =>
					renderTreePopover(container, {
						loadChildren,
						source: {
							kind: "folder",
							folderPath: currentParentPath,
							upward,
							currentPath: current.path,
						},
						activePath: current.path,
						onActivate: (entry, evt) => this.handleEntryActivation(entry, evt, selector),
						onLayoutChange: () => selector.reposition(),
					}),
				{ coverEl: itemButton, role: "tree", alignIcon: BAR_ICON_ALIGN },
			);
		}
	}

	private renderTocButton(part: HTMLElement, file: TFile): void {
		renderIconDropdown(part, {
			icon: "toc",
			ariaLabel: "Table of contents",
			popover: { align: "center", boundaryEl: this.view.containerEl, role: "menu" },
			build: (container, popover) => {
				const headings = this.host.notes.headings(file);
				renderToc(container, headings, (heading) => {
					popover.close();
					this.host.navigation.scrollToHeading(this.view, heading.line);
				});
			},
		});
	}

	private renderOutgoing(bar: HTMLElement, links: OutgoingLink[]): void {
		renderIconDropdown(bar, {
			icon: "outgoing",
			ariaLabel: "Outgoing links",
			title: "Outgoing links",
			className: "navilinks-outgoing",
			wrapIcon: true,
			popover: { role: "menu", alignIcon: BAR_ICON_ALIGN },
			build: (container, popover) => {
				renderOutgoingPanel(container, {
					links,
					onLink: (link, evt) => {
						popover.close();
						void this.host.navigation.activateLink(link, this.view, evt as UserEvent);
					},
				});
			},
		});
	}
}
