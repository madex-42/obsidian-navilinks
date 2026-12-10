# Changelog

All notable user-facing changes to **Navi Links** are documented in this file.

## 1.1.0

### Breaking Changes
- **Minimum Obsidian version raised to `1.13.0`** (up from `1.7.2`) as plugin settings now use Obsidian's native settings definition API.
- **Removed the Priority notes setting** and priority-based pinning in sibling and folder lists. Sibling and folder lists now sort strictly by tier (Folder Notes → Folders → Notes → Files) and then naturally by name. Any previously saved **Priority notes** entries are automatically migrated into **Hub notes** on load.

### Added
- **Direct parent properties** (**Settings → Navigation**, default: `parent`, `parents`, `up`): Declare explicit direct parent links in note frontmatter so they rank as top parents even when the parent note does not link back.
- **Topic properties** (**Settings → Navigation**, e.g., `topics`, `categories`): Configure frontmatter link properties for topic and category hubs so notes connect to their topic hubs without manual backlinks, while still letting closer downward-linking intermediate notes appear in between and preventing child notes from hijacking a topic hub's own parent chain.
- **Hub notes** (**Settings → Navigation**, default: `#moc`): Mark notes, canvases, or `#tags` as structural parent hubs.
- **Open backlink selector on click (double click opens a note)** (**Settings → Appearance**, off by default): Makes each backlink breadcrumb a single unified button that opens its selector on the first click, allowing a second click on the first item to open it.
- **Colorful headings in outline/ToC** (**Settings → Appearance**, on by default): Colors table-of-contents heading labels using the active theme's native heading color variables (`--h1-color`–`--h6-color`).
- **Expand to vault root** button in the current-note siblings selector header: Expands the folder tree all the way to the vault root in a single click while preserving already-expanded folders.
- **Open in Files indicator**: Plain folder rows inside dropdowns and selectors now display a trailing right-arrow icon and an updated hover tooltip to clarify that clicking reveals the folder in Obsidian's Files pane.

### Changed
- **Smarter backlink parent-chain ranking**: Replaced the original additive backlink scoring model with a hierarchy-aware strategy that better distinguishes true parent hubs and MOCs from sibling cross-links, heavily referenced concept/glossary notes, and distant upper folders across flat, folder-based, Folder Note, and hybrid vaults.
- **Instant, flash-free navigation bar loading**: Switching notes now mounts the navigation bar synchronously without waiting for a 50ms debounce or asynchronous file reads, eliminating the brief flash of Obsidian's native path bar and loading external outgoing links asynchronously in the background.
- **Popover and dropdown visual polish**: Floating panels now use Obsidian's native menu styling (`--menu-*` variables) with subtle translucency and backdrop blur. Active table-of-contents and outgoing-links buttons highlight in the theme's accent color with a small indicator dot between the button and the open popover.
- **Longer breadcrumb labels**: Increased the maximum displayed note name width in the navigation bar (from `16ch` to `26ch`) so longer note titles truncate less aggressively.
- **Consistent siblings list alignment**: Preserved the leading indentation gutter in the current-note siblings selector even when a folder contains no subfolders.
- **Reorganized settings**: Grouped plugin settings into clearer **Appearance** and **Navigation** sections.

### Fixed
- Hid the horizontal scrollbar on the navigation bar using standard `scrollbar-width: none` with a WebKit fallback.
- Removed an extra divider line at the top of plugin settings caused by hidden platform-specific Navigation bar controls.
