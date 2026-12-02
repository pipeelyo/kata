import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { cruise } from 'dependency-cruiser';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import { checkSchemas } from '../scripts/check-schemas.mjs';

const config = createRequire(import.meta.url)('../.dependency-cruiser.cjs');
const apiRoot = join(import.meta.dirname, '..');

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

/** Crea un árbol temporal { 'ruta/relativa': contenido } y devuelve su raíz. */
const tree = (files: Record<string, string>): string => {
  const root = mkdtempSync(join(tmpdir(), 'kata-boundaries-'));
  dirs.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
};

/** Nombres de las reglas violadas al analizar `src` de un árbol con las reglas reales del repo. */
const violations = async (files: Record<string, string>): Promise<string[]> => {
  const root = tree(files);
  // depcruise resuelve rutas contra el cwd: se analiza el árbol temporal como si fuera el proyecto.
  const cwd = process.cwd();
  process.chdir(root);
  const result = await cruise(
    ['src'],
    { ...config.options, ruleSet: { forbidden: config.forbidden }, validate: true },
    config.options.enhancedResolveOptions,
  ).finally(() => process.chdir(cwd));
  if (typeof result.output === 'string') throw new Error('salida inesperada');
  return result.output.summary.violations.map((v) => v.rule.name).sort();
};

describe('dependency-cruiser: fronteras entre módulos', () => {
  it('falla si un módulo importa la infraestructura de otro', async () => {
    expect(
      await violations({
        'src/modules/a/application/use.ts': `import { repo } from '../../b/infrastructure/repo.js'; export const x = repo;`,
        'src/modules/b/infrastructure/repo.ts': `export const repo = 1;`,
      }),
    ).toContain('no-cross-module');
  });

  it('falla si un módulo importa el dominio de otro', async () => {
    expect(
      await violations({
        'src/modules/a/application/use.ts': `import { e } from '../../b/domain/e.js'; export const x = e;`,
        'src/modules/b/domain/e.ts': `export const e = 1;`,
      }),
    ).toContain('no-cross-module');
  });

  it('falla incluso al importar el index.ts de otro módulo', async () => {
    expect(
      await violations({
        'src/modules/a/infrastructure/use.ts': `import { api } from '../../b/index.js'; export const x = api;`,
        'src/modules/b/index.ts': `export const api = 1;`,
      }),
    ).toContain('no-cross-module');
  });

  it('permite que la composición, fuera de los módulos, una dos de ellos', async () => {
    expect(
      await violations({
        'src/composition/wire.ts': `import { a } from '../modules/a/index.js'; import { b } from '../modules/b/index.js'; export const x = [a, b];`,
        'src/modules/a/index.ts': `export const a = 1;`,
        'src/modules/b/index.ts': `export const b = 1;`,
      }),
    ).toEqual([]);
  });

  it('permite imports dentro del mismo módulo', async () => {
    expect(
      await violations({
        'src/modules/a/application/use.ts': `import { e } from '../domain/e.js'; export const x = e;`,
        'src/modules/a/domain/e.ts': `export const e = 1;`,
      }),
    ).toEqual([]);
  });
});

