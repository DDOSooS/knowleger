import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

const noInnerHtml = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: "Render user and question text as text (AGENTS.md).",
};

export default [
  { ignores: ["dist", "node_modules", ".vercel"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.node },
    },
    rules: {
      "no-unused-vars": ["error", { varsIgnorePattern: "^[A-Z_]", argsIgnorePattern: "^_" }],
      "no-restricted-syntax": ["error", noInnerHtml],
    },
  },
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.flat["recommended-latest"].rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  {
    files: ["src/main.jsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // Vercel Functions can stop at any time: no timers on the server (AGENTS.md).
    files: ["api/**/*.js", "server/**/*.js", "shared/**/*.js"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "setTimeout", message: "No timers on the server. Phase changes happen in tick()." },
        { name: "setInterval", message: "No timers on the server. Phase changes happen in tick()." },
      ],
    },
  },
  {
    // game.js stays pure so it is easy to test (AGENTS.md).
    files: ["server/game.js"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["node:*", "@upstash/*", "./store.js", "./routes.js", "fs", "crypto"], message: "Keep server/game.js pure (no I/O)." }] },
      ],
    },
  },
];
