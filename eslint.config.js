import ts from "typescript-eslint";
export default [
  {
    ignores: ["**/db.types.ts", ".build/**", "**/.next/**", "**/next-env.d.ts"],
  },
  ...ts.configs.recommended,
];
