import tseslint from "typescript-eslint";

export default tseslint.config(
	tseslint.configs.recommended,
	{
		files: ["src/**/*.ts"],
		languageOptions: {
			parser: tseslint.parser,
			parserOptions: {
				project: "./tsconfig.json",
				sourceType: "module",
			},
			globals: {
				// Obsidian plugin environment
				document: "readonly",
				window: "readonly",
				console: "readonly",
				setTimeout: "readonly",
				clearTimeout: "readonly",
			},
		},
		rules: {
			"@typescript-eslint/no-explicit-any": "off",
			"@typescript-eslint/no-this-alias": "off",
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
			"@typescript-eslint/no-floating-promises": "off",
			"prefer-const": "error",
			"no-var": "error",
		},
	},
	{
		ignores: ["main.js", "node_modules/**", "obsidian-vault/**", "esbuild.config.mjs", "version-bump.mjs"],
	}
);
