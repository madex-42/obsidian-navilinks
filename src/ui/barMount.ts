import type { BarMountMode } from "../model/barModel";

/** Owns mounting and unmounting the bar element inside an Obsidian FileView's header or container. */
export class BarMount {
	private el: HTMLElement | null = null;
	private mountedMode: BarMountMode | null = null;
	private replacedContainer: HTMLElement | null = null;

	constructor(private readonly viewContainerEl: HTMLElement) {}

	get element(): HTMLElement | null {
		return this.el;
	}

	/** Mounts the bar below the view header ("add") or inside the view header ("replace" / "phone"). */
	ensure(
		mode: BarMountMode,
		onAttach: (el: HTMLElement) => void,
		onDetach: () => void,
	): { el: HTMLElement; modeChanged: boolean } {
		let modeChanged = false;
		if (this.el && this.mountedMode !== mode) {
			this.teardown(onDetach);
			modeChanged = true;
		}
		if (!this.el) {
			this.el = createDiv({ cls: "navilinks-bar" });
			onAttach(this.el);
		}
		const useHeader = mode === "replace" || mode === "phone";
		this.el.toggleClass("navilinks-bar--header", useHeader);

		if (!this.el.isConnected) {
			const container = useHeader
				? this.viewContainerEl.querySelector<HTMLElement>(".view-header-title-container")
				: null;
			if (container) {
				container.addClass("navilinks-replaced");
				container.appendChild(this.el);
				this.replacedContainer = container;
			} else if (mode === "phone") {
				const header = this.viewContainerEl.querySelector<HTMLElement>(".view-header");
				const actions = header?.querySelector<HTMLElement>(".view-actions") ?? null;
				if (header && actions) {
					header.insertBefore(this.el, actions);
				} else if (header) {
					header.appendChild(this.el);
				} else {
					this.el.removeClass("navilinks-bar--header");
					this.viewContainerEl.prepend(this.el);
				}
			} else {
				this.el.removeClass("navilinks-bar--header");
				const header = this.viewContainerEl.querySelector(".view-header");
				if (header) header.insertAdjacentElement("afterend", this.el);
				else this.viewContainerEl.prepend(this.el);
			}
			this.mountedMode = mode;
		}

		return { el: this.el, modeChanged };
	}

	/** Clears bar contents in place while preserving the mounted header container and `.navilinks-replaced`. */
	clear(): void {
		this.el?.empty();
	}

	teardown(onDetach: () => void): void {
		onDetach();
		this.el?.remove();
		this.el = null;
		this.mountedMode = null;
		this.replacedContainer?.removeClass("navilinks-replaced");
		this.replacedContainer = null;
	}
}
