/**
 * Fronteras de datos (decisión 8): un módulo solo toca su propio schema de Postgres.
 * Revisa tres cosas y devuelve la lista de violaciones:
 *   1. schema.prisma: ninguna relación entre modelos de schemas distintos.
 *   2. migraciones SQL: ninguna FOREIGN KEY / REFERENCES a otro schema.
 *   3. código de src/modules/<m>: SQL crudo que nombre otro schema, o uso de un modelo de Prisma
 *      que pertenece a otro schema (incluido `platform`, que solo toca la plataforma).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

/** { Modelo: { schema, delegate } } leído de schema.prisma */
export function parseModels(prismaSource) {
  const models = {};
  for (const m of prismaSource.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const schema = /@@schema\("(\w+)"\)/.exec(m[2])?.[1];
    models[m[1]] = { schema, delegate: m[1][0].toLowerCase() + m[1].slice(1), body: m[2] };
  }
  return models;
}

export function checkSchemas({ srcDir, prismaFile, migrationsDir }) {
  const violations = [];
  const models = parseModels(readFileSync(prismaFile, 'utf8'));

  // 1) relaciones entre schemas en schema.prisma
  for (const [name, m] of Object.entries(models)) {
    for (const line of m.body.split('\n')) {
      if (!line.includes('@relation')) continue;
      const target = line
        .trim()
        .split(/\s+/)[1]
        ?.replace(/[?[\]]/g, '');
      const other = models[target];
      if (other && other.schema !== m.schema) {
        violations.push(
          `schema.prisma: ${name} (${m.schema}) tiene una relación con ${target} (${other.schema})`,
        );
      }
    }
  }

  // 2) FKs entre schemas en migraciones
  for (const file of walk(migrationsDir).filter((f) => f.endsWith('.sql'))) {
    for (const stmt of readFileSync(file, 'utf8').split(/;\s*\n/)) {
      const owner = /(?:CREATE|ALTER)\s+TABLE\s+(?:IF NOT EXISTS\s+)?"?(\w+)"?\."?\w+"?/i.exec(
        stmt,
      )?.[1];
      if (!owner) continue;
      for (const ref of stmt.matchAll(/REFERENCES\s+"?(\w+)"?\."?(\w+)"?/gi)) {
        if (ref[1] !== owner) {
          violations.push(
            `${relative(migrationsDir, file)}: FK de "${owner}" a "${ref[1]}"."${ref[2]}"`,
          );
        }
      }
    }
  }

  // 3) código de cada módulo
  const modulesDir = join(srcDir, 'modules');
  // Los schemas salen de schema.prisma: un módulo nuevo queda cubierto sin tocar este script.
  const schemas = new Set(['platform', ...Object.values(models).map((m) => m.schema)]);
  for (const file of walk(modulesDir).filter(
    (f) => f.endsWith('.ts') && !/\.(spec|fake)\.ts$/.test(f),
  )) {
    const mod = relative(modulesDir, file).split(sep)[0];
    const src = readFileSync(file, 'utf8');
    const where = relative(srcDir, file);

    for (const m of src.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+"?(\w+)"?\."?\w+/gi)) {
      const schema = m[1].toLowerCase();
      if (schemas.has(schema) && schema !== mod) {
        violations.push(`${where}: SQL de "${mod}" usa el schema "${schema}"`);
      }
    }
    for (const [name, m] of Object.entries(models)) {
      if (m.schema === mod) continue;
      const use = new RegExp(
        `\\.${m.delegate}\\.(find\\w*|create\\w*|update\\w*|delete\\w*|upsert|count|aggregate|groupBy)\\b`,
      );
      if (use.test(src))
        violations.push(
          `${where}: el módulo "${mod}" usa el modelo ${name} del schema "${m.schema}"`,
        );
    }
  }
  return violations;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('..', import.meta.url).pathname;
  const violations = checkSchemas({
    srcDir: join(root, 'src'),
    prismaFile: join(root, 'prisma/schema.prisma'),
    migrationsDir: join(root, 'prisma/migrations'),
  });
  if (violations.length) {
    console.error('Fronteras de datos violadas:\n' + violations.map((v) => `  - ${v}`).join('\n'));
    process.exit(1);
  }
  console.log(
    '✔ fronteras de datos OK (sin relaciones, FKs ni SQL entre schemas de módulos distintos)',
  );
}
