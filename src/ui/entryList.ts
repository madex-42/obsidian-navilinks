import { applyIcon, IconKey } from "./icons";

export interface ListItemOptions {
	/** Pass `null` to reserve an empty icon slot, or omit (`undefined`) to render no icon slot. */
	icon?: IconKey | null;
	label: string;
	/** Hover text; defaults to the label. */
	tooltip?: string;
	/** Small faint note after the label. */
	remark?: string;
	/** Small faint icon after the label. */
	remarkIcon?: IconKey;
	className?: string;
	role?: "menuitem" | "treeitem";
	attrs?: Record<string, string>;
	isActive?: boolean;
	leading?: (item: HTMLElement) => void;
	trailing?: (item: HTMLElement) => void;
	onActivate?: (evt: MouseEvent | KeyboardEvent, item: HTMLElement) => void;
	onKeyDown?: (evt: KeyboardEvent, item: HTMLElement) => void;
}

/** Generic list row: optional icon, label, optional remark. Rows without a handler are inert. */
export function renderItem(parent: HTMLElement, opts: ListItemOptions): HTMLElement {
	const disabled = !opts.onActivate;
	const item = parent.createDiv({
		cls: "navilinks-item",
		attr: {
			role: opts.role ?? "menuitem",
			tabindex: disabled ? "-1" : "0",
			...opts.attrs,
		},
	});
	if (opts.className) {
		for (const cls of opts.className.split(" ")) {
			if (cls) item.addClass(cls);
		}
	}
	if (opts.isActive) item.addClass("is-active");
	if (disabled) {
		item.addClass("is-disabled");
		item.setAttribute("aria-disabled", "true");
	}
	opts.leading?.(item);

	if (opts.icon !== undefined) {
		const iconEl = item.createSpan({ cls: "navilinks-item-icon" });
		if (opts.icon) applyIcon(iconEl, opts.icon);
	}
	item.createSpan({ cls: "navilinks-item-label", text: opts.label, attr: { title: opts.tooltip ?? opts.label } });
	if (opts.remark) {
		item.createSpan({ cls: "navilinks-item-remark", text: opts.remark });
	} else if (opts.remarkIcon) {
		const remarkEl = item.createSpan({ cls: "navilinks-item-remark", attr: { "aria-hidden": "true" } });
		applyIcon(remarkEl, opts.remarkIcon);
	}
	opts.trailing?.(item);

	const { onActivate, onKeyDown } = opts;
	if (onActivate) {
		item.addEventListener("click", (evt) => onActivate(evt, item));
	}
	if (onActivate || onKeyDown) {
		item.addEventListener("keydown", (evt) => {
			if (onActivate && (evt.key === "Enter" || evt.key === " ")) {
				evt.preventDefault();
				onActivate(evt, item);
				return;
			}
			onKeyDown?.(evt, item);
		});
	}
	return item;
}

export function renderInfo(parent: HTMLElement, text: string): HTMLElement {
	return renderItem(parent, { icon: null, label: text, className: "navilinks-item--info" });
}

export function renderDivider(parent: HTMLElement): HTMLElement {
	return parent.createDiv({ cls: "navilinks-divider", attr: { role: "separator" } });
}
