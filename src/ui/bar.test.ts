/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import type { BarHost, BarPane } from "../host";
import type { BarFileInfo } from "../model/barModel";
import { createExcludeMatcher } from "../model/glob";
import type { NoteHeading } from "../model/noteReader";
import type { OutgoingLink } from "../model/outgoing";
import { FakeVault } from "../model/testing/fakeVault";
import { strategy as releasedStrategy } from "../parentChainStrategy/strategy";
import type { Entry, NaviLinksSettings } from "../types";
import { DEFAULT_SETTINGS } from "../types";
import { NaviBar } from "./bar";

interface FakeCreateOpts {
	cls?: string | string[];
	text?: string;
	attr?: Record<string, string>;
}

class FakeDoc {
	readonly body: FakeEl;
	readonly defaultView = {
		innerWidth: 1000,
		innerHeight: 800,
		addEventListener: () => {},
		removeEventListener: () => {},
		Node: FakeEl,
	};

	constructor() {
		this.body = new FakeEl("body", this);
	}

	addEventListener(): void {}
	removeEventListener(): void {}
}

class FakeEl {
	readonly tag: string;
	readonly classes = new Set<string>();
	readonly children: FakeEl[] = [];
	readonly attrs = new Map<string, string>();
	readonly listeners = new Map<string, Array<(evt: unknown) => void>>();
	readonly style: Record<string, unknown> = {
		setProperty(name: string, value: string) {
			this[name] = value;
		},
	};
	readonly ownerDocument: Document;
	textContent = "";
	parentElement: FakeEl | null = null;
	clientWidth = 400;
	scrollWidth = 200;
	scrollLeft = 0;
	offsetWidth = 200;
	scrollTop = 0;
	tabIndex = 0;

	constructor(tag = "div", doc?: FakeDoc) {
		this.tag = tag;
		this.ownerDocument = (doc ?? new FakeDoc()) as unknown as Document;
	}

	get isConnected(): boolean {
		return this.parentElement !== null;
	}

	get firstElementChild(): FakeEl | null {
		return this.children[0] ?? null;
	}

	get classList() {
		return {
			add: (...names: string[]) => {
				for (const name of names) this.classes.add(name);
			},
			contains: (name: string) => this.classes.has(name),
		};
	}

	private applyOpts(child: FakeEl, opts?: FakeCreateOpts): FakeEl {
		if (opts?.cls) {
			const parts = Array.isArray(opts.cls) ? opts.cls : [opts.cls];
			for (const part of parts) {
				for (const name of part.split(/\s+/).filter(Boolean)) child.classes.add(name);
			}
		}
		if (opts?.text !== undefined) child.textContent = opts.text;
		if (opts?.attr) {
			for (const [k, v] of Object.entries(opts.attr)) child.attrs.set(k, v);
		}
		return child;
	}

	createDiv(opts?: FakeCreateOpts): FakeEl {
		const child = this.applyOpts(new FakeEl("div", this.ownerDocument as unknown as FakeDoc), opts);
		this.appendChild(child);
		return child;
	}

	createEl(tag: string, opts?: FakeCreateOpts): FakeEl {
		const child = this.applyOpts(new FakeEl(tag, this.ownerDocument as unknown as FakeDoc), opts);
		this.appendChild(child);
		return child;
	}

	createSpan(opts?: FakeCreateOpts): FakeEl {
		const child = this.applyOpts(new FakeEl("span", this.ownerDocument as unknown as FakeDoc), opts);
		this.appendChild(child);
		return child;
	}

	createSvg(tag: string, opts?: FakeCreateOpts): FakeEl {
		const child = this.applyOpts(new FakeEl(tag, this.ownerDocument as unknown as FakeDoc), opts);
		this.appendChild(child);
		return child;
	}

	appendChild(child: FakeEl): FakeEl {
		child.parentElement = this;
		this.children.push(child);
		return child;
	}

	prepend(child: FakeEl): void {
		child.parentElement = this;
		this.children.unshift(child);
	}

	empty(): void {
		for (const child of this.children) child.parentElement = null;
		this.children.length = 0;
	}

