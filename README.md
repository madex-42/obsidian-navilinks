# Navi Links

In-note navigation bar for Obsidian — jump through backlinks, folders, headings, and outgoing links without leaving your note.

![Navi Links navigation bar](assets/readme/navi-links-bar.png)

- **Stay in your note** — browse backlinks, headings, the local file tree, and outgoing links right from the navigation bar, with no side panels needed.
- **Links and folders, unified** — move across backlink chains, nested folders, and folder notes in one path-style bar.
- **Desktop and mobile** — works across both desktop and mobile views.

## Anatomy of the Navi Links Bar

A visual overview is worth a thousand words.

![Anatomy of the Navi Links bar](assets/readme/overall-detailed.png)

### Deeper Details

![Navi Links selectors and dropdowns](assets/readme/deep-details.png)

## Key Features

- **Smart ordering & priority notes** — selects the most relevant note for quick navigation in the path bar. Important notes, canvases, and notes with certain `#tags` rank higher.
- **Folder Notes support** — a folder directly containing a note with the same name (or a configured name) acts as one entity that is both a folder and a note.
- **Nested folder browsing** — expanding any folder or folder note reveals its contents inline as a collapsible tree. Clicking a folder reveals it in the Files pane.
- **Native look and feel** — replaces or sits below Obsidian's path bar, styled solely with Obsidian's CSS variables to match any theme.

## Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Navigation bar** *(desktop / tablet)* | `Replace the path bar` | Choose **Replace the path bar**, **Add below the path bar**, or **Off**. *(In replace mode, rename notes via the file menu or Files pane.)* |
| **Navigation bar** *(phone)* | `On` | Show or hide the navigation bar in the view header on phones. |
| **Backlink selectors** | `2` | Maximum number of backlink selectors related to the current note (`1`–`5`). |
| **Excluded paths** | *(none)* | Glob patterns, one per line (e.g. `Archive/**`, `**/*.excalidraw.md`). Matching notes and folders are hidden from all dropdowns and selectors, and matching notes show no bar. |
| **Folder note names** | `index` | Note names, one per line (case-insensitive), that make their parent folder a Folder Note. A note named like its folder always counts. |
| **External links** | `On` | List web links written as `[text](https://...)` or `<https://...>` in outgoing links. Bare URLs are not listed. |
| **Media and document files in backlinks** | `Off` | Include media and PDF files in backlink selectors and folders expanded inside them. |
| **Priority notes** | *(none)* | Notes, canvases, or `#tags` listed above all others in every selector, one per line (e.g. `home`, `#pinned`). Case-insensitive; earlier lines rank higher. |

## Installation

### Community Plugins (Recommended)

1. Open **Settings → Community plugins** in Obsidian and disable Restricted mode if needed.
2. Select **Browse** and search for **Navi Links**.
3. Select **Install**, then **Enable**.

### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release.
2. Create a folder at `<vault>/.obsidian/plugins/navilinks/` and copy the three files into it.
3. Reload Obsidian and enable **Navi Links** under **Settings → Community plugins**.
