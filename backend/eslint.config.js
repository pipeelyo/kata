import base from '@repo/eslint-config';

export default [
  ...base,
  { ignores: ['src/generated/**'] },
  {
    // Con decoradores, Nest lee los tipos de los parámetros (p. ej. el DTO de @Body) en
    // tiempo de ejecución. Si el lint los convierte en `import type`, se pierde la validación.
    languageOptions: {
      parserOptions: { experimentalDecorators: true, emitDecoratorMetadata: true },
    },
  },
];
