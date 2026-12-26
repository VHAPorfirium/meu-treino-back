import { Role } from '@prisma/client';

export type AdminAuditScope = 'academy' | 'platform';

/**
 * Lê a lista de apelidos autorizados como administrador de plataforma via
 * `PLATFORM_ADMIN_USERNAMES` (separados por vírgula).
 *
 * Fail-closed: quando vazia ou ausente, nenhuma conta `ADMIN` recebe escopo
 * técnico de plataforma (todas operam como admin de academia).
 */
export function parsePlatformAdminUsernames(
  raw = process.env.PLATFORM_ADMIN_USERNAMES,
): Set<string> {
  if (!raw) return new Set();
  const usernames = raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return new Set(usernames);
}

/**
 * Determina se um usuário autenticado possui privilégio de administrador de
 * plataforma (habilitado a visualizar IPs e rotas técnicas na auditoria).
 */
export function isPlatformAdminUser(
  user?: {
    role?: Role | string;
    username?: string;
    isPlatformAdmin?: boolean;
  } | null,
  rawEnv = process.env.PLATFORM_ADMIN_USERNAMES,
): boolean {
  if (!user || user.role !== Role.ADMIN) return false;
  if (user.isPlatformAdmin === true) return true;
  const normalized = user.username?.trim().toLowerCase();
  if (!normalized) return false;
  return parsePlatformAdminUsernames(rawEnv).has(normalized);
}

/** Resolve o escopo de auditoria do administrador atual (`academy` por padrão). */
export function resolveAdminAuditScope(
  user?: {
    role?: Role | string;
    username?: string;
    isPlatformAdmin?: boolean;
  } | null,
  rawEnv = process.env.PLATFORM_ADMIN_USERNAMES,
): AdminAuditScope {
  return isPlatformAdminUser(user, rawEnv) ? 'platform' : 'academy';
}
