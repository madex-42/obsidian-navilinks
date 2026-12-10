import assert from "node:assert/strict";
import test from "node:test";
import { FloatingPanel } from "./floatingPanel";
import { Popover } from "./popover";

interface FakeEl {
	cls?: string;
	attr?: Record<string, string>;
	style: Record<string, string>;
	offsetWidth: number;
	removed: boolean;
	classes: Set<string>;
	attributes: Map<string, string>;
	ownerDocument?: FakeDoc;
	addClass(cls: string): void;
	removeClass(cls: string): void;
	setAttribute(name: string, value: string): void;
	getBoundingClientRect(): { left: number; right: number; top: number; bottom: number; width: number };
	remove(): void;
	contains(node: unknown): boolean;
	querySelector(): null;
}

interface FakeDoc {
	defaultView: {
		innerWidth: number;
		innerHeight: number;
		Node: typeof Object;
		addEventListener(): void;
		removeEventListener(): void;
	};
	body: {
		children: FakeEl[];
		createDiv(opts: { cls?: string; attr?: Record<string, string> }): FakeEl;
	};
	addEventListener(): void;
	removeEventListener(): void;
}

function createFakeEl(rect: { left: number; top: number; width: number; bottom: number }, doc?: FakeDoc): FakeEl {
	return {
		style: {},
		offsetWidth: 240,
		removed: false,
		classes: new Set(),
		attributes: new Map(),
		ownerDocument: doc,
		addClass(cls: string) {
			this.classes.add(cls);
		},
		removeClass(cls: string) {
			this.classes.delete(cls);
		},
		setAttribute(name: string, value: string) {
			this.attributes.set(name, value);
		},
		getBoundingClientRect() {
			return {
				left: rect.left,
				right: rect.left + rect.width,
				top: rect.top,
				bottom: rect.bottom,
				width: rect.width,
			};
		},
		remove() {
			this.removed = true;
			if (doc) {
				const idx = doc.body.children.indexOf(this);
				if (idx !== -1) doc.body.children.splice(idx, 1);
			}
		},
		contains() {
			return false;
		},
		querySelector() {
			return null;
		},
	};
}

function createFakeEnv(viewportHeight = 800, anchorBottom = 44) {
	const doc: FakeDoc = {
		defaultView: {
			innerWidth: 1000,
			innerHeight: viewportHeight,
			Node: Object,
			addEventListener() {},
			removeEventListener() {},
		},
		body: {
			children: [],
			createDiv(opts) {
				const child = createFakeEl({ left: 0, top: 0, width: 240, bottom: 100 }, doc);
				child.cls = opts.cls;
				child.attr = opts.attr;
				doc.body.children.push(child);
				return child;
			},
		},
		addEventListener() {},
		removeEventListener() {},
	};
	const anchor = createFakeEl({ left: 200, top: anchorBottom - 24, width: 24, bottom: anchorBottom }, doc);
	return { doc, anchor };
}

test("Popover lowers panel by 10px, centers indicator dot in the gap, and removes dot on close", () => {
	const { doc, anchor } = createFakeEnv(800, 44);

	Popover.toggle(anchor as unknown as HTMLElement, () => {});

	assert.equal(doc.body.children.length, 2);
	const [panel, dot] = doc.body.children;
	assert.equal(panel.cls, "navilinks-popover");
	assert.equal(panel.style.top, "54px");
	assert.equal(panel.style.maxHeight, "738px");
	assert.equal(dot.cls, "navilinks-popover-dot");
	assert.equal(dot.attr?.["aria-hidden"], "true");
	assert.equal(dot.style.left, "212px");
	assert.equal(dot.style.top, "49px");

	FloatingPanel.closeCurrent(doc as unknown as Document);

	assert.equal(panel.removed, true);
	assert.equal(dot.removed, true);
	assert.equal(doc.body.children.length, 0);
});

test("Popover enforces minimum maxHeight in short viewports", () => {
	const { doc, anchor } = createFakeEnv(300, 250);

	Popover.toggle(anchor as unknown as HTMLElement, () => {});

	const [panel, dot] = doc.body.children;
	assert.equal(panel.style.top, "260px");
	assert.equal(panel.style.maxHeight, "120px");
	assert.equal(dot.style.top, "255px");

	FloatingPanel.closeCurrent(doc as unknown as Document);
});