	remove(): void {
		if (!this.parentElement) return;
		const idx = this.parentElement.children.indexOf(this);
		if (idx >= 0) this.parentElement.children.splice(idx, 1);
		this.parentElement = null;
	}

	addClass(cls: string): void {
		for (const name of cls.split(/\s+/).filter(Boolean)) this.classes.add(name);
	}

	removeClass(cls: string): void {
		for (const name of cls.split(/\s+/).filter(Boolean)) this.classes.delete(name);
	}

	toggleClass(cls: string, force: boolean): void {
		if (force) this.addClass(cls);
		else this.removeClass(cls);
	}

	setAttribute(name: string, value: string): void {
		this.attrs.set(name, value);
	}

	getBoundingClientRect(): { left: number; top: number; right: number; bottom: number; width: number; height: number } {
		return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
	}

	findAll(predicate: (el: FakeEl) => boolean, out: FakeEl[] = []): FakeEl[] {
		for (const child of this.children) {
			if (predicate(child)) out.push(child);
			child.findAll(predicate, out);
		}
		return out;
	}

	querySelector(selector: string): FakeEl | null {
		if (!selector.startsWith(".")) return null;
		const cls = selector.slice(1);
		return this.findAll((el) => el.classes.has(cls))[0] ?? null;
	}

	contains(node: FakeEl | null): boolean {
		if (!node) return false;
		if (node === this) return true;
		return this.children.some((c) => c.contains(node));
	}

	addEventListener(type: string, fn: (evt: unknown) => void): void {
		const list = this.listeners.get(type) ?? [];
		list.push(fn);
		this.listeners.set(type, list);
	}

	removeEventListener(type: string, fn: (evt: unknown) => void): void {
		const list = this.listeners.get(type);
		if (!list) return;
		const idx = list.indexOf(fn);
		if (idx >= 0) list.splice(idx, 1);
	}

	click(): void {
		const evt = { stopPropagation: () => {}, preventDefault: () => {} };
		for (const fn of this.listeners.get("click") ?? []) fn(evt);
	}
}

