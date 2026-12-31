import ts from "typescript-eslint";
export default [
  { ignores: ["dist/**", "references/**", "scans/**"] },
  ...ts.configs.recommended,
];
