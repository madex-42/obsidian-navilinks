import { Entry } from "../types";
import { renderDivider, renderItem } from "./entryList";
import { applyIcon, iconForEntry } from "./icons";

function applyTreeIndent(row: HTMLElement, depth: number): void {
	if (depth > 0) row.style.setProperty("--navilinks-depth", String(depth));
}

function updateExpander(expander: HTMLElement, isExpanded: boolean): void {
	expander.setAttribute("aria-label", isExpanded ? "Collapse" : "Expand");
	applyIcon(expander, isExpanded ? "chevronDown" : "chevronRight");
}

function renderUpwardButton(parent: HTMLElement, entry: Entry, onActivate: () => void): HTMLElement {
	return renderItem(parent, {
		icon: iconForEntry(entry),
		label: entry.name,
		className: "navilinks-item--upward",
		role: "treeitem",
		trailing: (item) => {
			const indicator = item.createSpan({
				cls: "navilinks-upward-indicator",
				attr: { "aria-hidden": "true" },
			});
			applyIcon(indicator, "triangleUp");
		},
		onActivate,
	});
}

function collectExpandedFolderPaths(container: HTMLElement): string[] {
	const paths: string[] = [];
	for (const branch of Array.from(container.querySelectorAll<HTMLElement>(".navilinks-tree-branch.is-expanded"))) {
		const path = branch.getAttribute("data-folder-path");
		if (path) paths.push(path);
	}
	return paths;
}

/**
 * Single tree row: leading expander button (when folder),
 * icon, and label. Expander toggles child visibility; body activates the entry.
 */
export function renderTreeEntry(
	parent: HTMLElement,
	opts: {
		entry: Entry;
		depth?: number;
		isExpanded?: boolean | (() => boolean);
		isActive?: boolean;
		onToggle?: (entry: Entry) => void;
		onActivate: (entry: Entry, evt: MouseEvent | KeyboardEvent) => void;
	},
): { row: HTMLElement; expander: HTMLElement | null } {
	const isFolder = opts.entry.kind === "folder" || opts.entry.kind === "folderNote";
	const getExpanded = () => (typeof opts.isExpanded === "function" ? opts.isExpanded() : Boolean(opts.isExpanded));
	const row = parent.createDiv({
		cls: "navilinks-tree-row",
		attr: { role: "none" },
	});
	applyTreeIndent(row, opts.depth ?? 0);

	let expander: HTMLElement | null = null;
	if (isFolder && opts.onToggle) {
		expander = row.createSpan({
			cls: "navilinks-item-expander",
			attr: {
				role: "button",
				tabindex: "-1",
			},
		});
		updateExpander(expander, getExpanded());
		expander.addEventListener("click", (evt) => {
			evt.stopPropagation();
			opts.onToggle?.(opts.entry);
		});
	}

	renderItem(row, {
		icon: iconForEntry(opts.entry),
		label: opts.entry.name,
		className: "navilinks-tree-body",
		role: "treeitem",
		attrs: { "data-path": opts.entry.path },
		isActive: opts.isActive,
		onActivate: (evt) => opts.onActivate(opts.entry, evt),
		onKeyDown:
			isFolder && opts.onToggle
				? (evt) => {
						const expanded = getExpanded();
						if (evt.key === "ArrowRight" && !expanded) {
							evt.preventDefault();
							opts.onToggle?.(opts.entry);
						} else if (evt.key === "ArrowLeft" && expanded) {
							evt.preventDefault();
							opts.onToggle?.(opts.entry);
						}
					}
				: undefined,
	});

	return { row, expander };
}

export function renderEmptyTree(parent: HTMLElement, depth = 0): HTMLElement {
	const row = parent.createDiv({
		cls: "navilinks-tree-row",
		attr: { role: "none" },
	});
	applyTreeIndent(row, depth);
	renderItem(row, {
		label: "(empty)",
		className: "navilinks-tree-body navilinks-item--info",
		role: "treeitem",
	});
	return row;
}

export interface TreeRenderContext {
	loadChildren: (folderPath: string) => Entry[];
	initialExpandedPaths?: ReadonlySet<string>;
	activePath?: string | null;
	borderedSubtrees?: boolean;
	onActivate: (entry: Entry, evt: MouseEvent | KeyboardEvent) => void;
	onLayoutChange?: () => void;
}

/** Recursively renders the children of folderPath into parent. */
export function renderFolderChildren(
	parent: HTMLElement,
	folderPath: string,
	depth: number,
	ctx: TreeRenderContext,
): void {
	const entries = ctx.loadChildren(folderPath);
	renderTreeList(parent, entries, ctx, depth);
}

