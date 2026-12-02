import base from '@repo/eslint-config';

// Angular inyecta por tipo: esos imports no pueden convertirse en `import type`.
export default [
  ...base,
  { ignores: ['.angular/**'] },
  { files: ['**/*.ts'], rules: { '@typescript-eslint/consistent-type-imports': 'off' } },
];
