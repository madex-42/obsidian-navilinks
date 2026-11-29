export type ScrollTarget = "start" | "end" | number;

const LINE_HEIGHT_PX = 16;
const DELTA_MODE_LINE = 1;
const DELTA_MODE_PAGE = 2;

/** Target horizontal scroll offset for an overflowing bar ("start" = 0, "end" = rightmost, or clamped px). */
export function computeScrollLeft(scrollWidth: number, clientWidth: number, target: ScrollTarget): number {
	const maxScroll = Math.max(0, scrollWidth - clientWidth);
	if (target === "start") return 0;
	if (target === "end" || !Number.isFinite(target)) return maxScroll;
	return Math.min(maxScroll, Math.max(0, target));
}

/**
 * Preserves horizontal scrollLeft across same-note background refreshes only when
 * the bar was previously overflowing and scrolled away from its rightmost edge;
 * otherwise returns "end" so non-overflowing→overflowing transitions and right-edge
 * growth stay anchored to the current note.
 */
export function computePreservedScrollTarget(params: {
	prevClientWidth: number;
	prevScrollWidth: number;
	scrollLeft: number;
}): ScrollTarget {
	if (params.prevClientWidth <= 0) return "end";
	const prevMaxScroll = params.prevScrollWidth - params.prevClientWidth;
	if (prevMaxScroll <= 0) return "end";
	if (params.scrollLeft < prevMaxScroll - 1) {
		return Math.max(0, params.scrollLeft);
	}
	return "end";
}

/**
 * Decides the scrollLeft update when a bar's width changes (including first layout
 * after rendering while hidden, and shrinking the pane).
 */
export function computeResizeScrollLeft(params: {
	prevClientWidth: number;
	clientWidth: number;
	scrollWidth: number;
	pendingTarget: ScrollTarget | null;
}): { scrollLeft: number | null; nextPendingTarget: ScrollTarget | null } {
	if (params.clientWidth <= 0) {
		return { scrollLeft: null, nextPendingTarget: params.pendingTarget };
	}
	if (params.pendingTarget !== null) {
		return {
			scrollLeft: computeScrollLeft(params.scrollWidth, params.clientWidth, params.pendingTarget),
			nextPendingTarget: null,
		};
	}
	if (params.prevClientWidth > 0 && params.clientWidth < params.prevClientWidth && params.scrollWidth > params.clientWidth) {
		return {
			scrollLeft: params.scrollWidth - params.clientWidth,
			nextPendingTarget: null,
		};
	}
	return { scrollLeft: null, nextPendingTarget: null };
}

/** Converts vertical mouse-wheel deltas into horizontal scroll offsets when overflowing. */
export function computeWheelHorizontalDelta(params: {
	deltaX: number;
	deltaY: number;
	deltaMode: number;
	clientWidth: number;
	scrollWidth: number;
}): number | null {
	if (params.scrollWidth <= params.clientWidth) return null;
	if (params.deltaY === 0 || Math.abs(params.deltaY) < Math.abs(params.deltaX)) return null;
	if (params.deltaMode === DELTA_MODE_LINE) return params.deltaY * LINE_HEIGHT_PX;
	if (params.deltaMode === DELTA_MODE_PAGE) return params.deltaY * params.clientWidth;
	return params.deltaY;
}

/** Manages horizontal wheel/touch scrolling, resize-driven scroll preservation, and deferred scroll targets for a bar element. */
export class BarScrollController {
	private pendingScroll: ScrollTarget | null = null;
	private lastClientWidth = 0;
	private lastScrollWidth = 0;
	private lastScrollLeft = 0;
	private readonly cleanups: Array<() => void> = [];

	request(target: ScrollTarget): void {
		this.pendingScroll = target;
	}

	attach(bar: HTMLElement): void {
		const onWheel = (evt: WheelEvent) => {
			const delta = computeWheelHorizontalDelta({
				deltaX: evt.deltaX,
				deltaY: evt.deltaY,
				deltaMode: evt.deltaMode,
				clientWidth: bar.clientWidth,
				scrollWidth: bar.scrollWidth,
			});
			if (delta === null) return;
			evt.preventDefault();
			bar.scrollLeft += delta;
		};
		bar.addEventListener("wheel", onWheel, { passive: false });
		this.cleanups.push(() => bar.removeEventListener("wheel", onWheel));

		const onScroll = () => {
			if (bar.clientWidth <= 0) return;
			this.lastScrollLeft = bar.scrollLeft;
			this.lastScrollWidth = bar.scrollWidth;
		};
		bar.addEventListener("scroll", onScroll, { passive: true });
		this.cleanups.push(() => bar.removeEventListener("scroll", onScroll));

		const stopTouch = (evt: TouchEvent) => {
			evt.stopPropagation();
		};
		bar.addEventListener("touchstart", stopTouch, { passive: true });
		bar.addEventListener("touchmove", stopTouch, { passive: true });
		bar.addEventListener("touchend", stopTouch, { passive: true });
		bar.addEventListener("touchcancel", stopTouch, { passive: true });
		this.cleanups.push(
			() => bar.removeEventListener("touchstart", stopTouch),
			() => bar.removeEventListener("touchmove", stopTouch),
			() => bar.removeEventListener("touchend", stopTouch),
			() => bar.removeEventListener("touchcancel", stopTouch),
		);

		if (typeof ResizeObserver !== "undefined") {
			const observer = new ResizeObserver(() => {
				const width = bar.clientWidth;
				const decision = computeResizeScrollLeft({
					prevClientWidth: this.lastClientWidth,
					clientWidth: width,
					scrollWidth: bar.scrollWidth,
					pendingTarget: this.pendingScroll,
				});
				this.pendingScroll = decision.nextPendingTarget;
				if (decision.scrollLeft !== null && Math.abs(bar.scrollLeft - decision.scrollLeft) > 1) {
					bar.scrollLeft = decision.scrollLeft;
				}
				if (width > 0) {
					this.lastClientWidth = width;
					this.lastScrollWidth = bar.scrollWidth;
					this.lastScrollLeft = bar.scrollLeft;
				}
			});
			observer.observe(bar);
			this.cleanups.push(() => observer.disconnect());
		}
	}

	capturePreserved(bar: HTMLElement): ScrollTarget {
		const prevClientWidth = bar.clientWidth > 0 ? bar.clientWidth : this.lastClientWidth;
		const prevScrollWidth = bar.clientWidth > 0 ? bar.scrollWidth : this.lastScrollWidth;
		const prevScrollLeft = bar.clientWidth > 0 ? bar.scrollLeft : this.lastScrollLeft;
		return computePreservedScrollTarget({
			prevClientWidth,
			prevScrollWidth,
			scrollLeft: prevScrollLeft,
		});
	}

	applyAfterRender(bar: HTMLElement, fallback: ScrollTarget): void {
		const target = this.pendingScroll ?? fallback;
		this.pendingScroll = null;
		if (bar.clientWidth <= 0) {
			this.pendingScroll = target;
			return;
		}
		const left = computeScrollLeft(bar.scrollWidth, bar.clientWidth, target);
		if (Math.abs(bar.scrollLeft - left) > 1) {
			bar.scrollLeft = left;
		}
		this.lastClientWidth = bar.clientWidth;
		this.lastScrollWidth = bar.scrollWidth;
		this.lastScrollLeft = bar.scrollLeft;
	}

	detach(): void {
		for (const cleanup of this.cleanups.splice(0)) cleanup();
		this.lastClientWidth = 0;
		this.lastScrollWidth = 0;
		this.lastScrollLeft = 0;
	}

	reset(): void {
		this.detach();
		this.pendingScroll = null;
	}
}
