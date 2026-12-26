/**
 * Curadoria versionada e reversível do catálogo oficial de exercícios.
 *
 * Uso:
 *   npm run catalog:curate -- --dry-run
 *   npm run catalog:curate -- --apply [--backup=/caminho/backup.json]
 *   npm run catalog:curate -- --revert [--backup=/caminho/backup.json]
 *
 * Regras:
 *  - Nunca altera `muscleGroupId`, `equipment` nem exercícios próprios (`createdById IS NOT NULL`).
 *  - Arquiva duplicados evidentes em `archivedAt` (sem apagar linhas, preservando FKs de treinos/logs).
 *  - Reversível tanto via `--revert` (restaura `archivedAt = null` e backup de nomes se fornecido)
 *    quanto via `prisma/scripts/rollback-catalog-curation.sql`.
 */
import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { traduzNome } from './traducoes/traduz-nome';

export interface DuplicateRule {
  externalId: string;
  canonicalExternalId: string;
  motivo: string;
}

export interface NameFixRule {
  name?: string;
  namePt: string;
}

export interface CatalogCurationSpec {
  version: string;
  descricao: string;
  duplicados: DuplicateRule[];
  correcoesNomes: Record<string, NameFixRule>;
}

export interface CatalogBackupEntry {
  id: string;
  externalId: string;
  name: string;
  namePt: string | null;
  archivedAt: string | null;
}

export interface CatalogBackupFile {
  version: string;
  createdAt: string;
  entries: CatalogBackupEntry[];
}

