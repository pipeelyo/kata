/**
 * Fronteras de la arquitectura (decisión 8). Se verifican en CI con `pnpm boundaries`.
 *
 *   shared-kernel  ←  platform  ←  modules/*  ←  app.module
 *   (puro)            (puertos e infraestructura)   (cada módulo aislado de los otros)
 *
 * Dentro de un módulo:  domain ← application ← infrastructure / interface
 */
const NOT_TEST = '\\.(spec|fake)\\.ts$';
const SHARED_KERNEL = '^src/shared-kernel/';

/** @type {import('dependency-cruiser').IForbiddenRuleType[]} */
const forbidden = [
  {
    name: 'no-cross-module',
    comment:
      'Un módulo nunca importa el dominio/infraestructura de otro: solo su API pública (index.ts) o eventos.',
    severity: 'error',
    from: { path: '^src/modules/([^/]+)/', pathNot: NOT_TEST },
    to: {
      path: '^src/modules/([^/]+)/',
      pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/index\\.ts$'],
    },
  },
  {
    name: 'platform-must-not-know-modules',
    comment: 'platform define puertos; son los módulos quienes los implementan, no al revés.',
    severity: 'error',
    from: { path: '^src/platform/', pathNot: NOT_TEST },
    to: { path: '^src/modules/' },
  },
  {
    name: 'shared-kernel-is-pure',
    comment: 'shared-kernel no depende de platform ni de módulos.',
    severity: 'error',
    from: { path: SHARED_KERNEL, pathNot: NOT_TEST },
    to: { path: '^src/(platform|modules)/' },
  },
  {
    name: 'domain-depends-on-nothing',
    comment:
      'El dominio solo puede usar shared-kernel y su propio dominio (ni frameworks ni librerías).',
    severity: 'error',
    from: { path: '^src/modules/([^/]+)/domain/', pathNot: NOT_TEST },
    to: {
      pathNot: [SHARED_KERNEL, '^src/modules/$1/domain/'],
      dependencyTypesNot: ['core'],
    },
  },
  {
    name: 'application-depends-only-on-domain',
    comment:
      'La aplicación usa dominio y shared-kernel; sin Nest, Prisma, Express ni infraestructura.',
    severity: 'error',
    from: { path: '^src/modules/([^/]+)/application/', pathNot: NOT_TEST },
    to: {
      pathNot: [SHARED_KERNEL, '^src/modules/$1/domain/', '^src/modules/$1/application/'],
      dependencyTypesNot: ['core'],
    },
  },
  {
    name: 'infrastructure-not-to-interface',
    severity: 'error',
    from: { path: '^src/modules/([^/]+)/infrastructure/', pathNot: NOT_TEST },
    to: { path: '^src/modules/$1/interface/' },
  },
  {
    name: 'interface-not-to-infrastructure',
    comment: 'Los controladores usan casos de uso, no repositorios ni Prisma.',
    severity: 'error',
    from: { path: '^src/modules/([^/]+)/interface/', pathNot: NOT_TEST },
    to: { path: '^src/modules/$1/infrastructure/' },
  },
  {
    name: 'no-prisma-client-outside-infrastructure',
    comment: 'El cliente generado de Prisma solo se usa en infraestructura y plataforma.',
    severity: 'error',
    from: { path: '^src/modules/([^/]+)/(domain|application|interface)/', pathNot: NOT_TEST },
    to: { path: '^src/generated/' },
  },
  {
    name: 'no-circular',
    severity: 'error',
    from: {},
    to: { circular: true },
  },
  {
    name: 'no-test-code-in-production',
    severity: 'error',
    from: { pathNot: NOT_TEST },
    to: { path: NOT_TEST },
  },
  {
    name: 'not-to-unresolvable',
    severity: 'error',
    from: {},
    to: { couldNotResolve: true },
  },
];

module.exports = {
  forbidden,
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^src/generated/' },
    // Cuenta también los `import type`: una frontera rota lo es aunque solo sea por tipos.
    tsPreCompilationDeps: true,
    // El código importa con extensión .js (ESM); depcruise la resuelve al .ts real.
    enhancedResolveOptions: {
      extensions: ['.ts', '.js', '.json'],
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
  },
};
