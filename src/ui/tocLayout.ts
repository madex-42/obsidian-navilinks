export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface TocRowLayout {
	level: HeadingLevel;
	depth: number;
	skippedCount: number;
	guideStart: number;
}

function clampHeadingLevel(rawLevel: number): HeadingLevel {
	return Math.min(6, Math.max(1, rawLevel)) as HeadingLevel;
}

/**
 * Computes visual indent depth and skipped-level guide dots for a flat sequence of heading levels.
 * Guide dots appear only when a heading skips one or more levels relative to its enclosing parent
 * heading (or relative to the top heading when no shallower preceding heading exists).
 */
export function computeTocLayout(rawLevels: readonly number[]): TocRowLayout[] {
	if (rawLevels.length === 0) return [];
	const levels = rawLevels.map(clampHeadingLevel);
	const top = Math.min(...levels);
	const stack: HeadingLevel[] = [];

	return levels.map((level) => {
		while (stack.length > 0 && stack[stack.length - 1] >= level) {
			stack.pop();
		}
		const parentLevel = stack.length > 0 ? stack[stack.length - 1] : top;
		const depth = level - top;
		const skippedCount = Math.max(0, level - parentLevel - 1);
		const guideStart = depth - skippedCount;
		stack.push(level);
		return { level, depth, skippedCount, guideStart };
	});
}
