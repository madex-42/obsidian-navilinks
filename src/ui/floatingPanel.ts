export type FloatingPanelRole = "menu" | "tree";

export interface PanelIconAlign {
	anchorSelector: string;
	itemSelector: string;
}

const ITEM_SELECTOR = '[role="menuitem"]:not([aria-disabled="true"]), [role="treeitem"]:not([aria-disabled="true"])';

/**
 * Shared base for floating panels (downward popovers and covering overlay selectors).
 * Owns single-active-panel-per-document lifecycle, DOM mounting, trigger open/ARIA state,
 * dismissal listeners, and ArrowUp/ArrowDown keyboard focus cycling.
 */
export abstract class FloatingPanel {
	private static readonly activeByDoc = new Map<Document, FloatingPanel>();

	protected el: HTMLElement | null = null;
	private readonly cleanups: Array<() => void> = [];

	protected constructor(
		protected readonly anchor: HTMLElement,
		private readonly role: FloatingPanelRole,
	) {}

	/** Closes the active panel in `doc`, or all active panels across windows when `doc` is omitted. */
	static closeCurrent(doc?: Document): void {
		if (doc) {
			FloatingPanel.activeByDoc.get(doc)?.close();
			return;
		}
		for (const panel of [...FloatingPanel.activeByDoc.values()]) {
			panel.close();
		}
	}

	/** Closes the active panel in `container`'s document only if its anchor lives inside `container`. */
	static closeIfInside(container: HTMLElement | null): void {
		if (!container) return;
		const active = FloatingPanel.activeByDoc.get(container.ownerDocument);
		if (active && container.contains(active.anchor)) {
			active.close();
		}
	}

	/** Opens a panel for the anchor, or closes it when that anchor's panel is already open. */
	protected static toggleFor(anchor: HTMLElement, create: () => FloatingPanel): void {
		const doc = anchor.ownerDocument;
		if (FloatingPanel.activeByDoc.get(doc)?.anchor === anchor) {
			FloatingPanel.closeCurrent(doc);
			return;
		}
		create().open();
	}

	protected abstract renderContent(container: HTMLElement): void;
	protected abstract position(win: Window): void;

	protected open(): void {
		const doc = this.anchor.ownerDocument;
		const win = doc.defaultView ?? window;

		FloatingPanel.closeCurrent(doc);
		FloatingPanel.activeByDoc.set(doc, this);

		const el = doc.body.createDiv({ cls: "navilinks-popover", attr: { role: this.role } });
		this.el = el;
		this.anchor.addClass("is-open");
		this.anchor.setAttribute("aria-expanded", "true");

		this.renderContent(el);
		this.position(win);

		const onPointerDown = (evt: PointerEvent) => {
			const target = evt.target as Node | null;
			if (target && this.containsTarget(target)) return;
			this.close();
		};
		const onKeyDown = (evt: KeyboardEvent) => this.onKeyDown(evt);
		const onScroll = (evt: Event) => {
			if (evt.target instanceof win.Node && this.containsTarget(evt.target, false)) return;
			this.close();
		};
		const onResize = () => this.close();

		doc.addEventListener("pointerdown", onPointerDown, true);
		doc.addEventListener("keydown", onKeyDown, true);
		win.addEventListener("scroll", onScroll, true);
		win.addEventListener("resize", onResize);
		this.cleanups.push(
			() => doc.removeEventListener("pointerdown", onPointerDown, true),
			() => doc.removeEventListener("keydown", onKeyDown, true),
			() => win.removeEventListener("scroll", onScroll, true),
			() => win.removeEventListener("resize", onResize),
		);
	}

	close(): void {
		if (!this.el) return;
		const doc = this.anchor.ownerDocument;
		for (const cleanup of this.cleanups.splice(0)) cleanup();
		this.el.remove();
		this.el = null;
		this.anchor.removeClass("is-open");
		this.anchor.setAttribute("aria-expanded", "false");
		if (FloatingPanel.activeByDoc.get(doc) === this) {
			FloatingPanel.activeByDoc.delete(doc);
		}
	}

	/** Recomputes position (e.g. after dynamic content changes or tree expansion). */
	reposition(): void {
		if (!this.el) return;
		const win = this.anchor.ownerDocument.defaultView ?? window;
		this.position(win);
	}

	private containsTarget(target: Node, includeAnchors = true): boolean {
		if (this.el?.contains(target)) return true;
		if (includeAnchors && this.anchor.contains(target)) return true;
		return false;
	}

	private onKeyDown(evt: KeyboardEvent): void {
		const doc = this.anchor.ownerDocument;
		const el = this.el;
		if (!el) return;

		if (evt.key === "Escape") {
			evt.preventDefault();
			evt.stopPropagation();
			this.close();
			this.anchor.focus();
			return;
		}

		if (evt.key !== "ArrowDown" && evt.key !== "ArrowUp") return;
		const items = Array.from(el.querySelectorAll<HTMLElement>(ITEM_SELECTOR)).filter(
			(item) => item.offsetParent !== null,
		);
		if (items.length === 0) return;
		evt.preventDefault();
		const index = items.indexOf(doc.activeElement as HTMLElement);
		const step = evt.key === "ArrowDown" ? 1 : -1;
		const next = index === -1 ? (step === 1 ? 0 : items.length - 1) : (index + step + items.length) % items.length;
		items[next].focus();
	}
}
