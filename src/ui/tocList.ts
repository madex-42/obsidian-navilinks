import type { NoteHeading } from "../model/noteReader";
import { IconKey } from "./icons";
import { renderInfo, renderItem } from "./entryList";
import { computeTocLayout, type TocRowLayout } from "./tocLayout";

function renderIndentGuides(item: HTMLElement, layout: TocRowLayout): void {
	if (layout.depth > 0) {
		item.style.setProperty("--navilinks-level", String(layout.depth));
	}
	if (layout.skippedCount <= 0) return;
	const guides = item.createSpan({ cls: "navilinks-item-guides", attr: { "aria-hidden": "true" } });
	guides.style.setProperty("--navilinks-guide-start", String(layout.guideStart));
	for (let i = 0; i < layout.skippedCount; i++) {
		const slot = guides.createSpan({ cls: "navilinks-item-guide" });
		slot.createSpan({ cls: "navilinks-item-guide-dot" });
	}
}

export interface RenderTocOptions {
	colorfulHeadings?: boolean;
}

/** Fully expanded, indented list of all headings; each carries an H1..H6 marker. */
export function renderToc(
	parent: HTMLElement,
	headings: NoteHeading[],
	onSelect: (heading: NoteHeading) => void,
	options?: RenderTocOptions,
): void {
	if (headings.length === 0) {
		renderInfo(parent, "no heading");
		return;
	}
	if (options?.colorfulHeadings) {
		parent.addClass("navilinks-toc--colorful");
	}
	const layouts = computeTocLayout(headings.map((h) => h.level));
	headings.forEach((heading, index) => {
		const layout = layouts[index];
		renderItem(parent, {
			icon: `h${layout.level}` as IconKey,
			label: heading.heading,
			className: `navilinks-item--toc navilinks-item--h${layout.level}`,
			leading: (item) => renderIndentGuides(item, layout),
			onActivate: () => onSelect(heading),
		});
	});
}
