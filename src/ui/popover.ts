import { FloatingPanel, FloatingPanelRole, PanelIconAlign } from "./floatingPanel";

export type PopoverBuilder = (container: HTMLElement, popover: Popover) => void;

export type PopoverIconAlign = PanelIconAlign;

export interface PopoverOptions {
	alignTo?: HTMLElement;
	align?: "start" | "center";
	boundaryEl?: HTMLElement;
	role?: FloatingPanelRole;
	alignIcon?: PopoverIconAlign;
}

/**
 * Small dropdown panel anchored to a control. Opens below its anchor.
 * An outside press, Escape or opening another panel closes it. Obsidian's
 * `Menu` cannot host the accordion, indented lists, inline trees or split
 * controls this plugin needs.
 */
export class Popover extends FloatingPanel {
	private readonly alignTo: HTMLElement;
	private readonly alignMode: "start" | "center";
	private readonly boundaryEl: HTMLElement | null;
	private readonly alignIcon: PopoverIconAlign | null;

	private constructor(
		anchor: HTMLElement,
		private readonly build: PopoverBuilder,
		options?: PopoverOptions,
	) {
		super(anchor, options?.role ?? "menu");
		this.alignTo = options?.alignTo ?? anchor;
		this.alignMode = options?.align ?? "start";
		this.boundaryEl = options?.boundaryEl ?? null;
		this.alignIcon = options?.alignIcon ?? null;
	}

	/** Opens a popover for the anchor, or closes it when that anchor's popover is already open. */
	static toggle(
		anchor: HTMLElement,
		build: PopoverBuilder,
		options?: PopoverOptions,
	): void {
		FloatingPanel.toggleFor(anchor, () => new Popover(anchor, build, options));
	}

	protected renderContent(container: HTMLElement): void {
		this.build(container, this);
	}

	protected position(win: Window): void {
		const el = this.el;
		if (!el) return;
		const rect = this.alignTo.getBoundingClientRect();
		const bottom = this.anchor.getBoundingClientRect().bottom;
		const margin = 8;
		el.style.maxHeight = `${Math.max(120, win.innerHeight - bottom - margin * 2)}px`;
		const width = el.offsetWidth;

		let targetLeft = rect.left;
		if (this.alignMode === "center") {
			const viewRect = this.boundaryEl
				? this.boundaryEl.getBoundingClientRect()
				: { left: margin, width: win.innerWidth - margin * 2 };

			// Center within the boundary container (equal spacing on left and right)
			const viewCenter = viewRect.left + viewRect.width / 2;
			const idealLeft = viewCenter - width / 2;

			// Priority constraint: the panel must stay beneath the anchor button
			// so the button stays horizontally over the popover
			const anchorRect = this.anchor.getBoundingClientRect();
			const inset = 8;
			const minLeft = anchorRect.right + inset - width;
			const maxLeft = anchorRect.left - inset;

			if (minLeft <= maxLeft) {
				targetLeft = Math.max(minLeft, Math.min(idealLeft, maxLeft));
			} else {
				targetLeft = anchorRect.left + (anchorRect.width - width) / 2;
			}
		} else if (this.alignIcon) {
			const anchorIcon = this.alignTo.querySelector<HTMLElement>(this.alignIcon.anchorSelector);
			const itemIcon = el.querySelector<HTMLElement>(this.alignIcon.itemSelector);
			if (anchorIcon && itemIcon) {
				const anchorIconLeft = anchorIcon.getBoundingClientRect().left;
				const localIconOffset = itemIcon.getBoundingClientRect().left - el.getBoundingClientRect().left;
				targetLeft = anchorIconLeft - localIconOffset;
			}
		}

		el.style.left = `${Math.max(margin, Math.min(targetLeft, win.innerWidth - width - margin))}px`;
		el.style.top = `${bottom + 2}px`;
	}
}
