import { RawLink, stripEmbedSize } from "./outgoing";

const URL_PART = "(?:[a-z][a-z0-9+.-]*:\\/\\/|mailto:|tel:)[^\\s)>]+";
const MARKDOWN_LINK = new RegExp(`(!?)\\[([^\\]]*)\\]\\(\\s*<?(${URL_PART})>?(?:\\s+(?:"[^"]*"|'[^']*'))?\\s*\\)`, "gi");
const AUTOLINK = new RegExp(`<(${URL_PART})>`, "gi");
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;

/** Blanks inline code spans, keeping the text length so positions stay valid. */
function maskInlineCode(line: string): string {
	return line.replace(/(`+)[^`]*?\1/g, (span) => " ".repeat(span.length));
}

/**
 * Finds external links written as `[text](url)` or `<url>` in note text, in order.
 * Image embeds (`![](url)`) are included; bare URLs and anything inside code are ignored.
 */
export function extractExternalLinks(text: string): RawLink[] {
	const result: RawLink[] = [];
	let fence: string | null = null;

	text.split(/\r?\n/).forEach((line, index) => {
		const fenceMatch = FENCE.exec(line);
		if (fence) {
			if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
			return;
		}
		if (fenceMatch) {
			fence = fenceMatch[1];
			return;
		}

		const masked = maskInlineCode(line);
		const found: { at: number; link: RawLink }[] = [];

		// External image embeds (`![alt](url)`) count as links too.
		for (const match of masked.matchAll(MARKDOWN_LINK)) {
			const isEmbed = match[1] === "!";
			const rawDisplay = match[2].trim() || undefined;
			const url = match[3];
			found.push({
				at: match.index,
				link: {
					link: url,
					displayText: isEmbed ? stripEmbedSize(rawDisplay) : rawDisplay,
					line: index,
					col: match.index,
				},
			});
		}
		for (const match of masked.matchAll(AUTOLINK)) {
			found.push({ at: match.index, link: { link: match[1], line: index, col: match.index } });
		}

		found.sort((a, b) => a.at - b.at);
		for (const { link } of found) result.push(link);
	});

	return result;
}

/** Merges links by position (line, then column) in the note; stable for equal positions. */
export function mergeByLine<T extends { line: number; col?: number }>(first: T[], second: T[]): T[] {
	return [...first, ...second]
		.map((item, order) => ({ item, order }))
		.sort(
			(a, b) =>
				a.item.line - b.item.line || (a.item.col ?? 0) - (b.item.col ?? 0) || a.order - b.order,
		)
		.map(({ item }) => item);
}

