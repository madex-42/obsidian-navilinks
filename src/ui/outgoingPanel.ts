import type { OutgoingLink } from "../model/outgoing";
import { iconForLink } from "./icons";
import { renderInfo, renderItem } from "./entryList";

type Evt = MouseEvent | KeyboardEvent;

export interface OutgoingPanelOptions {
	links: OutgoingLink[];
	onLink: (link: OutgoingLink, evt: Evt) => void;
}

/** Outgoing links dropdown content, showing note links directly. */
export function renderOutgoingPanel(parent: HTMLElement, opts: OutgoingPanelOptions): void {
	if (opts.links.length === 0) {
		renderInfo(parent, "No links");
		return;
	}
	for (const link of opts.links) {
		const missingNote = link.kind === "brokenNote";
		renderItem(parent, {
			icon: iconForLink(link.kind),
			label: link.label,
			// An external link shows its full title and, on a second row, the URL itself.
			tooltip:
				link.kind === "external" && link.label !== link.link ? `${link.label}\n${link.link}` : link.kind === "external" ? link.link : undefined,
			className: missingNote ? "is-create" : link.kind === "brokenOther" ? "is-broken" : undefined,
			remark: missingNote ? "+" : undefined,
			onActivate: (evt) => opts.onLink(link, evt),
		});
	}
}