async function flushMicrotasks(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

test("NaviBar.sync deduplicates identical generation/file keys, re-renders on force, and retries after error", async () => {
	const g = globalThis as unknown as { createDiv?: () => FakeEl };
	const prevCreateDiv = g.createDiv;
	const prevConsoleError = console.error;
	g.createDiv = () => new FakeEl();
	console.error = () => {};

	try {
		const vault = new FakeVault(["Notes/A.md"]);
		let outgoingCalls = 0;
		let shouldFail = false;
		const host: BarHost = {
			vault,
			notes: {
				headings: () => [],
				internalOutgoingLinks: () => {
					outgoingCalls++;
					if (shouldFail) throw new Error("boom");
					return [];
				},
				outgoingLinksWithExternal: async () => null,
			},
			isPhone: false,
			settings: () => DEFAULT_SETTINGS,
			excluded: () => createExcludeMatcher([]),
			strategy: () => releasedStrategy,
		};

		const containerEl = new FakeEl();
		const pane: BarPane = {
			containerEl: containerEl as unknown as HTMLElement,
			file: () => ({ path: "Notes/A.md", extension: "md" }),
			navigation: {
				activateEntry: async () => {},
				revealFolder: async () => {},
				scrollToHeading: () => {},
				activateLink: async () => {},
			},
		};

		const bar = new NaviBar(host, pane);

		// First sync renders once.
		bar.sync(1, false);
		await flushMicrotasks();
		assert.equal(outgoingCalls, 1);

		// Same file + generation without force is skipped.
		bar.sync(1, false);
		await flushMicrotasks();
		assert.equal(outgoingCalls, 1);

		// Force bypasses deduplication.
		bar.sync(1, true);
		await flushMicrotasks();
		assert.equal(outgoingCalls, 2);

		// A failed render must not mark the new generation as rendered, so the next sync retries.
		shouldFail = true;
		bar.sync(2, false);
		await flushMicrotasks();
		assert.equal(outgoingCalls, 3);

		shouldFail = false;
		bar.sync(2, false);
		await flushMicrotasks();
		assert.equal(outgoingCalls, 4);

		// Once succeeded, generation 2 is deduplicated.
		bar.sync(2, false);
		await flushMicrotasks();
		assert.equal(outgoingCalls, 4);

		bar.destroy();
	} finally {
		g.createDiv = prevCreateDiv;
		console.error = prevConsoleError;
	}
});

async function mountBar(opts: {
	vault: FakeVault;
	filePath: string;
	settings?: Partial<NaviLinksSettings>;
	headings?: NoteHeading[];
}) {
	const doc = new FakeDoc();
	const containerEl = new FakeEl("div", doc);
	const activated: Entry[] = [];
	const revealed: string[] = [];
	const settings: NaviLinksSettings = { ...DEFAULT_SETTINGS, barMode: "add", ...opts.settings };

	const g = globalThis as unknown as { createDiv?: (o?: FakeCreateOpts) => FakeEl };
	const prevCreateDiv = g.createDiv;
	g.createDiv = (o?: FakeCreateOpts) => {
		const el = new FakeEl("div", doc);
		if (o?.cls) {
			for (const cls of Array.isArray(o.cls) ? o.cls : [o.cls]) el.addClass(cls);
		}
		return el;
	};

	const host: BarHost = {
		vault: opts.vault,
		notes: {
			headings: () => opts.headings ?? [],
			internalOutgoingLinks: () => [],
			outgoingLinksWithExternal: async () => null,
		},
		isPhone: false,
		settings: () => settings,
		excluded: () => createExcludeMatcher([]),
		strategy: () => releasedStrategy,
	};
	const pane: BarPane = {
		containerEl: containerEl as unknown as HTMLElement,
		file: () => ({ path: opts.filePath, extension: "md" }),
		navigation: {
			activateEntry: async (entry) => {
				activated.push(entry);
			},
			revealFolder: async (folderPath) => {
				revealed.push(folderPath);
			},
			scrollToHeading: () => {},
			activateLink: async () => {},
		},
	};

	const bar = new NaviBar(host, pane);
	bar.render();

	return {
		doc,
		containerEl,
		activated,
		revealed,
		cleanup: () => {
			bar.destroy();
			g.createDiv = prevCreateDiv;
		},
	};
}

function backlinkParts(containerEl: FakeEl): FakeEl[] {
	return containerEl.findAll((el) => el.classes.has("navilinks-part--backlink"));
}

function selectorLabels(doc: FakeDoc): string[] {
	const popover = doc.body.findAll((el) => el.classes.has("navilinks-popover"))[0];
	if (!popover) return [];
	return popover.findAll((el) => el.classes.has("navilinks-item-label")).map((el) => el.textContent);
}

function selectorItems(doc: FakeDoc): FakeEl[] {
	const popover = doc.body.findAll((el) => el.classes.has("navilinks-popover"))[0];
	if (!popover) return [];
	return popover.findAll((el) => el.classes.has("navilinks-item"));
}

test("backlinkClickOpensSelector disabled keeps separate label and arrow buttons and opens note on click", async () => {
	const vault = new FakeVault(["Leaf.md", "ParentA.md", "ParentB.md"], {
		"ParentA.md": ["Leaf.md"],
		"ParentB.md": ["Leaf.md"],
	});
	const ctx = await mountBar({ vault, filePath: "Leaf.md", settings: { backlinkClickOpensSelector: false } });
	try {
		const parts = backlinkParts(ctx.containerEl);
		assert.equal(parts.length, 1);
		const buttons = parts[0].findAll((el) => el.tag === "button");
		assert.equal(buttons.length, 2);
		assert.equal(buttons[0].classes.has("navilinks-selected"), true);
		assert.equal(buttons[0].classes.has("navilinks-selected--unified"), false);
		assert.equal(buttons[1].classes.has("navilinks-arrow-button"), true);

		buttons[0].click();
		assert.equal(ctx.activated.length, 1);
		assert.equal(ctx.activated[0].path, "ParentA.md");
		assert.equal(selectorLabels(ctx.doc).length, 0);
	} finally {
		ctx.cleanup();
	}
});

test("backlinkClickOpensSelector enabled renders one unified button for multi-backlink Note and opens selector on 1st click, note on 2nd", async () => {
	const vault = new FakeVault(["Leaf.md", "ParentA.md", "ParentB.md"], {
		"ParentA.md": ["Leaf.md"],
		"ParentB.md": ["Leaf.md"],
	});
	const ctx = await mountBar({ vault, filePath: "Leaf.md", settings: { backlinkClickOpensSelector: true } });
	try {
		const parts = backlinkParts(ctx.containerEl);
		assert.equal(parts.length, 1);
		const buttons = parts[0].findAll((el) => el.tag === "button");
		assert.equal(buttons.length, 1);
		assert.equal(buttons[0].classes.has("navilinks-selected--unified"), true);
		assert.equal(buttons[0].attrs.get("aria-haspopup"), "tree");
		const arrow = buttons[0].querySelector(".navilinks-label-arrow");
		assert.ok(arrow);
		assert.equal(arrow.classes.has("is-inactive"), false);

		// 1st click opens selector without opening the note.
		buttons[0].click();
		assert.equal(ctx.activated.length, 0);
		assert.deepEqual(selectorLabels(ctx.doc), ["ParentA", "ParentB"]);

		// 2nd click on row 0 opens ParentA.
		selectorItems(ctx.doc)[0].click();
		assert.equal(ctx.activated.length, 1);
		assert.equal(ctx.activated[0].path, "ParentA.md");
	} finally {
		ctx.cleanup();
	}
});

test("backlinkClickOpensSelector enabled opens 1-item selector for sole Note while keeping arrow faint", async () => {
	const vault = new FakeVault(["Leaf.md", "OnlyParent.md"], {
		"OnlyParent.md": ["Leaf.md"],
	});
	const ctx = await mountBar({ vault, filePath: "Leaf.md", settings: { backlinkClickOpensSelector: true } });
	try {
		const parts = backlinkParts(ctx.containerEl);
		assert.equal(parts.length, 1);
		const buttons = parts[0].findAll((el) => el.tag === "button");
		assert.equal(buttons.length, 1);
		const arrow = buttons[0].querySelector(".navilinks-label-arrow");
		assert.ok(arrow);
		assert.equal(arrow.classes.has("is-inactive"), true);

		buttons[0].click();
		assert.equal(ctx.activated.length, 0);
		assert.deepEqual(selectorLabels(ctx.doc), ["OnlyParent"]);

		selectorItems(ctx.doc)[0].click();
		assert.equal(ctx.activated.length, 1);
		assert.equal(ctx.activated[0].path, "OnlyParent.md");
	} finally {
		ctx.cleanup();
	}
});

test("backlinkClickOpensSelector enabled keeps arrow active for sole Folder Note", async () => {
	const vault = new FakeVault(["Mars/Mars.md", "Mars/Phobos.md"]);
	const ctx = await mountBar({ vault, filePath: "Mars/Phobos.md", settings: { backlinkClickOpensSelector: true } });
	try {
		const parts = backlinkParts(ctx.containerEl);
		assert.equal(parts.length, 1);
		const buttons = parts[0].findAll((el) => el.tag === "button");
		assert.equal(buttons.length, 1);
		const arrow = buttons[0].querySelector(".navilinks-label-arrow");
		assert.ok(arrow);
		assert.equal(arrow.classes.has("is-inactive"), false);

		buttons[0].click();
		assert.equal(ctx.activated.length, 0);
		assert.deepEqual(selectorLabels(ctx.doc), ["Mars"]);

		selectorItems(ctx.doc)[0].click();
		assert.equal(ctx.activated.length, 1);
		assert.equal(ctx.activated[0].kind, "folderNote");
		assert.equal(ctx.activated[0].path, "Mars");
	} finally {
		ctx.cleanup();
	}
});

test("backlinkClickOpensSelector enabled opens pre-expanded folder tree for sole plain Folder and reveals on 2nd click", async () => {
	const vault = new FakeVault(["Planets/Mars.md", "Planets/Venus.md"]);
	const ctx = await mountBar({ vault, filePath: "Planets/Mars.md", settings: { backlinkClickOpensSelector: true } });
	try {
		const parts = backlinkParts(ctx.containerEl);
		assert.equal(parts.length, 1);
		const buttons = parts[0].findAll((el) => el.tag === "button");
		assert.equal(buttons.length, 1);
		const arrow = buttons[0].querySelector(".navilinks-label-arrow");
		assert.ok(arrow);
		assert.equal(arrow.classes.has("is-inactive"), true);

		buttons[0].click();
		assert.equal(ctx.revealed.length, 0);
		// Pre-expanded: shows Planets plus its direct children Mars and Venus.
		assert.deepEqual(selectorLabels(ctx.doc), ["Planets", "Mars", "Venus"]);

		selectorItems(ctx.doc)[0].click();
		assert.deepEqual(ctx.revealed, ["Planets"]);
	} finally {
		ctx.cleanup();
	}
});

test("backlinkClickOpensSelector enabled opens full collapsed list for plain Folder with other backlinks", async () => {
	// Step 1 selects NoteA (linking to Leaf inside FolderA); Step 2 selects FolderA if we arrange FolderA with rest > 0.
	// Using explicit parent or fallback: Leaf is in FolderA and linked from NoteA; NoteA is also in FolderA? Simpler:
	// Leaf is in FolderA, and NoteA links to Leaf, so step 1 has [NoteA, FolderA].
	// To make FolderA selected with rest > 0, give Leaf an explicit parent? No, explicit parents are notes.
	// Instead, use a 2-hop chain where NoteA is already selected at step 1, and NoteA is inside FolderA AND linked from NoteA's child Leaf (mutual link):
	// Step 1 (for Leaf in FolderA): NoteA links to Leaf -> selects NoteA (list: [NoteA, FolderA]).
	// Step 2 (for NoteA in FolderA): Leaf links to NoteA -> list is [Leaf, FolderA].
	// Wait: Leaf is not yet selected! So step 2 selects Leaf, step 3 (for Leaf) has [NoteA, FolderA], skips NoteA, selects FolderA with rest = [NoteA]!
	const vault = new FakeVault(["FolderA/Leaf.md", "FolderA/Other.md", "NoteA.md"], {
		"NoteA.md": ["FolderA/Leaf.md"],
		"FolderA/Leaf.md": ["NoteA.md"],
	});
	const ctx = await mountBar({
		vault,
		filePath: "FolderA/Leaf.md",
		settings: { backlinkClickOpensSelector: true, maxBacklinkDepth: 3 },
	});
	try {
		const parts = backlinkParts(ctx.containerEl);
		// Leftmost part (step 3) has selected = FolderA, rest = [NoteA].
		assert.equal(parts.length, 3);
		const folderButton = parts[0].findAll((el) => el.tag === "button")[0];
		const arrow = folderButton.querySelector(".navilinks-label-arrow");
		assert.ok(arrow);
		assert.equal(arrow.classes.has("is-inactive"), false);

		folderButton.click();
		// Full backlink list (collapsed): FolderA followed by NoteA (NOT pre-expanded with Other.md).
		assert.deepEqual(selectorLabels(ctx.doc), ["FolderA", "NoteA"]);

		selectorItems(ctx.doc)[0].click();
		assert.deepEqual(ctx.revealed, ["FolderA"]);
	} finally {
		ctx.cleanup();
	}
});

test("TOC popover applies colorful class and heading level classes when colorfulTocHeadings is enabled", async () => {
	const vault = new FakeVault(["Notes/Doc.md"]);
	const headings: NoteHeading[] = [
		{ heading: "Title", level: 1, line: 0 },
		{ heading: "Section", level: 2, line: 3 },
		{ heading: "Detail", level: 6, line: 8 },
	];
	const ctx = await mountBar({
		vault,
		filePath: "Notes/Doc.md",
		headings,
		settings: { colorfulTocHeadings: true },
	});
	try {
		const tocButton = ctx.containerEl.findAll(
			(el) => el.tag === "button" && el.attrs.get("aria-label") === "Table of contents",
		)[0];
		assert.ok(tocButton);
		tocButton.click();

		const popover = ctx.doc.body.findAll((el) => el.classes.has("navilinks-popover"))[0];
		assert.ok(popover);
		assert.equal(popover.classes.has("navilinks-toc--colorful"), true);

		const items = selectorItems(ctx.doc);
		assert.equal(items.length, 3);
		assert.equal(items[0].classes.has("navilinks-item--h1"), true);
		assert.equal(items[1].classes.has("navilinks-item--h2"), true);
		assert.equal(items[2].classes.has("navilinks-item--h6"), true);
	} finally {
		ctx.cleanup();
	}
});

test("TOC popover omits colorful class when colorfulTocHeadings is disabled", async () => {
	const vault = new FakeVault(["Notes/Doc.md"]);
	const headings: NoteHeading[] = [
		{ heading: "Title", level: 1, line: 0 },
		{ heading: "Section", level: 3, line: 4 },
	];
	const ctx = await mountBar({
		vault,
		filePath: "Notes/Doc.md",
		headings,
		settings: { colorfulTocHeadings: false },
	});
	try {
		const tocButton = ctx.containerEl.findAll(
			(el) => el.tag === "button" && el.attrs.get("aria-label") === "Table of contents",
		)[0];
		assert.ok(tocButton);
		tocButton.click();

		const popover = ctx.doc.body.findAll((el) => el.classes.has("navilinks-popover"))[0];
		assert.ok(popover);
		assert.equal(popover.classes.has("navilinks-toc--colorful"), false);

		const items = selectorItems(ctx.doc);
		assert.equal(items.length, 2);
		assert.equal(items[0].classes.has("navilinks-item--h1"), true);
		assert.equal(items[1].classes.has("navilinks-item--h3"), true);
	} finally {
		ctx.cleanup();
	}
});

function createDeferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

function createHeaderTestHarness(opts: {
	vault: FakeVault;
	initialFile: BarFileInfo | null;
	settings?: Partial<NaviLinksSettings>;
	internalLinks?: (path: string) => OutgoingLink[];
	outgoingLinksWithExternal?: (path: string) => Promise<OutgoingLink[] | null>;
}) {
	const doc = new FakeDoc();
	const containerEl = new FakeEl("div", doc);
	const headerEl = containerEl.createDiv({ cls: "view-header" });
	const titleContainerEl = headerEl.createDiv({ cls: "view-header-title-container" });
	let settings: NaviLinksSettings = { ...DEFAULT_SETTINGS, barMode: "replace", ...opts.settings };
	let currentFile: BarFileInfo | null = opts.initialFile;

	const g = globalThis as unknown as { createDiv?: (o?: FakeCreateOpts) => FakeEl };
	const prevCreateDiv = g.createDiv;
	g.createDiv = (o?: FakeCreateOpts) => {
		const el = new FakeEl("div", doc);
		if (o?.cls) {
			for (const cls of Array.isArray(o.cls) ? o.cls : [o.cls]) el.addClass(cls);
		}
		return el;
	};

	const host: BarHost = {
		vault: opts.vault,
		notes: {
			headings: () => [],
			internalOutgoingLinks: (path) => opts.internalLinks?.(path) ?? [],
			outgoingLinksWithExternal: (path) => opts.outgoingLinksWithExternal?.(path) ?? Promise.resolve(null),
		},
		isPhone: false,
		settings: () => settings,
		excluded: () => createExcludeMatcher(settings.excludedPaths),
		strategy: () => releasedStrategy,
	};
	const pane: BarPane = {
		containerEl: containerEl as unknown as HTMLElement,
		file: () => currentFile,
		navigation: {
			activateEntry: async () => {},
			revealFolder: async () => {},
			scrollToHeading: () => {},
			activateLink: async () => {},
		},
	};
	const bar = new NaviBar(host, pane);

	return {
		doc,
		containerEl,
		titleContainerEl,
		bar,
		setFile: (file: BarFileInfo | null) => {
			currentFile = file;
		},
		updateSettings: (patch: Partial<NaviLinksSettings>) => {
			settings = { ...settings, ...patch };
		},
		cleanup: () => {
			bar.destroy();
			g.createDiv = prevCreateDiv;
		},
	};
}

test("NaviBar renders synchronously with internal outgoing link before async external scan resolves", async () => {
	const vault = new FakeVault(["Notes/A.md", "Notes/Target.md"]);
	const internalLink: OutgoingLink = {
		kind: "note",
		label: "Target",
		link: "Target",
		line: 0,
		targetPath: "Notes/Target.md",
	};
	const externalLink: OutgoingLink = {
		kind: "external",
		label: "Example",
		link: "https://example.com",
		line: 1,
	};
	const deferred = createDeferred<OutgoingLink[] | null>();
	const harness = createHeaderTestHarness({
		vault,
		initialFile: { path: "Notes/A.md", extension: "md" },
		internalLinks: () => [internalLink],
		outgoingLinksWithExternal: () => deferred.promise,
	});

	try {
		harness.bar.sync(1, false);

		// Before external scan resolves, bar and outgoing button are already mounted.
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);
		const outgoingButtonsBefore = harness.containerEl.findAll((el) => el.classes.has("navilinks-outgoing"));
		assert.equal(outgoingButtonsBefore.length, 1);

		deferred.resolve([internalLink, externalLink]);
		await flushMicrotasks();

		// Button is not duplicated, and popover reflects merged internal + external links.
		const outgoingButtonsAfter = harness.containerEl.findAll((el) => el.classes.has("navilinks-outgoing"));
		assert.equal(outgoingButtonsAfter.length, 1);
		outgoingButtonsAfter[0].click();
		assert.deepEqual(selectorLabels(harness.doc), ["Target", "Example"]);
	} finally {
		harness.cleanup();
	}
});