export function loadCatalogCuration(
  filePath = path.join(__dirname, 'traducoes', 'curadoria-catalogo.json'),
): CatalogCurationSpec {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as CatalogCurationSpec;
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function buildCurationMigrationSql(spec: CatalogCurationSpec): string {
  const dupIds = spec.duplicados.map((d) => sqlLiteral(d.externalId)).join(', ');
  const lines: string[] = [
    `-- Curadoria versionada do catálogo (${spec.version})`,
    `-- Idempotente e reversível via prisma/scripts/rollback-catalog-curation.sql`,
    `-- Preserva muscleGroupId, equipment e exercícios próprios (createdById IS NOT NULL).`,
    '',
    'ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);',
    'CREATE INDEX IF NOT EXISTS "Exercise_archivedAt_idx" ON "Exercise"("archivedAt");',
    '',
    `-- 1. Arquiva ${spec.duplicados.length} duplicados evidentes sem quebrar vínculos históricos`,
    `UPDATE "Exercise"`,
    `SET "archivedAt" = COALESCE("archivedAt", CURRENT_TIMESTAMP)`,
    `WHERE "createdById" IS NULL`,
    `  AND "externalId" IN (${dupIds});`,
    '',
    `-- 2. Corrige nomes com tradução automática ruim ou mojibake preservando grupo muscular e equipamento`,
  ];

  for (const [externalId, fix] of Object.entries(spec.correcoesNomes)) {
    const sets = [`"namePt" = ${sqlLiteral(fix.namePt)}`];
    if (fix.name) {
      sets.push(`"name" = ${sqlLiteral(fix.name)}`);
    }
    lines.push(
      `UPDATE "Exercise" SET ${sets.join(', ')} WHERE "createdById" IS NULL AND "externalId" = ${sqlLiteral(externalId)};`,
    );
  }

  lines.push('');
  return lines.join('\n');
}

export function buildCurationRollbackSql(spec: CatalogCurationSpec): string {
  const dupIds = spec.duplicados.map((d) => sqlLiteral(d.externalId)).join(', ');
  return [
    `-- Rollback da curadoria do catálogo (${spec.version})`,
    `-- Restaura todos os duplicados arquivados para visibilidade ativa no catálogo.`,
    `-- Após rodar este SQL, execute \`npm run seed:traducoes\` se desejar recalcular os nomes automáticos.`,
    '',
    'UPDATE "Exercise"',
    'SET "archivedAt" = NULL',
    'WHERE "createdById" IS NULL',
    `  AND "externalId" IN (${dupIds});`,
    '',
  ].join('\n');
}

function getArgValue(prefix: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
}

async function runCli() {
  const apply = process.argv.includes('--apply');
  const revert = process.argv.includes('--revert');
  const dryRun = process.argv.includes('--dry-run') || (!apply && !revert);
  const backupPath =
    getArgValue('--backup=') ??
    path.join(__dirname, 'traducoes', '.curadoria-backup.json');

  const spec = loadCatalogCuration();
  const prisma = new PrismaClient();

  try {
    if (revert) {
      const dupIds = spec.duplicados.map((d) => d.externalId);
      const unarchived = await prisma.exercise.updateMany({
        where: { createdById: null, externalId: { in: dupIds } },
        data: { archivedAt: null },
      });
      console.log(`↩ Duplicados restaurados: ${unarchived.count}`);

      if (fs.existsSync(backupPath)) {
        const backup = JSON.parse(
          fs.readFileSync(backupPath, 'utf-8'),
        ) as CatalogBackupFile;
        let restoredNames = 0;
        for (const entry of backup.entries) {
          await prisma.exercise.updateMany({
            where: { id: entry.id, createdById: null },
            data: {
              name: entry.name,
              namePt: entry.namePt,
              archivedAt: entry.archivedAt ? new Date(entry.archivedAt) : null,
            },
          });
          restoredNames++;
        }
        console.log(`↩ Nomes restaurados do backup (${backupPath}): ${restoredNames}`);
      } else {
        console.log(
          'ℹ Nenhum arquivo de backup encontrado; apenas `archivedAt` foi revertido.',
        );
      }
      return;
    }

    const dupSet = new Set(spec.duplicados.map((d) => d.externalId));
    const touchedIds = new Set([
      ...dupSet,
      ...Object.keys(spec.correcoesNomes),
    ]);

    const currentRows = await prisma.exercise.findMany({
      where: { createdById: null },
      select: {
        id: true,
        externalId: true,
        name: true,
        namePt: true,
        bodyPart: true,
        equipment: true,
        archivedAt: true,
      },
    });

    const toArchive = currentRows.filter(
      (r) => dupSet.has(r.externalId) && !r.archivedAt,
    );
    const toRename: { id: string; externalId: string; name?: string; namePt: string }[] = [];

    for (const row of currentRows) {
      if (dupSet.has(row.externalId)) continue;
      const fix = spec.correcoesNomes[row.externalId];
      if (fix) {
        if (row.namePt !== fix.namePt || (fix.name && row.name !== fix.name)) {
          toRename.push({
            id: row.id,
            externalId: row.externalId,
            ...(fix.name ? { name: fix.name } : {}),
            namePt: fix.namePt,
          });
        }
      } else {
        const { pt } = traduzNome(row.name, {
          bodyPart: row.bodyPart,
          equipment: row.equipment,
        });
        if (pt && pt !== row.namePt) {
          toRename.push({ id: row.id, externalId: row.externalId, namePt: pt });
        }
      }
    }

    console.log(`Curadoria ${spec.version}`);
    console.log(`  duplicados a arquivar : ${toArchive.length}`);
    console.log(`  nomes a corrigir      : ${toRename.length}`);

    if (dryRun) {
      console.log('(--dry-run: nenhuma escrita realizada)');
      return;
    }

    const backupEntries: CatalogBackupEntry[] = currentRows
      .filter(
        (r) =>
          touchedIds.has(r.externalId) ||
          toRename.some((u) => u.id === r.id),
      )
      .map((r) => ({
        id: r.id,
        externalId: r.externalId,
        name: r.name,
        namePt: r.namePt,
        archivedAt: r.archivedAt ? r.archivedAt.toISOString() : null,
      }));

    fs.writeFileSync(
      backupPath,
      JSON.stringify(
        {
          version: spec.version,
          createdAt: new Date().toISOString(),
          entries: backupEntries,
        } satisfies CatalogBackupFile,
        null,
        2,
      ),
    );

    if (toArchive.length > 0) {
      await prisma.exercise.updateMany({
        where: {
          createdById: null,
          externalId: { in: toArchive.map((r) => r.externalId) },
          archivedAt: null,
        },
        data: { archivedAt: new Date() },
      });
    }

    const BATCH = 50;
    for (let i = 0; i < toRename.length; i += BATCH) {
      await prisma.$transaction(
        toRename.slice(i, i + BATCH).map((u) =>
          prisma.exercise.update({
            where: { id: u.id },
            data: {
              ...(u.name ? { name: u.name } : {}),
              namePt: u.namePt,
            },
          }),
        ),
      );
    }

    console.log(`✅ Curadoria aplicada. Backup salvo em: ${backupPath}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
