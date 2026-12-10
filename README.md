# Navi Links

In-note navigation bar for Obsidian — jump through backlinks, folders, headings, and outgoing links without leaving your note.

![Navi Links navigation bar](assets/readme/navi-links-bar.png)

- **Stay in your note** — browse backlinks, headings, the local file tree, and outgoing links right from the navigation bar, with no side panels needed.
- **Links and folders, unified** — move across backlink chains, nested folders, and folder notes in one path-style bar.

## Anatomy of the Navi Links Bar

![Anatomy of the Navi Links bar](assets/readme/overall-detailed.png)

### A Closer Look

![Navi Links selectors and dropdowns](assets/readme/deep-details.png)

## Key Features

- **Smart ordering** — hierarchy-aware backlink parent-chain ranking selects the most relevant chain for quick navigation in the path bar.
- **Nested folder browsing** — expanding any folder or folder note reveals its contents inline as a collapsible tree. Clicking a folder reveals it in the Files pane.
- **Folder Notes support** — a folder directly containing a note with the same name (or a configured name) acts as one entity that is both a folder and a note.
- **In-bar outline / Table of Contents** — open a fully expanded, indented outline of the current note's headings with `H1`–`H6` markers to jump straight to any section.
- **Outgoing external links** — see external web links alongside all links in a note.
- **Native look and feel** — matches any theme, with **Colorful headings in outline** using the theme's native heading colors.

## Adapt Navi Links to Your Note-taking Style

Navi Links works out of the box with no configuration and adapts to different note-taking styles under the hood — and you can further **tailor it to your needs** by adjusting options in *Settings → Navigation* to **fit your preferred Personal Knowledge Management (PKM) system**, or mix multiple styles in one vault.

- **Bullet-list nesting** — under the hood, Navi Links reads indented Markdown bullet lists in notes and MOCs and uses them as guidance to infer parent–child note structure.
- **Direct parent properties** — declare explicit direct parents in note frontmatter to fit strict hierarchies (declared parents rank at the top even when the parent note does not link back).
- **Topic properties** — connect notes to broader topic, subject, or knowledge hubs via frontmatter for Zettelkasten, Evergreen, or property-driven vaults without manual backlinks, while still letting closer intermediate notes appear in between.
- **Hub notes** — mark key notes, canvases, or tags as structural parent hubs for Maps of Content (LYT), PARA, or index-based vaults so main entry points naturally anchor the backlink path.

## UI Adjustments

- **Open backlink selector on click (double click opens a note)** *(under **Settings → Appearance**)* — each backlink breadcrumb combines easy browsing with quick opening. A single click naturally reveals all backlinks (and expandable folders) right over the breadcrumb, while clicking the first item again (effectively a double click) opens the selected note immediately.

## Settings

Key settings:

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Backlink selectors** | `2` | Maximum number of backlink selectors shown left of the current note (`1`–`5`). |
| **Excluded paths** | *(none)* | Glob patterns, one per line (e.g. `Archive/**`, `**/*.excalidraw.md`). Matching notes and folders are hidden from all dropdowns and selectors, and matching notes show no bar. |
| **Folder note names** | `index` | Note names, one per line (case-insensitive), that make their parent folder a Folder Note when placed directly inside it. A note named like its folder always counts. |

### Appearance

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Open backlink selector on click (double click opens a note)** | `Off` | Clicking a selected backlink opens its selector instead of opening the note directly. Click the first item again to open it. |
| **Colorful headings in outline/ToC** | `On` | Use the active theme's heading colors for heading labels in the table of contents (outline). |

### Navigation

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Direct parent properties** | `parent`, `parents`, `up` | Frontmatter property names, one per line (case-insensitive), whose linked notes are treated as explicit direct parents. |
| **Topic properties** | *(none)* | Frontmatter property names, one per line (case-insensitive), whose linked notes are treated as topics, subjects, or knowledge hubs (e.g. `topics`, `categories`). |
| **Hub notes** | `#moc` | Notes and canvases treated as marked parent hubs. One rule per line: a `#tag` or note/canvas name (case-insensitive). |

## Changes

See [CHANGELOG.md](CHANGELOG.md) for release history.

## Installation

### Community Plugins (Recommended)

1. Open **Settings → Community plugins** in Obsidian and disable Restricted mode if needed.
2. Select **Browse** and search for **Navi Links**.
3. Select **Install**, then **Enable**.

### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release.
2. Create a folder at `<vault>/.obsidian/plugins/navilinks/` and copy the three files into it.
3. Reload Obsidian and enable **Navi Links** under **Settings → Community plugins**.
