import tseslint from 'typescript-eslint';
export default [
  { ignores: ['**/dist/**', '**/.expo/**', '**/data/**'] },
  ...tseslint.configs.recommended,
];
