import assert from "node:assert/strict";
import test from "node:test";
import { Entry } from "../types";
import { renderTreePopover, TreeUpwardAdapter } from "./folderTree";

interface CreateElOpts {
	cls?: string | string[];
	text?: string;
	attr?: Record<string, string>;
}

type Listener = (evt: unknown) => void;

class FakeElement {
	readonly tagName: string;
	readonly classes = new Set<string>();
	readonly attrs = new Map<string, string>();
	readonly children: FakeElement[] = [];
	readonly listeners = new Map<string, Listener[]>();
	readonly style = {
		props: new Map<string, string>(),
		setProperty: (name: string, value: string) => {
			this.style.props.set(name, value);
		},
	};
	parentElement: FakeElement | null = null;
	textContent = "";
	scrollTop = 0;
	private readonly onFocus: (el: FakeElement) => void;

	constructor(tagName: string, onFocus: (el: FakeElement) => void) {
		this.tagName = tagName;
		this.onFocus = onFocus;
	}

	get firstElementChild(): FakeElement | null {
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

	createDiv(opts?: CreateElOpts): FakeElement {
		return this.createChild("div", opts);
	}

	createSpan(opts?: CreateElOpts): FakeElement {
		return this.createChild("span", opts);
	}

	createSvg(tag: string, opts?: CreateElOpts): FakeElement {
		return this.createChild(tag, opts);
	}

	private createChild(tag: string, opts?: CreateElOpts): FakeElement {
		const child = new FakeElement(tag, this.onFocus);
		if (opts?.cls) {
			const classes = Array.isArray(opts.cls) ? opts.cls : opts.cls.split(" ");
			for (const cls of classes) {
				if (cls) child.classes.add(cls);
			}
		}
		if (opts?.text) child.textContent = opts.text;
		if (opts?.attr) {
			for (const [key, value] of Object.entries(opts.attr)) {
				child.attrs.set(key, value);
			}
		}
		this.appendChild(child);
		return child;
	}

	appendChild(child: FakeElement): FakeElement {
		child.parentElement = this;
		this.children.push(child);
		return child;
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
		this.classes.add(cls);
	}

	toggleClass(cls: string, force: boolean): void {
		if (force) this.classes.add(cls);
		else this.classes.delete(cls);
	}

	setAttribute(name: string, value: string): void {
		this.attrs.set(name, value);
	}

	getAttribute(name: string): string | null {
		return this.attrs.get(name) ?? null;
	}

	addEventListener(type: string, listener: Listener): void {
		const list = this.listeners.get(type) ?? [];
		list.push(listener);
		this.listeners.set(type, list);
	}

	dispatch(type: string, evt: Record<string, unknown> = {}): void {
		const fullEvt = {
			stopPropagation: () => {},
			preventDefault: () => {},
			...evt,
		};
		for (const listener of this.listeners.get(type) ?? []) {
			listener(fullEvt);
		}
	}

	focus(): void {
		this.onFocus(this);
	}

	matches(selector: string): boolean {
		const parts = selector.match(/(\.[^.[\s]+|\[[^\]=]+="[^"]*"\])/g) ?? [];
		if (parts.length === 0) return false;
		return parts.every((part) => {
			if (part.startsWith(".")) return this.classes.has(part.slice(1));
			const match = /^\[([^\]=]+)="([^"]*)"\]$/.exec(part);
			return match ? this.attrs.get(match[1]) === match[2] : false;
		});
	}

	querySelectorAll(selector: string): FakeElement[] {
		const results: FakeElement[] = [];
		const visit = (node: FakeElement) => {
			for (const child of node.children) {
				if (child.matches(selector)) results.push(child);
				visit(child);
			}
		};
		visit(this);
		return results;
	}

	querySelector(selector: string): FakeElement | null {
		return this.querySelectorAll(selector)[0] ?? null;
	}
}

function createTestHost() {
	let focused: FakeElement | null = null;
	const onFocus = (el: FakeElement) => {
		focused = el;
	};
	const container = new FakeElement("div", onFocus);
	const prevDocument = (globalThis as { document?: unknown }).document;
	(globalThis as { document?: unknown }).document = {
		createElementNS: (_ns: string, tag: string) => new FakeElement(tag, onFocus),
	};
	return {
		container,
		el: container as unknown as HTMLElement,
		getFocused: () => focused,
		cleanup: () => {
			if (prevDocument === undefined) delete (globalThis as { document?: unknown }).document;
			else (globalThis as { document?: unknown }).document = prevDocument;
		},
	};
}

const FOLDER_APOLLO: Entry = { kind: "folder", path: "Missions/Apollo", name: "Apollo" };
const FOLDER_MISSIONS: Entry = { kind: "folderNote", path: "Missions", name: "Missions" };
const NOTE_APOLLO_11: Entry = { kind: "note", path: "Missions/Apollo/Apollo 11.md", name: "Apollo 11" };
const NOTE_SPACE_RACE: Entry = { kind: "note", path: "SpaceRace.md", name: "SpaceRace" };
const FOLDER_ARTEMIS: Entry = { kind: "folder", path: "Missions/Artemis", name: "Artemis" };

function childrenMap(map: Record<string, Entry[]>) {
	const calls: string[] = [];
	const loadChildren = (folderPath: string): Entry[] => {
		calls.push(folderPath);
		return map[folderPath] ?? [];
	};
	return { loadChildren, calls };
}

test("expanding nested duplicate folder does not expand or frame top-level duplicate", () => {
	const host = createTestHost();
	try {
		const { loadChildren, calls } = childrenMap({
			Missions: [FOLDER_APOLLO, FOLDER_ARTEMIS],
			"Missions/Apollo": [NOTE_APOLLO_11],
		});
		let layoutChanges = 0;

		renderTreePopover(host.el, {
			loadChildren,
			source: { kind: "entries", entries: [FOLDER_APOLLO, FOLDER_MISSIONS, NOTE_SPACE_RACE] },
			activePath: NOTE_APOLLO_11.path,
			borderedSubtrees: true,
			onActivate: () => {},
			onLayoutChange: () => {
				layoutChanges++;
			},
		});

		const topBranches = host.container.children.filter((c) => c.classes.has("navilinks-tree-branch"));
		assert.equal(topBranches.length, 2);
		const [topApolloBranch, missionsBranch] = topBranches;
		const spaceRaceRow = host.container.children[2];

		// Expand Missions at top level.
		const missionsExpander = missionsBranch.querySelector(".navilinks-item-expander");
		assert.ok(missionsExpander);
		missionsExpander.dispatch("click");

		assert.equal(missionsBranch.classes.has("is-expanded"), true);
		assert.equal(missionsBranch.classes.has("navilinks-tree-container"), true);
		assert.equal(topApolloBranch.classes.has("is-expanded"), false);
		assert.equal(topApolloBranch.classes.has("navilinks-tree-container"), false);

		// Find nested Apollo inside Missions and expand it.
		const nestedApolloBranch = missionsBranch.querySelector('.navilinks-tree-branch[data-folder-path="Missions/Apollo"]');
		assert.ok(nestedApolloBranch);
		const nestedApolloBody = nestedApolloBranch.querySelector(".navilinks-tree-body");
		const nestedApolloExpander = nestedApolloBranch.querySelector(".navilinks-item-expander");
		assert.ok(nestedApolloBody && nestedApolloExpander);

		nestedApolloBody.focus();
		calls.length = 0;
		nestedApolloExpander.dispatch("click");

		// Only nested Apollo expands; top-level Apollo stays collapsed and unframed.
		assert.equal(nestedApolloBranch.classes.has("is-expanded"), true);
		assert.equal(nestedApolloBranch.classes.has("navilinks-tree-container"), false);
		assert.ok(nestedApolloBranch.querySelector('.navilinks-tree-body[data-path="Missions/Apollo/Apollo 11.md"]'));
		assert.equal(topApolloBranch.classes.has("is-expanded"), false);
		assert.equal(topApolloBranch.classes.has("navilinks-tree-container"), false);
		assert.equal(topApolloBranch.querySelector(".navilinks-tree-children"), null);

		// Incremental: only Missions/Apollo was loaded, existing DOM nodes stayed mounted, focus stayed on nested Apollo.
		assert.deepEqual(calls, ["Missions/Apollo"]);
		assert.equal(host.container.children[0], topApolloBranch);
		assert.equal(host.container.children[2], spaceRaceRow);
		assert.equal(host.getFocused(), nestedApolloBody);
		assert.equal(layoutChanges, 2);
	} finally {
		host.cleanup();
	}
});

test("collapsing one duplicate branch leaves the other branch expanded and keyboard ArrowRight/ArrowLeft work incrementally", () => {
	const host = createTestHost();
	try {
		const { loadChildren } = childrenMap({
			Missions: [FOLDER_APOLLO],
			"Missions/Apollo": [NOTE_APOLLO_11],
		});

		renderTreePopover(host.el, {
			loadChildren,
			source: { kind: "entries", entries: [FOLDER_APOLLO, FOLDER_MISSIONS] },
			borderedSubtrees: true,
			onActivate: () => {},
		});

		const [topApolloBranch, missionsBranch] = host.container.children;

		// Expand top-level Apollo and Missions, then expand nested Apollo via ArrowRight.
		topApolloBranch.querySelector(".navilinks-item-expander")?.dispatch("click");
		missionsBranch.querySelector(".navilinks-item-expander")?.dispatch("click");

		const nestedApolloBranch = missionsBranch.querySelector('.navilinks-tree-branch[data-folder-path="Missions/Apollo"]');
		const nestedApolloBody = nestedApolloBranch?.querySelector(".navilinks-tree-body");
		assert.ok(nestedApolloBranch && nestedApolloBody);

		nestedApolloBody.focus();
		nestedApolloBody.dispatch("keydown", { key: "ArrowRight" });
		assert.equal(nestedApolloBranch.classes.has("is-expanded"), true);
		assert.equal(topApolloBranch.classes.has("is-expanded"), true);
		assert.equal(host.getFocused(), nestedApolloBody);

		// Collapse nested Apollo via ArrowLeft: top-level Apollo remains expanded.
		nestedApolloBody.dispatch("keydown", { key: "ArrowLeft" });
		assert.equal(nestedApolloBranch.classes.has("is-expanded"), false);
		assert.equal(nestedApolloBranch.querySelector(".navilinks-tree-children"), null);
		assert.equal(topApolloBranch.classes.has("is-expanded"), true);
		assert.equal(topApolloBranch.classes.has("navilinks-tree-container"), true);
		assert.equal(host.getFocused(), nestedApolloBody);
	} finally {
		host.cleanup();
	}
});

test("upward expansion preserves expanded folders and focuses first entry at vault root instead of currentPath", () => {
	const host = createTestHost();
	try {
		const folderAlpha: Entry = { kind: "folder", path: "Alpha", name: "Alpha" };
		const folderSub: Entry = { kind: "folder", path: "Missions/Apollo/Sub", name: "Sub" };
		const noteSub: Entry = { kind: "note", path: "Missions/Apollo/Sub/Deep.md", name: "Deep" };

		const { loadChildren } = childrenMap({
			"": [folderAlpha, FOLDER_MISSIONS, NOTE_SPACE_RACE],
			Missions: [FOLDER_APOLLO, FOLDER_ARTEMIS],
			"Missions/Apollo": [folderSub, NOTE_APOLLO_11],
			"Missions/Apollo/Sub": [noteSub],
		});

		const upward: TreeUpwardAdapter = {
			canExpand: (folderPath) => folderPath.length > 0,
			folderEntry: (folderPath) =>
				folderPath === "Missions/Apollo" ? FOLDER_APOLLO : FOLDER_MISSIONS,
			expand: (folderPath) => {
				if (folderPath === "Missions/Apollo") {
					return { nextRoot: "Missions", autoExpand: ["Missions/Apollo"] };
				}
				return { nextRoot: "", autoExpand: ["Missions", "Missions/Apollo"] };
			},
			expandAll: () => ({ nextRoot: "", autoExpand: ["Missions", "Missions/Apollo"] }),
		};

		renderTreePopover(host.el, {
			loadChildren,
			source: {
				kind: "folder",
				folderPath: "Missions/Apollo",
				upward,
			},
			activePath: NOTE_APOLLO_11.path,
			onActivate: () => {},
		});

		// Manually expand Sub before climbing upward.
		const subBranch = host.container.querySelector('.navilinks-tree-branch[data-folder-path="Missions/Apollo/Sub"]');
		assert.ok(subBranch);
		subBranch.querySelector(".navilinks-item-expander")?.dispatch("click");
		assert.equal(subBranch.classes.has("is-expanded"), true);

		// First upward click: Missions/Apollo -> Missions (still below vault root).
		const firstUpwardBtn = host.container.querySelector(".navilinks-item--upward");
		assert.ok(firstUpwardBtn);
		firstUpwardBtn.dispatch("click");

		const secondUpwardBtn = host.container.querySelector(".navilinks-item--upward");
		assert.ok(secondUpwardBtn);
		assert.equal(host.getFocused(), secondUpwardBtn);
		// Preserved manual expansion of Sub AND auto-expanded Apollo.
		assert.ok(host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo/Sub/Deep.md"]'));

		// Simulate user having scrolled down before clicking upward to vault root.
		host.container.scrollTop = 120;
		secondUpwardBtn.dispatch("click");

		// At vault root: upward button gone, scroll reset to 0, focus on first item (Alpha), NOT Apollo 11.
		assert.equal(host.container.querySelector(".navilinks-item--upward"), null);
		assert.equal(host.container.scrollTop, 0);
		const alphaBody = host.container.querySelector('.navilinks-tree-body[data-path="Alpha"]');
		const apollo11Body = host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo/Apollo 11.md"]');
		assert.ok(alphaBody && apollo11Body);
		assert.equal(host.getFocused(), alphaBody);
		assert.notEqual(host.getFocused(), apollo11Body);
		// Deeply nested expanded folder still preserved.
		assert.ok(host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo/Sub/Deep.md"]'));
	} finally {
		host.cleanup();
	}
});

test("expand-all-upward jumps straight to vault root from multi-level and 1-level depth", () => {
	const host = createTestHost();
	try {
		const folderAlpha: Entry = { kind: "folder", path: "Alpha", name: "Alpha" };
		const folderSub: Entry = { kind: "folder", path: "Missions/Apollo/Sub", name: "Sub" };
		const noteSub: Entry = { kind: "note", path: "Missions/Apollo/Sub/Deep.md", name: "Deep" };

		const { loadChildren } = childrenMap({
			"": [folderAlpha, FOLDER_MISSIONS, NOTE_SPACE_RACE],
			Missions: [FOLDER_APOLLO, FOLDER_ARTEMIS],
			"Missions/Apollo": [folderSub, NOTE_APOLLO_11],
			"Missions/Apollo/Sub": [noteSub],
		});

		const upward: TreeUpwardAdapter = {
			canExpand: (folderPath) => folderPath.length > 0,
			folderEntry: (folderPath) =>
				folderPath === "Missions/Apollo" ? FOLDER_APOLLO : FOLDER_MISSIONS,
			expand: (folderPath) => {
				if (folderPath === "Missions/Apollo") {
					return { nextRoot: "Missions", autoExpand: ["Missions/Apollo"] };
				}
				return { nextRoot: "", autoExpand: ["Missions", "Missions/Apollo"] };
			},
			expandAll: () => ({ nextRoot: "", autoExpand: ["Missions", "Missions/Apollo"] }),
		};

		// Multi-level depth: Missions/Apollo -> vault root in one click.
		renderTreePopover(host.el, {
			loadChildren,
			source: { kind: "folder", folderPath: "Missions/Apollo", upward },
			activePath: NOTE_APOLLO_11.path,
			onActivate: () => {},
		});

		const subBranch = host.container.querySelector('.navilinks-tree-branch[data-folder-path="Missions/Apollo/Sub"]');
		assert.ok(subBranch);
		subBranch.querySelector(".navilinks-item-expander")?.dispatch("click");

		const expandAllBtn = host.container.querySelector(".navilinks-upward-expand-all");
		assert.ok(expandAllBtn);
		host.container.scrollTop = 90;
		expandAllBtn.dispatch("click");

		assert.equal(host.container.querySelector(".navilinks-upward-header"), null);
		assert.equal(host.container.querySelector(".navilinks-divider"), null);
		assert.equal(host.container.scrollTop, 0);
		const alphaBody = host.container.querySelector('.navilinks-tree-body[data-path="Alpha"]');
		assert.ok(alphaBody);
		assert.equal(host.getFocused(), alphaBody);
		assert.ok(host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo/Sub/Deep.md"]'));

		// 1-level below root: both buttons are shown and Enter activates expand-all-upward.
		const singleUpward: TreeUpwardAdapter = {
			canExpand: (folderPath) => folderPath.length > 0,
			folderEntry: () => FOLDER_MISSIONS,
			expand: () => ({ nextRoot: "", autoExpand: ["Missions"] }),
			expandAll: () => ({ nextRoot: "", autoExpand: ["Missions"] }),
		};
		renderTreePopover(host.el, {
			loadChildren,
			source: { kind: "folder", folderPath: "Missions", upward: singleUpward },
			activePath: FOLDER_APOLLO.path,
			onActivate: () => {},
		});

		assert.ok(host.container.querySelector(".navilinks-item--upward"));
		const singleExpandAll = host.container.querySelector(".navilinks-upward-expand-all");
		assert.ok(singleExpandAll);
		let prevented = false;
		singleExpandAll.dispatch("keydown", {
			key: "Enter",
			preventDefault: () => {
				prevented = true;
			},
		});
		assert.equal(prevented, true);
		assert.equal(host.container.querySelector(".navilinks-upward-header"), null);
		assert.ok(host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo"]'));
	} finally {
		host.cleanup();
	}
});

test("note-only siblings folder tree preserves leading gutter while entries list omits it", () => {
	const host = createTestHost();
	try {
		const noteA: Entry = { kind: "note", path: "Notes/A.md", name: "A" };
		const noteB: Entry = { kind: "note", path: "Notes/B.md", name: "B" };
		const { loadChildren } = childrenMap({
			Notes: [noteA, noteB],
		});

		renderTreePopover(host.el, {
			loadChildren,
			source: { kind: "folder", folderPath: "Notes" },
			activePath: noteA.path,
			onActivate: () => {},
		});
		assert.equal(host.container.classes.has("navilinks-has-folders"), true);

		renderTreePopover(host.el, {
			loadChildren,
			source: { kind: "entries", entries: [noteA, noteB] },
			activePath: noteA.path,
			onActivate: () => {},
		});
		assert.equal(host.container.classes.has("navilinks-has-folders"), false);
	} finally {
		host.cleanup();
	}
});

test("plain folders show trailing right-arrow remark and Open in Files tooltip while folder notes and upward header omit them", () => {
	const host = createTestHost();
	try {
		const nestedFolder: Entry = { kind: "folder", path: "Missions/Apollo/Sub", name: "Sub" };
		const { loadChildren } = childrenMap({
			"Missions/Apollo": [nestedFolder, NOTE_APOLLO_11],
			"Missions/Apollo/Sub": [],
		});

		const upward: TreeUpwardAdapter = {
			canExpand: (folderPath) => folderPath.length > 0,
			folderEntry: () => FOLDER_APOLLO,
			expand: () => ({ nextRoot: "Missions", autoExpand: ["Missions/Apollo"] }),
			expandAll: () => ({ nextRoot: "", autoExpand: ["Missions", "Missions/Apollo"] }),
		};

		// Siblings view with plain Folder upward header and nested plain Folder child.
		renderTreePopover(host.el, {
			loadChildren,
			source: { kind: "folder", folderPath: "Missions/Apollo", upward },
			activePath: NOTE_APOLLO_11.path,
			onActivate: () => {},
		});

		const upwardBtn = host.container.querySelector(".navilinks-item--upward");
		assert.ok(upwardBtn);
		assert.equal(upwardBtn.querySelector(".navilinks-item-remark"), null);
		assert.equal(upwardBtn.getAttribute("title"), null);
		assert.equal(upwardBtn.querySelector(".navilinks-item-label")?.getAttribute("title"), FOLDER_APOLLO.name);

		const subBody = host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo/Sub"]');
		assert.ok(subBody);
		const subLabel = subBody.querySelector(".navilinks-item-label");
		const subRemark = subBody.querySelector(".navilinks-item-remark");
		assert.ok(subLabel && subRemark);
		assert.equal(subBody.getAttribute("title"), "Sub\nOpen in Files");
		assert.equal(subLabel.getAttribute("title"), "Sub\nOpen in Files");
		assert.equal(subRemark.getAttribute("aria-hidden"), "true");
		assert.equal(subRemark.getAttribute("data-icon"), "arrow-right");
		assert.equal(subBody.children.indexOf(subRemark), subBody.children.indexOf(subLabel) + 1);

		const noteBody = host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo/Apollo 11.md"]');
		assert.ok(noteBody);
		assert.equal(noteBody.querySelector(".navilinks-item-remark"), null);
		assert.equal(noteBody.getAttribute("title"), null);

		// Entries list with top-level plain Folder, Folder Note, and nested plain Folder.
		renderTreePopover(host.el, {
			loadChildren: (path) => (path === "Missions" ? [FOLDER_APOLLO] : []),
			source: { kind: "entries", entries: [FOLDER_APOLLO, FOLDER_MISSIONS, NOTE_SPACE_RACE] },
			onActivate: () => {},
		});

		const topApolloBody = host.container.querySelector('.navilinks-tree-body[data-path="Missions/Apollo"]');
		assert.ok(topApolloBody);
		const topApolloRemark = topApolloBody.querySelector(".navilinks-item-remark");
		assert.ok(topApolloRemark);
		assert.equal(topApolloRemark.getAttribute("data-icon"), "arrow-right");
		assert.equal(topApolloBody.getAttribute("title"), "Apollo\nOpen in Files");

		const missionsBranch = host.container.querySelector('.navilinks-tree-branch[data-folder-path="Missions"]');
		assert.ok(missionsBranch);
		const missionsBody = missionsBranch.querySelector(".navilinks-tree-body");
		assert.ok(missionsBody);
		assert.equal(missionsBody.querySelector(".navilinks-item-remark"), null);
		assert.equal(missionsBody.getAttribute("title"), null);
		assert.equal(missionsBody.querySelector(".navilinks-item-label")?.getAttribute("title"), "Missions");

		// Expanding Folder Note reveals nested plain Folder with its own arrow-right remark.
		missionsBranch.querySelector(".navilinks-item-expander")?.dispatch("click");
		const nestedApolloBody = missionsBranch.querySelector('.navilinks-tree-body[data-path="Missions/Apollo"]');
		assert.ok(nestedApolloBody);
		assert.equal(nestedApolloBody.querySelector(".navilinks-item-remark")?.getAttribute("data-icon"), "arrow-right");
		assert.equal(nestedApolloBody.getAttribute("title"), "Apollo\nOpen in Files");
	} finally {
		host.cleanup();
	}
});
