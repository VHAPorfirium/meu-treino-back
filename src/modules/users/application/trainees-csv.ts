import { BadRequestException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { UserSummary } from './use-cases/list-users.use-case';

export const MAX_CSV_IMPORT_ROWS = 100;

const CSV_FORMULA_PREFIX_RE = /^\s*[=+\-@\t\r]/;

export interface ParsedTraineeCsvRow {
  line: number;
  name: string;
  cpf: string;
  username?: string;
  password?: string;
}

/**
 * Escapa célula CSV (delimitador `;`) conforme RFC-4180 e neutraliza CSV Formula Injection
 * prefixando `'` quando começa com `=`, `+`, `-`, `@`, `\t` ou `\r`.
 */
export function escapeSemicolonCsvCell(
  raw: string | number | boolean | null | undefined,
): string {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);
  if (CSV_FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }
  if (/[";\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Serializa lista de alunos em CSV UTF-8 (BOM + `;`) para abertura direta no Excel pt-BR. */
export function formatTraineesCsv(users: UserSummary[]): string {
  const header = ['nome', 'apelido', 'status', 'troca_senha_pendente'].join(';');
  const rows = users.map((u) =>
    [
      escapeSemicolonCsvCell(u.name),
      escapeSemicolonCsvCell(u.username),
      escapeSemicolonCsvCell(u.active ? 'Ativo' : 'Inativo'),
      escapeSemicolonCsvCell(u.mustChangePassword ? 'Sim' : 'Não'),
    ].join(';'),
  );
  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

/** Gera senha temporária forte e legível (10 chars, letra maiúscula, minúscula, dígito e especial). */
export function generateTemporaryStrongPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '@#$%&*!?';
  const all = upper + lower + digits + special;

  const chars = [
    upper[randomInt(upper.length)],
    lower[randomInt(lower.length)],
    digits[randomInt(digits.length)],
    special[randomInt(special.length)],
  ];
  while (chars.length < 10) {
    chars.push(all[randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function normalizeHeaderName(raw: string): string {
  return raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function splitCsvLine(line: string, delimiter: ';' | ','): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Faz parsing seguro de CSV de alunos (delimitador `;` ou `,`, com BOM opcional).
 * Colunas obrigatórias: `nome` (ou `name`) e `cpf`.
 * Colunas opcionais: `apelido` (ou `username`) e `senha` (ou `password`).
 */
export function parseTraineesCsv(rawCsv: string): ParsedTraineeCsvRow[] {
  const cleaned = rawCsv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rawLines = cleaned.split('\n');

  const nonEmptyLines: Array<{ lineNumber: number; text: string }> = [];
  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    nonEmptyLines.push({ lineNumber: i + 1, text: trimmed });
  }

  if (nonEmptyLines.length === 0) {
    throw new BadRequestException('O arquivo CSV está vazio.');
  }

  const headerLine = nonEmptyLines[0].text;
  const delimiter: ';' | ',' = headerLine.includes(';') ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map(normalizeHeaderName);

  const nameIdx = headers.findIndex((h) =>
    ['nome', 'nomecompleto', 'name', 'aluno'].includes(h),
  );
  const cpfIdx = headers.findIndex((h) => h === 'cpf');
  const usernameIdx = headers.findIndex((h) =>
    ['apelido', 'username', 'usuario'].includes(h),
  );
  const passwordIdx = headers.findIndex((h) =>
    ['senha', 'senhainicial', 'senhatemporaria', 'password'].includes(h),
  );

  if (nameIdx === -1 || cpfIdx === -1) {
    throw new BadRequestException(
      'Cabeçalho CSV inválido. Informe ao menos as colunas "nome" e "cpf" (opcionais: "apelido" e "senha").',
    );
  }

  const dataLines = nonEmptyLines.slice(1);
  if (dataLines.length === 0) {
    throw new BadRequestException('O arquivo CSV não contém alunos para importar.');
  }
  if (dataLines.length > MAX_CSV_IMPORT_ROWS) {
    throw new BadRequestException(
      `Limite máximo de ${MAX_CSV_IMPORT_ROWS} alunos por importação CSV.`,
    );
  }

  return dataLines.map(({ lineNumber, text }) => {
    const cols = splitCsvLine(text, delimiter);
    const rawUsername = usernameIdx >= 0 ? cols[usernameIdx]?.trim() : undefined;
    const rawPassword = passwordIdx >= 0 ? cols[passwordIdx]?.trim() : undefined;
    return {
      line: lineNumber,
      name: (cols[nameIdx] ?? '').trim(),
      cpf: (cols[cpfIdx] ?? '').trim(),
      username: rawUsername ? rawUsername.replace(/^@+/, '') : undefined,
      password: rawPassword || undefined,
    };
  });
}
