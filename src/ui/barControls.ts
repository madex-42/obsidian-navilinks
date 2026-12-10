import { applyIcon, IconKey } from "./icons";
import { OverlaySelector, OverlaySelectorBuilder, OverlaySelectorOptions } from "./overlaySelector";
import { Popover, PopoverBuilder, PopoverIconAlign, PopoverOptions } from "./popover";

export const BAR_ICON_ALIGN: PopoverIconAlign = {
	anchorSelector: ".navilinks-label-icon",
	itemSelector: ".navilinks-item-icon",
};

/** Wires a trigger button to toggle a Popover and sets its popup ARIA attributes. */
export function attachDropdown(
	trigger: HTMLElement,
	build: PopoverBuilder,
	options?: PopoverOptions,
): void {
	trigger.setAttribute("aria-haspopup", options?.role ?? "menu");
	trigger.setAttribute("aria-expanded", "false");
	trigger.addEventListener("click", () => Popover.toggle(trigger, build, options));
}

/** Wires a trigger button to toggle an OverlaySelector and sets its popup ARIA attributes. */
export function attachSelector(
	trigger: HTMLElement,
	build: OverlaySelectorBuilder,
	options?: OverlaySelectorOptions,
): void {
	trigger.setAttribute("aria-haspopup", options?.role ?? "tree");
	trigger.setAttribute("aria-expanded", "false");
	trigger.addEventListener("click", () => OverlaySelector.toggle(trigger, build, options));
}

export function renderLabelButton(
	parent: HTMLElement,
	opts: {
		icon: IconKey;
		label: string;
		className: string;
		inactive?: boolean;
		withChevron?: boolean;
		trailingArrow?: { inactive: boolean };
	},
): HTMLElement {
	const button = parent.createEl("button", {
		cls: `navilinks-label ${opts.className}`,
		attr: { type: "button" },
	});
	applyIcon(button.createSpan({ cls: "navilinks-label-icon" }), opts.icon);
	button.createSpan({ cls: "navilinks-label-text", text: opts.label, attr: { title: opts.label } });
	if (opts.withChevron) {
		const chevron = button.createSpan({ cls: "navilinks-label-chevron", attr: { "aria-hidden": "true" } });
		applyIcon(chevron, "chevronsUpDown");
	}
	if (opts.trailingArrow) {
		const arrow = button.createSpan({
			cls: opts.trailingArrow.inactive ? "navilinks-label-arrow is-inactive" : "navilinks-label-arrow",
			attr: { "aria-hidden": "true" },
		});
		applyIcon(arrow, "triangleLeft");
	}
	if (opts.inactive) {
		button.addClass("is-inactive");
		button.setAttribute("aria-disabled", "true");
		button.tabIndex = -1;
	}
	return button;
}

export function renderIconButton(
	parent: HTMLElement,
	opts: {
		icon: IconKey;
		ariaLabel: string;
		title?: string;
		className?: string;
		wrapIcon?: boolean;
	},
): HTMLElement {
	const cls = opts.className ? `navilinks-icon-button ${opts.className}` : "navilinks-icon-button";
	const attr: Record<string, string> = { type: "button", "aria-label": opts.ariaLabel };
	if (opts.title) attr.title = opts.title;
	const button = parent.createEl("button", { cls, attr });
	const target = opts.wrapIcon ? button.createSpan({ cls: "navilinks-label-icon" }) : button;
	applyIcon(target, opts.icon);
	return button;
}

export function renderIconDropdown(
	parent: HTMLElement,
	opts: {
		icon: IconKey;
		ariaLabel: string;
		title?: string;
		className?: string;
		wrapIcon?: boolean;
		popover?: PopoverOptions;
		build: PopoverBuilder;
	},
): HTMLElement {
	const button = renderIconButton(parent, opts);
	attachDropdown(button, opts.build, opts.popover);
	return button;
}

/** The triangular arrow button between backlinks that triggers the dropdown list. */
export function renderArrowButton(parent: HTMLElement, inactive: boolean): HTMLElement {
	const button = parent.createEl("button", {
		cls: "navilinks-arrow-button",
		attr: { type: "button", "aria-label": "Show backlinks" },
	});
	applyIcon(button, "triangleLeft");
	if (inactive) {
		button.addClass("is-inactive");
		button.setAttribute("aria-disabled", "true");
		button.tabIndex = -1;
	}
	return button;
}

/** The single chevron button that prepends earlier backlinks to the bar. */
export function renderExpandBacklinksButton(parent: HTMLElement, onExpand: () => void): HTMLElement {
	const button = parent.createEl("button", {
		cls: "navilinks-chevron-button navilinks-expand-backlinks-button",
		attr: {
			type: "button",
			"aria-label": "Show earlier backlink",
			title: "Show earlier backlink",
		},
	});
	applyIcon(button, "chevronLeft");
	button.addEventListener("click", onExpand);
	return button;
}