test("NaviBar keeps internal outgoing links intact when async external scan returns null", async () => {
	const vault = new FakeVault(["Notes/A.md", "Notes/Target.md"]);
	const internalLink: OutgoingLink = {
		kind: "note",
		label: "Target",
		link: "Target",
		line: 0,
		targetPath: "Notes/Target.md",
	};
	const deferred = createDeferred<OutgoingLink[] | null>();
	const harness = createHeaderTestHarness({
		vault,
		initialFile: { path: "Notes/A.md", extension: "md" },
		internalLinks: () => [internalLink],
		outgoingLinksWithExternal: () => deferred.promise,
	});

	try {
		harness.bar.sync(1, false);
		deferred.resolve(null);
		await flushMicrotasks();

		const outgoingButtons = harness.containerEl.findAll((el) => el.classes.has("navilinks-outgoing"));
		assert.equal(outgoingButtons.length, 1);
		outgoingButtons[0].click();
		assert.deepEqual(selectorLabels(harness.doc), ["Target"]);
	} finally {
		harness.cleanup();
	}
});

test("NaviBar mounts immediately for external-only note and appends outgoing button after async scan", async () => {
	const vault = new FakeVault(["Notes/A.md"]);
	const externalLink: OutgoingLink = {
		kind: "external",
		label: "Example",
		link: "https://example.com",
		line: 0,
	};
	const deferred = createDeferred<OutgoingLink[] | null>();
	const harness = createHeaderTestHarness({
		vault,
		initialFile: { path: "Notes/A.md", extension: "md" },
		internalLinks: () => [],
		outgoingLinksWithExternal: () => deferred.promise,
	});

	try {
		harness.bar.render();

		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);
		assert.equal(harness.containerEl.findAll((el) => el.classes.has("navilinks-outgoing")).length, 0);

		deferred.resolve([externalLink]);
		await flushMicrotasks();

		const outgoingButtons = harness.containerEl.findAll((el) => el.classes.has("navilinks-outgoing"));
		assert.equal(outgoingButtons.length, 1);
		outgoingButtons[0].click();
		assert.deepEqual(selectorLabels(harness.doc), ["Example"]);
	} finally {
		harness.cleanup();
	}
});

