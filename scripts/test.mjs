import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const outdir = ".test-build";

function findTests(dir) {
	if (!existsSync(dir)) return [];
	const found = [];
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) found.push(...findTests(full));
		else if (name.endsWith(".test.ts")) found.push(full);
	}
	return found;
}

const entryPoints = [...findTests("src"), ...findTests("strategies-evals/engine")];
if (entryPoints.length === 0) {
	console.error("No *.test.ts files found under src/ or strategies-evals/engine/");
	process.exit(1);
}

const obsidianStubPlugin = {
	name: "obsidian-stub",
	setup(pluginBuild) {
		pluginBuild.onResolve({ filter: /^obsidian$/ }, () => ({
			path: "obsidian",
			namespace: "obsidian-stub",
		}));
		pluginBuild.onLoad({ filter: /.*/, namespace: "obsidian-stub" }, () => ({
			contents: `
				export const Platform = { isPhone: false };
				export class PluginSettingTab {}
				export function getIconIds() { return []; }
				export function setIcon(el, iconId) {
					if (el && typeof el.setAttribute === "function") {
						el.setAttribute("data-icon", iconId);
					}
				}
			`,
			loader: "js",
		}));
	},
};

rmSync(outdir, { recursive: true, force: true });
await build({
	entryPoints,
	outdir,
	bundle: true,
	platform: "node",
	format: "cjs",
	target: "es2022",
	logLevel: "warning",
	plugins: [obsidianStubPlugin],
});

const builtTests = readdirSync(outdir, { recursive: true })
	.filter((name) => String(name).endsWith(".test.js"))
	.map((name) => join(outdir, String(name)));

const result = spawnSync(process.execPath, ["--test", ...builtTests], { stdio: "inherit" });
rmSync(outdir, { recursive: true, force: true });
process.exit(result.status ?? 1);
