import type { BarHost, BarPane } from "../host";
import { BarModel, createFolderLoader, createUpwardNavigation, resolveBarModel } from "../model/barModel";
import type { ExcludeMatcher } from "../model/glob";
import type { OutgoingLink } from "../model/outgoing";
import type { ChainStep } from "../model/parentChainStrategy";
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

/** The navigation bar of one note pane, placed in or below the view header. */
export class NaviBar {
	private readonly mount: BarMount;
	private readonly scroll = new BarScrollController();
	private renderToken = 0;
	private extraBacklinkSteps = 0;
	private lastRenderedPath: string | null = null;
	private renderedKey: string | null = null;

	constructor(
		private readonly host: BarHost,
		private readonly pane: BarPane,
	) {
		this.mount = new BarMount(pane.containerEl);
	}

	/** Renders the bar only when forced or when the pane's file path or vault generation changed. */
	sync(generation: number, force: boolean): void {
		const key = `${this.pane.file()?.path ?? ""}|${generation}`;
		if (!force && this.renderedKey === key) return;
		this.render(key);
	}

	/** Rebuilds the bar synchronously, or removes it when the pane should not show one. */
	render(syncKey?: string): void {
		try {
			const token = ++this.renderToken;
			const file = this.pane.file();
			const settings = this.host.settings();
			const excluded = this.host.excluded();

			if (file && this.lastRenderedPath !== file.path) {
				this.lastRenderedPath = file.path;
				this.extraBacklinkSteps = 0;
				this.scroll.request("end");
			}

			const model = resolveBarModel({
				file,
				isPhone: this.host.isPhone,
				settings,
				vault: this.host.vault,
				excluded,
				extraBacklinkSteps: this.extraBacklinkSteps,
				parentChainStrategy: this.host.strategy(),
				internalOutgoingLinks: () =>
					file ? this.host.notes.internalOutgoingLinks(file.path, excluded) : [],
			});
			if (!model || !file) {
				const isHeaderMode = this.host.isPhone ? settings.mobileBarEnabled : settings.barMode === "replace";
				if (!file && isHeaderMode) {
					this.clearTransient();
				} else {
					this.remove();
				}
				if (syncKey !== undefined) this.renderedKey = syncKey;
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
					this.render();
				});
			}

			for (const step of [...model.chain].reverse()) {
				this.renderBacklinkPart(track, step, model.current.path, settings, excluded);
			}
			this.renderCurrentPart(track, file.path, model, excluded);

			const outgoingRef: { links: OutgoingLink[] } = { links: model.links };
			const hasOutgoingButton = model.links.length > 0;
			if (hasOutgoingButton) {
				this.renderOutgoing(track, outgoingRef);
			}

			this.scroll.applyAfterRender(bar, preservedTarget);
			if (syncKey !== undefined) this.renderedKey = syncKey;

