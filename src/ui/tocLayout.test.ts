import assert from "node:assert/strict";
import test from "node:test";
import { computeTocLayout } from "./tocLayout";

test("computeTocLayout returns empty array for empty input", () => {
	assert.deepEqual(computeTocLayout([]), []);
});

test("consecutive nested headings show no guide dots", () => {
	assert.deepEqual(computeTocLayout([1, 2, 2, 3, 4, 4, 3, 2]), [
		{ level: 1, depth: 0, skippedCount: 0, guideStart: 0 },
		{ level: 2, depth: 1, skippedCount: 0, guideStart: 1 },
		{ level: 2, depth: 1, skippedCount: 0, guideStart: 1 },
		{ level: 3, depth: 2, skippedCount: 0, guideStart: 2 },
		{ level: 4, depth: 3, skippedCount: 0, guideStart: 3 },
		{ level: 4, depth: 3, skippedCount: 0, guideStart: 3 },
		{ level: 3, depth: 2, skippedCount: 0, guideStart: 2 },
		{ level: 2, depth: 1, skippedCount: 0, guideStart: 1 },
	]);
});

test("single skip (H3 -> H5) shows 1 dot in H4 column and following H4 returns to H3 without dots", () => {
	assert.deepEqual(computeTocLayout([1, 2, 3, 5, 4]), [
		{ level: 1, depth: 0, skippedCount: 0, guideStart: 0 },
		{ level: 2, depth: 1, skippedCount: 0, guideStart: 1 },
		{ level: 3, depth: 2, skippedCount: 0, guideStart: 2 },
		{ level: 5, depth: 4, skippedCount: 1, guideStart: 3 },
		{ level: 4, depth: 3, skippedCount: 0, guideStart: 3 },
	]);
});

test("multiple skips (H2 -> H5, H1 -> H6) show one dot per skipped level", () => {
	assert.deepEqual(computeTocLayout([1, 2, 5, 6, 5]), [
		{ level: 1, depth: 0, skippedCount: 0, guideStart: 0 },
		{ level: 2, depth: 1, skippedCount: 0, guideStart: 1 },
		{ level: 5, depth: 4, skippedCount: 2, guideStart: 2 },
		{ level: 6, depth: 5, skippedCount: 0, guideStart: 5 },
		{ level: 5, depth: 4, skippedCount: 2, guideStart: 2 },
	]);

	assert.deepEqual(computeTocLayout([1, 6]), [
		{ level: 1, depth: 0, skippedCount: 0, guideStart: 0 },
		{ level: 6, depth: 5, skippedCount: 4, guideStart: 1 },
	]);
});

test("non-H1 top heading computes depth and skipped columns relative to top", () => {
	assert.deepEqual(computeTocLayout([2, 4, 3]), [
		{ level: 2, depth: 0, skippedCount: 0, guideStart: 0 },
		{ level: 4, depth: 2, skippedCount: 1, guideStart: 1 },
		{ level: 3, depth: 1, skippedCount: 0, guideStart: 1 },
	]);
});

test("deep leading heading before top heading skips relative to top", () => {
	assert.deepEqual(computeTocLayout([3, 2, 1]), [
		{ level: 3, depth: 2, skippedCount: 1, guideStart: 1 },
		{ level: 2, depth: 1, skippedCount: 0, guideStart: 1 },
		{ level: 1, depth: 0, skippedCount: 0, guideStart: 0 },
	]);
});

test("clamps out-of-range heading levels to 1..6", () => {
	assert.deepEqual(computeTocLayout([0, 8]), [
		{ level: 1, depth: 0, skippedCount: 0, guideStart: 0 },
		{ level: 6, depth: 5, skippedCount: 4, guideStart: 1 },
	]);
});