describe('dependency-cruiser: capas', () => {
  it('falla si platform conoce un módulo', async () => {
    expect(
      await violations({
        'src/platform/p.ts': `import { api } from '../modules/a/index.js'; export const x = api;`,
        'src/modules/a/index.ts': `export const api = 1;`,
      }),
    ).toContain('platform-must-not-know-modules');
  });

  it('falla si shared-kernel depende de platform', async () => {
    expect(
      await violations({
        'src/shared-kernel/k.ts': `import { p } from '../platform/p.js'; export const x = p;`,
        'src/platform/p.ts': `export const p = 1;`,
      }),
    ).toContain('shared-kernel-is-pure');
  });

  it('falla si el dominio importa una librería', async () => {
    expect(
      await violations({
        'src/modules/a/domain/e.ts': `import { Injectable } from '@nestjs/common'; export const x = Injectable;`,
      }),
    ).toContain('domain-depends-on-nothing');
  });

  it('falla si la aplicación importa infraestructura', async () => {
    expect(
      await violations({
        'src/modules/a/application/use.ts': `import { r } from '../infrastructure/r.js'; export const x = r;`,
        'src/modules/a/infrastructure/r.ts': `export const r = 1;`,
      }),
    ).toContain('application-depends-only-on-domain');
  });

  it('falla si un controlador importa infraestructura', async () => {
    expect(
      await violations({
        'src/modules/a/interface/c.ts': `import { r } from '../infrastructure/r.js'; export const x = r;`,
        'src/modules/a/infrastructure/r.ts': `export const r = 1;`,
      }),
    ).toContain('interface-not-to-infrastructure');
  });

  it('falla ante dependencias circulares', async () => {
    expect(
      await violations({
        'src/platform/a.ts': `import { b } from './b.js'; export const a = () => b;`,
        'src/platform/b.ts': `import { a } from './a.js'; export const b = () => a;`,
      }),
    ).toContain('no-circular');
  });
});

describe('check-schemas: fronteras de datos', () => {
  const prisma = (extra = '') => `
model Profile {
  id String @id
  @@schema("identity")
}
model AuditEvent {
  id String @id
  @@schema("audit")
}
${extra}`;

  const run = (files: Record<string, string>): string[] => {
    const root = tree({ 'prisma/migrations/.keep': '', ...files });
    return checkSchemas({
      srcDir: join(root, 'src'),
      prismaFile: join(root, 'prisma/schema.prisma'),
      migrationsDir: join(root, 'prisma/migrations'),
    });
  };

  it('el repo real no tiene violaciones', () => {
    expect(
      checkSchemas({
        srcDir: join(apiRoot, 'src'),
        prismaFile: join(apiRoot, 'prisma/schema.prisma'),
        migrationsDir: join(apiRoot, 'prisma/migrations'),
      }),
    ).toEqual([]);
  });

  it('falla con una relación Prisma entre schemas', () => {
    const v = run({
      'prisma/schema.prisma': prisma().replace(
        'id String @id\n  @@schema("audit")',
        'id String @id\n  profile Profile @relation(fields: [id], references: [id])\n  @@schema("audit")',
      ),
      'src/modules/.keep': '',
    });
    expect(v.join()).toMatch(/AuditEvent \(audit\).*Profile \(identity\)/);
  });

  it('falla con una FOREIGN KEY entre schemas en una migración', () => {
    const v = run({
      'prisma/schema.prisma': prisma(),
      'prisma/migrations/1/migration.sql': `ALTER TABLE "audit"."events" ADD CONSTRAINT fk FOREIGN KEY (a) REFERENCES "identity"."profiles"(id);\n`,
      'src/modules/.keep': '',
    });
    expect(v.join()).toMatch(/FK de "audit" a "identity"/);
  });

  it('falla si un módulo escribe SQL contra el schema de otro', () => {
    const v = run({
      'prisma/schema.prisma': prisma(),
      'src/modules/audit/infrastructure/q.ts':
        'export const q = `SELECT * FROM identity.profiles p JOIN audit.events e ON true`;',
    });
    expect(v.join()).toMatch(/SQL de "audit" usa el schema "identity"/);
  });

  it('falla si un módulo usa el modelo Prisma de otro', () => {
    const v = run({
      'prisma/schema.prisma': prisma(),
      'src/modules/audit/infrastructure/q.ts':
        'export const q = (db: any) => db.profile.findMany();',
    });
    expect(v.join()).toMatch(/"audit" usa el modelo Profile/);
  });

  it('acepta un módulo que solo toca su propio schema', () => {
    expect(
      run({
        'prisma/schema.prisma': prisma(),
        'src/modules/audit/infrastructure/q.ts':
          'export const q = (db: any) => db.auditEvent.findMany(); export const s = `SELECT 1 FROM audit.events`;',
      }),
    ).toEqual([]);
  });
});