test("NaviBar discards stale async external scan after rapid note switch", async () => {
	const vault = new FakeVault(["Notes/A.md", "Notes/B.md"]);
	const externalFromA: OutgoingLink = {
		kind: "external",
		label: "FromA",
		link: "https://a.example.com",
		line: 0,
	};
	const deferredA = createDeferred<OutgoingLink[] | null>();
	const harness = createHeaderTestHarness({
		vault,
		initialFile: { path: "Notes/A.md", extension: "md" },
		internalLinks: () => [],
		outgoingLinksWithExternal: (path) => (path === "Notes/A.md" ? deferredA.promise : Promise.resolve(null)),
	});

	try {
		harness.bar.sync(1, false);
		harness.setFile({ path: "Notes/B.md", extension: "md" });
		harness.bar.sync(1, false);

		deferredA.resolve([externalFromA]);
		await flushMicrotasks();

		assert.equal(harness.containerEl.findAll((el) => el.classes.has("navilinks-outgoing")).length, 0);
	} finally {
		harness.cleanup();
	}
});

test("NaviBar tears down bar and removes .navilinks-replaced for excluded files and on destroy", () => {
	const vault = new FakeVault(["Notes/A.md", "Archive/Secret.md"]);
	const harness = createHeaderTestHarness({
		vault,
		initialFile: { path: "Notes/A.md", extension: "md" },
		settings: { barMode: "replace", excludedPaths: ["Archive/**"] },
	});

	try {
		harness.bar.sync(1, false);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);

		harness.setFile({ path: "Archive/Secret.md", extension: "md" });
		harness.bar.sync(1, false);
		assert.equal(harness.containerEl.findAll((el) => el.classes.has("navilinks-bar")).length, 0);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), false);

		harness.setFile({ path: "Notes/A.md", extension: "md" });
		harness.bar.sync(1, false);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);

		harness.bar.destroy();
		assert.equal(harness.containerEl.findAll((el) => el.classes.has("navilinks-bar")).length, 0);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), false);
	} finally {
		harness.cleanup();
	}
});

