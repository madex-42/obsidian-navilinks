import assert from "node:assert/strict";
import test from "node:test";
import {
	computePreservedScrollTarget,
	computeResizeScrollLeft,
	computeScrollLeft,
	computeWheelHorizontalDelta,
} from "./barScroll";

test("computeScrollLeft scrolls to rightmost on end, 0 on start, and clamps numeric offsets", () => {
	assert.equal(computeScrollLeft(600, 320, "end"), 280);
	assert.equal(computeScrollLeft(600, 320, "start"), 0);
	assert.equal(computeScrollLeft(280, 320, "end"), 0);
	assert.equal(computeScrollLeft(600, 320, 140), 140);
	assert.equal(computeScrollLeft(600, 320, 400), 280);
	assert.equal(computeScrollLeft(600, 320, -25), 0);
	assert.equal(computeScrollLeft(280, 320, 100), 0);
	assert.equal(computeScrollLeft(600, 320, Number.NaN), 280);
});

test("computePreservedScrollTarget preserves offset only when previously overflowing and scrolled left", () => {
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 0, prevScrollWidth: 500, scrollLeft: 40 }), "end");
	// Non-overflowing bar transitioning to overflowing stays anchored at the right end.
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 400, prevScrollWidth: 400, scrollLeft: 0 }), "end");
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 400, prevScrollWidth: 320, scrollLeft: 0 }), "end");
	// Right-edge growth stays anchored at the right end (including within 1px subpixel tolerance).
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 300, prevScrollWidth: 500, scrollLeft: 200 }), "end");
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 300, prevScrollWidth: 500, scrollLeft: 199.5 }), "end");
	// Scrolled left of the right end preserves numeric offset (including 0 at leftmost edge).
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 300, prevScrollWidth: 500, scrollLeft: 120 }), 120);
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 300, prevScrollWidth: 500, scrollLeft: 0 }), 0);
	assert.equal(computePreservedScrollTarget({ prevClientWidth: 300, prevScrollWidth: 500, scrollLeft: -10 }), 0);
});

test("computeResizeScrollLeft defers pending target while width is 0 and applies when visible", () => {
	assert.deepEqual(
		computeResizeScrollLeft({ prevClientWidth: 0, clientWidth: 0, scrollWidth: 500, pendingTarget: "end" }),
		{ scrollLeft: null, nextPendingTarget: "end" },
	);
	assert.deepEqual(
		computeResizeScrollLeft({ prevClientWidth: 0, clientWidth: 300, scrollWidth: 500, pendingTarget: "end" }),
		{ scrollLeft: 200, nextPendingTarget: null },
	);
	assert.deepEqual(
		computeResizeScrollLeft({ prevClientWidth: 0, clientWidth: 300, scrollWidth: 500, pendingTarget: "start" }),
		{ scrollLeft: 0, nextPendingTarget: null },
	);
	assert.deepEqual(
		computeResizeScrollLeft({ prevClientWidth: 0, clientWidth: 300, scrollWidth: 500, pendingTarget: 260 }),
		{ scrollLeft: 200, nextPendingTarget: null },
	);
});

test("computeResizeScrollLeft snaps to right end when pane shrinks and overflows", () => {
	assert.deepEqual(
		computeResizeScrollLeft({ prevClientWidth: 500, clientWidth: 350, scrollWidth: 480, pendingTarget: null }),
		{ scrollLeft: 130, nextPendingTarget: null },
	);
	assert.deepEqual(
		computeResizeScrollLeft({ prevClientWidth: 350, clientWidth: 400, scrollWidth: 480, pendingTarget: null }),
		{ scrollLeft: null, nextPendingTarget: null },
	);
	assert.deepEqual(
		computeResizeScrollLeft({ prevClientWidth: 600, clientWidth: 500, scrollWidth: 480, pendingTarget: null }),
		{ scrollLeft: null, nextPendingTarget: null },
	);
});

test("computeWheelHorizontalDelta translates vertical wheel only when overflowing", () => {
	assert.equal(
		computeWheelHorizontalDelta({ deltaX: 0, deltaY: 40, deltaMode: 0, clientWidth: 400, scrollWidth: 400 }),
		null,
	);
	assert.equal(
		computeWheelHorizontalDelta({ deltaX: 0, deltaY: 40, deltaMode: 0, clientWidth: 300, scrollWidth: 500 }),
		40,
	);
	assert.equal(
		computeWheelHorizontalDelta({ deltaX: 0, deltaY: 3, deltaMode: 1, clientWidth: 300, scrollWidth: 500 }),
		48,
	);
	assert.equal(
		computeWheelHorizontalDelta({ deltaX: 0, deltaY: -1, deltaMode: 2, clientWidth: 300, scrollWidth: 500 }),
		-300,
	);
	assert.equal(
		computeWheelHorizontalDelta({ deltaX: 25, deltaY: 5, deltaMode: 0, clientWidth: 300, scrollWidth: 500 }),
		null,
	);
});
