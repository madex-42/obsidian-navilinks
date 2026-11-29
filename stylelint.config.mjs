export default {
	plugins: ["stylelint-no-unsupported-browser-features"],
	rules: {
		"plugin/no-unsupported-browser-features": [
			true,
			{
				// Obsidian 1.7.2 uses Electron 32 (Chromium 128).
				browsers: ["chrome 128"],
				severity: "warning",
			},
		],
	},
};