test("NaviBar keeps .navilinks-replaced and empty bar during transient empty-file state, discards stale scans, and tears down on mode off", async () => {
	const vault = new FakeVault(["Notes/A.md", "Notes/B.md"]);
	const externalFromA: OutgoingLink = {
		kind: "external",
		label: "FromA",
		link: "https://a.example.com",
		line: 0,
	};
	const deferredA = createDeferred<OutgoingLink[] | null>();
	const harness = createHeaderTestHarness({
		vault,
		initialFile: { path: "Notes/A.md", extension: "md" },
		settings: { barMode: "replace" },
		outgoingLinksWithExternal: (path) => (path === "Notes/A.md" ? deferredA.promise : Promise.resolve(null)),
	});

	try {
		harness.bar.sync(1, false);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);

		// Transient file === null clears bar contents in place without removing .navilinks-replaced.
		harness.setFile(null);
		harness.bar.sync(1, false);
		const barsDuringNull = harness.containerEl.findAll((el) => el.classes.has("navilinks-bar"));
		assert.equal(barsDuringNull.length, 1);
		assert.equal(barsDuringNull[0].isConnected, true);
		assert.equal(barsDuringNull[0].children.length, 0);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);

		// In-flight external scan from before file === null must not append into the cleared bar.
		deferredA.resolve([externalFromA]);
		await flushMicrotasks();
		assert.equal(barsDuringNull[0].children.length, 0);

		// Resolving to the next note repopulates the preserved bar in place.
		harness.setFile({ path: "Notes/B.md", extension: "md" });
		harness.bar.sync(1, false);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);
		assert.equal(harness.containerEl.findAll((el) => el.classes.has("navilinks-bar")).length, 1);
		assert.ok(barsDuringNull[0].children.length > 0);

		// Switching barMode to "off" while file === null tears down the mounted bar and removes .navilinks-replaced.
		harness.setFile(null);
		harness.bar.sync(1, false);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), true);
		harness.updateSettings({ barMode: "off" });
		harness.bar.sync(2, true);
		assert.equal(harness.containerEl.findAll((el) => el.classes.has("navilinks-bar")).length, 0);
		assert.equal(harness.titleContainerEl.classes.has("navilinks-replaced"), false);
	} finally {
		harness.cleanup();
	}
});
