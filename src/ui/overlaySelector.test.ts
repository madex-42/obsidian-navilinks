import assert from "node:assert/strict";
import test from "node:test";
import { computeOverlayPosition } from "./overlaySelector";

test("computeOverlayPosition aligns row 0 icon exactly over covered bar item icon", () => {
	// Panel mounted at (0, 0); row 0 icon sits at local offset (29, 11) inside panel.
	// Covered bar item icon sits at (240, 56).
	const pos = computeOverlayPosition({
		coverRect: { left: 236, top: 52 },
		panelRect: { left: 0, top: 0 },
		panelWidth: 220,
		viewportWidth: 1200,
		viewportHeight: 800,
		anchorIconRect: { left: 240, top: 56 },
		itemIconRect: { left: 29, top: 11 },
	});

	assert.deepEqual(pos, {
		left: 211,
		top: 45,
		maxHeight: 747, // 800 - 45 - 8
	});
});

test("computeOverlayPosition remains stable across reposition when panel is scrolled", () => {
	// Panel is already positioned at (211, 45) with local icon offset (29, 11).
	// After scrolling down 64px, itemIconRect.top shifts up by 64px: 56 - 64 = -8.
	const pos = computeOverlayPosition({
		coverRect: { left: 236, top: 52 },
		panelRect: { left: 211, top: 45 },
		panelWidth: 220,
		viewportWidth: 1200,
		viewportHeight: 800,
		anchorIconRect: { left: 240, top: 56 },
		itemIconRect: { left: 240, top: -8 },
		scrollTop: 64,
	});

	assert.deepEqual(pos, {
		left: 211,
		top: 45,
		maxHeight: 747,
	});
});

test("computeOverlayPosition clamps left edge to viewport margin", () => {
	// anchorIconRect.left (14) - localX (29) = -15 -> clamps to margin (8)
	const pos = computeOverlayPosition({
		coverRect: { left: 10, top: 50 },
		panelRect: { left: 0, top: 0 },
		panelWidth: 220,
		viewportWidth: 1200,
		viewportHeight: 800,
		anchorIconRect: { left: 14, top: 54 },
		itemIconRect: { left: 29, top: 10 },
	});

	assert.equal(pos.left, 8);
	assert.equal(pos.top, 44);
});

test("computeOverlayPosition clamps right edge to viewport margin", () => {
	// targetLeft = 1100 - 29 = 1071, but maxLeft = 1200 - 220 - 8 = 972
	const pos = computeOverlayPosition({
		coverRect: { left: 1096, top: 50 },
		panelRect: { left: 0, top: 0 },
		panelWidth: 220,
		viewportWidth: 1200,
		viewportHeight: 800,
		anchorIconRect: { left: 1100, top: 54 },
		itemIconRect: { left: 29, top: 10 },
	});

	assert.equal(pos.left, 972);
	assert.equal(pos.top, 44);
});

test("computeOverlayPosition clamps top edge to viewport margin and enforces minimum maxHeight", () => {
	// Top clamping: anchorIconRect.top (12) - localY (14) = -2 -> clamps to margin (8)
	const topClamped = computeOverlayPosition({
		coverRect: { left: 200, top: 8 },
		panelRect: { left: 0, top: 0 },
		panelWidth: 220,
		viewportWidth: 1200,
		viewportHeight: 800,
		anchorIconRect: { left: 204, top: 12 },
		itemIconRect: { left: 29, top: 14 },
	});
	assert.equal(topClamped.top, 8);
	assert.equal(topClamped.maxHeight, 784);

	// Minimum maxHeight floor (120) when near bottom of a very short viewport
	const shortViewport = computeOverlayPosition({
		coverRect: { left: 200, top: 250 },
		panelRect: { left: 0, top: 0 },
		panelWidth: 220,
		viewportWidth: 1200,
		viewportHeight: 300,
		anchorIconRect: { left: 204, top: 254 },
		itemIconRect: { left: 29, top: 10 },
	});
	assert.equal(shortViewport.top, 244);
	assert.equal(shortViewport.maxHeight, 120);
});

test("computeOverlayPosition falls back to coverRect when either icon rect is absent", () => {
	const pos = computeOverlayPosition({
		coverRect: { left: 180, top: 48 },
		panelRect: { left: 0, top: 0 },
		panelWidth: 200,
		viewportWidth: 1200,
		viewportHeight: 800,
		anchorIconRect: null,
		itemIconRect: { left: 29, top: 10 },
	});

	assert.deepEqual(pos, {
		left: 180,
		top: 48,
		maxHeight: 744,
	});
});

test("computeOverlayPosition pins left to margin when panel is wider than viewport", () => {
	const pos = computeOverlayPosition({
		coverRect: { left: 50, top: 48 },
		panelRect: { left: 0, top: 0 },
		panelWidth: 400,
		viewportWidth: 320,
		viewportHeight: 600,
		anchorIconRect: { left: 54, top: 52 },
		itemIconRect: { left: 20, top: 10 },
	});

	assert.equal(pos.left, 8);
});
