import { FloatingPanel, FloatingPanelRole, PanelIconAlign } from "./floatingPanel";

export type OverlaySelectorBuilder = (container: HTMLElement, selector: OverlaySelector) => void;

export interface OverlaySelectorOptions {
	/** The bar element to cover (defaults to the trigger anchor). */
	coverEl?: HTMLElement;
	role?: FloatingPanelRole;
	alignIcon?: PanelIconAlign;
}

export interface OverlayRect {
	left: number;
	top: number;
}

export interface OverlayPositionInput {
	coverRect: OverlayRect;
	panelRect: OverlayRect;
	panelWidth: number;
	viewportWidth: number;
	viewportHeight: number;
	anchorIconRect?: OverlayRect | null;
	itemIconRect?: OverlayRect | null;
	scrollTop?: number;
	margin?: number;
}

export interface OverlayPosition {
	left: number;
	top: number;
	maxHeight: number;
}

const DEFAULT_MARGIN = 8;
const MIN_MAX_HEIGHT = 120;

/**
 * Pure positioning helper for covering overlay selectors.
 * Aligns row 0's icon horizontally and vertically over the covered bar item's icon
 * (accounting for current panel scrollTop) and clamps within viewport margins.
 * Falls back to covering `coverRect`'s top-left when either icon rect is absent.
 */
export function computeOverlayPosition(input: OverlayPositionInput): OverlayPosition {
	const margin = input.margin ?? DEFAULT_MARGIN;
	const scrollTop = input.scrollTop ?? 0;

	let targetLeft = input.coverRect.left;
	let targetTop = input.coverRect.top;

	if (input.anchorIconRect && input.itemIconRect) {
		const localX = input.itemIconRect.left - input.panelRect.left;
		const localY = input.itemIconRect.top - input.panelRect.top + scrollTop;
		targetLeft = input.anchorIconRect.left - localX;
		targetTop = input.anchorIconRect.top - localY;
	}

	const top = Math.max(margin, targetTop);
	const left = Math.max(margin, Math.min(targetLeft, input.viewportWidth - input.panelWidth - margin));
	const maxHeight = Math.max(MIN_MAX_HEIGHT, input.viewportHeight - top - margin);

	return { left, top, maxHeight };
}

/**
 * Covering overlay selector anchored over a bar item so its first row stays
 * visually pinned in place over the covered item's icon.
 */
export class OverlaySelector extends FloatingPanel {
	private readonly coverEl: HTMLElement;
	private readonly alignIcon: PanelIconAlign | null;

	private constructor(
		anchor: HTMLElement,
		private readonly build: OverlaySelectorBuilder,
		options?: OverlaySelectorOptions,
	) {
		super(anchor, options?.role ?? "tree");
		this.coverEl = options?.coverEl ?? anchor;
		this.alignIcon = options?.alignIcon ?? null;
	}

	/** Opens an overlay selector for the anchor, or closes it when that anchor's selector is already open. */
	static toggle(
		anchor: HTMLElement,
		build: OverlaySelectorBuilder,
		options?: OverlaySelectorOptions,
	): void {
		FloatingPanel.toggleFor(anchor, () => new OverlaySelector(anchor, build, options));
	}

	protected renderContent(container: HTMLElement): void {
		this.build(container, this);
	}

	protected position(win: Window): void {
		const el = this.el;
		if (!el) return;

		const coverRect = this.coverEl.getBoundingClientRect();
		const panelRect = el.getBoundingClientRect();
		const anchorIcon = this.alignIcon
			? this.coverEl.querySelector<HTMLElement>(this.alignIcon.anchorSelector)
			: null;
		const itemIcon = this.alignIcon
			? el.querySelector<HTMLElement>(this.alignIcon.itemSelector)
			: null;

		const { left, top, maxHeight } = computeOverlayPosition({
			coverRect,
			panelRect,
			panelWidth: el.offsetWidth,
			viewportWidth: win.innerWidth,
			viewportHeight: win.innerHeight,
			anchorIconRect: anchorIcon ? anchorIcon.getBoundingClientRect() : null,
			itemIconRect: itemIcon ? itemIcon.getBoundingClientRect() : null,
			scrollTop: el.scrollTop,
		});

		el.style.maxHeight = `${maxHeight}px`;
		el.style.left = `${left}px`;
		el.style.top = `${top}px`;
	}
}