/** Renders a list of entries as incrementally expandable tree rows. */
export function renderTreeList(
	container: HTMLElement,
	entries: Entry[],
	ctx: TreeRenderContext,
	depth = 0,
): void {
	const hasFolders = entries.some((e) => e.kind === "folder" || e.kind === "folderNote");

	if (depth === 0) {
		container.toggleClass("navilinks-has-folders", hasFolders);
	}
	if (entries.length === 0) {
		renderEmptyTree(container, depth);
		return;
	}
	for (const entry of entries) {
		const isFolder = entry.kind === "folder" || entry.kind === "folderNote";
		const isActive = ctx.activePath !== undefined && ctx.activePath === entry.path;

		if (!isFolder) {
			renderTreeEntry(container, {
				entry,
				depth,
				isActive,
				onActivate: ctx.onActivate,
			});
			continue;
		}

		// Each folder owns its own branch wrapper and local expansion state so
		// duplicate folder paths in different branches expand independently and
		// toggling never destroys sibling or focused DOM nodes.
		const branch = container.createDiv({
			cls: "navilinks-tree-branch",
			attr: { "data-folder-path": entry.path },
		});
		const canBorder = depth === 0 && Boolean(ctx.borderedSubtrees) && entries.length > 1;
		let expanded = Boolean(ctx.initialExpandedPaths?.has(entry.path));
		let childrenEl: HTMLElement | null = null;
		let expanderEl: HTMLElement | null = null;

		const syncBranchClasses = () => {
			branch.toggleClass("is-expanded", expanded);
			if (canBorder) branch.toggleClass("navilinks-tree-container", expanded);
		};

		const mountChildren = (childCtx: TreeRenderContext) => {
			childrenEl = branch.createDiv({ cls: "navilinks-tree-children" });
			renderFolderChildren(childrenEl, entry.path, depth + 1, childCtx);
		};

		const toggle = () => {
			expanded = !expanded;
			syncBranchClasses();
			if (expanderEl) updateExpander(expanderEl, expanded);
			if (expanded) {
				// Interactive expansion opens only this folder's direct children.
				mountChildren({ ...ctx, initialExpandedPaths: undefined });
			} else {
				childrenEl?.remove();
				childrenEl = null;
			}
			ctx.onLayoutChange?.();
		};

		const { expander } = renderTreeEntry(branch, {
			entry,
			depth,
			isExpanded: () => expanded,
			isActive,
			onToggle: toggle,
			onActivate: ctx.onActivate,
		});
		expanderEl = expander;

		syncBranchClasses();
		if (expanded) {
			mountChildren(ctx);
		}
	}
}

export interface TreeUpwardAdapter {
	canExpand(folderPath: string): boolean;
	folderEntry(folderPath: string): Entry;
	expand(folderPath: string): { nextRoot: string; autoExpand: string[] };
}

export type TreePopoverSource =
	| { kind: "folder"; folderPath: string; upward?: TreeUpwardAdapter; currentPath?: string }
	| { kind: "entries"; entries: Entry[] };

export interface TreePopoverOptions {
	loadChildren: (folderPath: string) => Entry[];
	source: TreePopoverSource;
	activePath?: string | null;
	borderedSubtrees?: boolean;
	initialExpandedPaths?: Iterable<string>;
	onActivate: (entry: Entry, evt: MouseEvent | KeyboardEvent) => void;
	onLayoutChange?: () => void;
}

/**
 * Mounts an interactive folder/entry tree inside a container with incremental
 * per-branch expand/collapse and optional upward folder expansion.
 */
export function renderTreePopover(container: HTMLElement, opts: TreePopoverOptions): void {
	let viewRootPath = opts.source.kind === "folder" ? opts.source.folderPath : "";

	const render = (expandedPaths?: ReadonlySet<string>) => {
		container.empty();
		const ctx: TreeRenderContext = {
			loadChildren: opts.loadChildren,
			initialExpandedPaths: expandedPaths,
			activePath: opts.activePath,
			borderedSubtrees: opts.borderedSubtrees ?? false,
			onActivate: opts.onActivate,
			onLayoutChange: opts.onLayoutChange,
		};

		if (opts.source.kind === "folder") {
			const { upward } = opts.source;
			if (upward && upward.canExpand(viewRootPath)) {
				renderUpwardButton(container, upward.folderEntry(viewRootPath), () => {
					const preserved = collectExpandedFolderPaths(container);
					const { nextRoot, autoExpand } = upward.expand(viewRootPath);
					viewRootPath = nextRoot;
					render(new Set([...preserved, ...autoExpand]));
					opts.onLayoutChange?.();
					const upwardBtn = container.querySelector<HTMLElement>(".navilinks-item--upward");
					if (upwardBtn) {
						upwardBtn.focus();
					} else {
						container.scrollTop = 0;
						container.querySelector<HTMLElement>(".navilinks-tree-body")?.focus();
					}
				});
				renderDivider(container);
			}
			renderFolderChildren(container, viewRootPath, 0, ctx);
		} else {
			renderTreeList(container, opts.source.entries, ctx);
		}
	};

	const initialExpanded = opts.initialExpandedPaths ? new Set(opts.initialExpandedPaths) : undefined;
	render(initialExpanded);
}
