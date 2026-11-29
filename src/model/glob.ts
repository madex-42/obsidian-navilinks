/**
 * Minimal glob support for excluded paths: `*` (within a segment), `**`
 * (across segments) and `?` (one character within a segment). Patterns are
 * matched against vault-relative paths, case-sensitively. A pattern that
 * matches a folder also excludes everything inside it.
 */
export function compileGlob(pattern: string): RegExp | null {
	let p = pattern.trim();
	if (p.length === 0) return null;
	p = p.replace(/^\/+/, "").replace(/\/+$/, "");
	if (p.length === 0) return null;

	let source = "";
	for (let i = 0; i < p.length; i++) {
		const ch = p[i];
		if (ch === "*") {
			if (p[i + 1] === "*") {
				i++;
				if (p[i + 1] === "/") {
					i++;
					source += "(?:.*/)?";
				} else {
					source += ".*";
				}
			} else {
				source += "[^/]*";
			}
		} else if (ch === "?") {
			source += "[^/]";
		} else {
			source += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
		}
	}
	return new RegExp(`^${source}$`);
}

export type ExcludeMatcher = (path: string) => boolean;

export function createExcludeMatcher(patterns: string[]): ExcludeMatcher {
	const regexes = patterns
		.map((pattern) => compileGlob(pattern))
		.filter((re): re is RegExp => re !== null);
	if (regexes.length === 0) return () => false;

	return (path: string): boolean => {
		const clean = path.replace(/^\/+/, "");
		if (clean.length === 0) return false;
		const segments = clean.split("/");
		for (let end = 1; end <= segments.length; end++) {
			const candidate = segments.slice(0, end).join("/");
			if (regexes.some((re) => re.test(candidate))) return true;
		}
		return false;
	};
}