			if (settings.includeExternalLinks && file.extension.toLowerCase() === "md") {
				this.enrichExternalLinks(token, file.path, excluded, bar, track, outgoingRef, hasOutgoingButton);
			}
		} catch (err) {
			console.error("NaviBar render error:", err);
		}
	}

	destroy(): void {
		this.remove();
	}

	private clearTransient(): void {
		this.renderToken++;
		FloatingPanel.closeIfInside(this.mount.element);
		this.mount.clear();
		this.lastRenderedPath = null;
		this.extraBacklinkSteps = 0;
		this.renderedKey = null;
	}

	private remove(): void {
		this.renderToken++;
		FloatingPanel.closeIfInside(this.mount.element);
		this.mount.teardown(() => this.scroll.detach());
		this.scroll.reset();
		this.lastRenderedPath = null;
		this.extraBacklinkSteps = 0;
		this.renderedKey = null;
	}

	private enrichExternalLinks(
		token: number,
		filePath: string,
		excluded: ExcludeMatcher,
		bar: HTMLElement,
		track: HTMLElement,
		outgoingRef: { links: OutgoingLink[] },
		hasOutgoingButton: boolean,
	): void {
		void this.host.notes
			.outgoingLinksWithExternal(filePath, excluded)
			.then((fullLinks) => {
				if (token !== this.renderToken || !fullLinks) return;
				outgoingRef.links = fullLinks;
				if (!hasOutgoingButton && fullLinks.length > 0 && track.isConnected) {
					const preservedTarget = this.scroll.capturePreserved(bar);
					this.renderOutgoing(track, outgoingRef);
					this.scroll.applyAfterRender(bar, preservedTarget);
				}
			})
			.catch((err) => {
				console.error("NaviBar external links error:", err);
			});
	}

	private openEntry(entry: Entry, evt: MouseEvent | KeyboardEvent): void {
		FloatingPanel.closeCurrent(this.mount.element?.ownerDocument);
		void this.pane.navigation.activateEntry(entry, evt);
	}

	private handleEntryActivation(entry: Entry, evt: MouseEvent | KeyboardEvent, panel: FloatingPanel): void {
		panel.close();
		if (entry.kind === "folder") {
			void this.pane.navigation.revealFolder(entry.path);
		} else {
			this.openEntry(entry, evt);
		}
	}

	private renderBacklinkPart(
		bar: HTMLElement,
		step: ChainStep,
		currentPath: string,
		settings: NaviLinksSettings,
		excluded: ExcludeMatcher,
	): void {
		const { list, selected, rest } = step;
		const part = bar.createDiv({ cls: "navilinks-part navilinks-part--backlink" });
		const loadChildren = createFolderLoader(this.host.vault, excluded, settings.includeMediaInBacklinks);
		const arrowInactive = rest.length === 0 && selected.kind !== "folderNote";

		if (settings.backlinkClickOpensSelector) {
			const unifiedButton = renderLabelButton(part, {
				icon: iconForEntry(selected),
				label: selected.name,
				className: "navilinks-selected navilinks-selected--unified",
				trailingArrow: { inactive: arrowInactive },
			});
			const openAsSoleFolder = selected.kind === "folder" && rest.length === 0;
			attachSelector(
				unifiedButton,
				(container, selector) =>
					renderTreePopover(container, {
						loadChildren,
						source: { kind: "entries", entries: openAsSoleFolder ? [selected] : list },
						activePath: currentPath,
						initialExpandedPaths: openAsSoleFolder ? [selected.path] : undefined,
						borderedSubtrees: !openAsSoleFolder,
						onActivate: (entry, evt) => this.handleEntryActivation(entry, evt, selector),
						onLayoutChange: () => selector.reposition(),
					}),
				{ coverEl: unifiedButton, role: "tree", alignIcon: BAR_ICON_ALIGN },
			);
			return;
		}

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

	private renderCurrentPart(
		bar: HTMLElement,
		filePath: string,
		model: BarModel,
		excluded: ExcludeMatcher,
	): void {
		const { current, currentParentPath, isCurrentInactive } = model;
		const part = bar.createDiv({ cls: "navilinks-part navilinks-part--current" });

		// Only notes and Folder Notes have a table of contents; other files show just the title.
		if (current.kind !== "file") this.renderTocButton(part, filePath);

		const itemButton = renderLabelButton(part, {
			icon: iconForEntry(current),
			label: current.name,
			className: "navilinks-current",
			inactive: isCurrentInactive,
			withChevron: true,
		});
		if (!isCurrentInactive) {
			const loadChildren = createFolderLoader(this.host.vault, excluded, true);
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
						},
						activePath: current.path,
						onActivate: (entry, evt) => this.handleEntryActivation(entry, evt, selector),
						onLayoutChange: () => selector.reposition(),
					}),
				{ coverEl: itemButton, role: "tree", alignIcon: BAR_ICON_ALIGN },
			);
		}
	}

	private renderTocButton(part: HTMLElement, filePath: string): void {
		renderIconDropdown(part, {
			icon: "toc",
			ariaLabel: "Table of contents",
			popover: { align: "center", boundaryEl: this.pane.containerEl, role: "menu" },
			build: (container, popover) => {
				const headings = this.host.notes.headings(filePath);
				renderToc(
					container,
					headings,
					(heading) => {
						popover.close();
						this.pane.navigation.scrollToHeading(heading.line);
					},
					{ colorfulHeadings: this.host.settings().colorfulTocHeadings },
				);
			},
		});
	}

	private renderOutgoing(bar: HTMLElement, outgoingRef: { links: OutgoingLink[] }): void {
		renderIconDropdown(bar, {
			icon: "outgoing",
			ariaLabel: "Outgoing links",
			title: "Outgoing links",
			className: "navilinks-outgoing",
			wrapIcon: true,
			popover: { role: "menu", alignIcon: BAR_ICON_ALIGN },
			build: (container, popover) => {
				renderOutgoingPanel(container, {
					links: outgoingRef.links,
					onLink: (link, evt) => {
						popover.close();
						void this.pane.navigation.activateLink(link, evt);
					},
				});
			},
		});
	}
}
