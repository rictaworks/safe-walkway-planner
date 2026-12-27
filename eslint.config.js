import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/", ".wrangler/", "node_modules/", "coverage/"],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      // Native dialogs are banned by project rules (CLAUDE.md).
      "no-alert": "error",
      "no-var": "error",
      "prefer-const": "error",
    },
  },
);
