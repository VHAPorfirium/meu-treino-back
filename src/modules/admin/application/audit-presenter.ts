import type { AdminAuditScope } from '../../../shared/auth/platform-admin';
import type {
  AccessLogDetailed,
  AccessLogUserSummary,
} from '../../../shared/security/access-log.service';

export type AuditCategory = 'acesso' | 'contas' | 'vinculos' | 'seguranca';

export interface AcademyAuditLogItem {
  id: string;
  event: string;
  eventLabel: string;
  category: AuditCategory;
  summary: string;
  detail: string | null;
  identifierMasked: string | null;
  createdAt: Date;
  user: AccessLogUserSummary | null;
  actor: AccessLogUserSummary | null;
}

export interface PlatformAuditLogItem extends AcademyAuditLogItem {
  userId: string | null;
  actorUserId: string | null;
  ip: string;
  userAgent: string | null;
  method: string | null;
  path: string | null;
  statusCode: number | null;
  reason: string | null;
  requestId: string | null;
  durationMs: number | null;
}

export type ScopedAuditLogItem = AcademyAuditLogItem | PlatformAuditLogItem;

interface EventBusinessMeta {
  label: string;
  category: AuditCategory;
  buildSummary: (target: string | null, actor: string | null) => string;
}

const EVENT_BUSINESS_CATALOG: Record<string, EventBusinessMeta> = {
  'auth.login.success': {
    label: 'Login realizado',
    category: 'acesso',
    buildSummary: (target) =>
      target ? `${target} acessou o sistema.` : 'Acesso realizado no sistema.',
  },
  'auth.login.failure': {
    label: 'Tentativa de login recusada',
    category: 'seguranca',
    buildSummary: (target) =>
      target
        ? `Tentativa de login recusada para ${target}.`
        : 'Tentativa de login recusada.',
  },
  'auth.login.locked': {
    label: 'Acesso bloqueado temporariamente',
    category: 'seguranca',
    buildSummary: (target) =>
      target
        ? `Login bloqueado temporariamente após excesso de tentativas para ${target}.`
        : 'Login bloqueado temporariamente após excesso de tentativas.',
  },
  'auth.logout': {
    label: 'Saída do sistema',
    category: 'acesso',
    buildSummary: (target) =>
      target ? `${target} encerrou a sessão.` : 'Sessão encerrada.',
  },
  'auth.unauthorized': {
    label: 'Sessão expirada ou não autenticada',
    category: 'seguranca',
    buildSummary: (target) =>
      target
        ? `Tentativa de acesso sem sessão válida envolvendo ${target}.`
        : 'Tentativa de acesso sem sessão válida.',
  },
  'authz.denied': {
    label: 'Ação bloqueada por permissão',
    category: 'seguranca',
    buildSummary: (target, actor) => {
      const subject = actor ?? target;
      return subject
        ? `${subject} tentou executar uma ação fora do seu perfil de acesso.`
        : 'Ação bloqueada por falta de permissão.';
    },
  },
  'ratelimit.exceeded': {
    label: 'Excesso de tentativas',
    category: 'seguranca',
    buildSummary: (target) =>
      target
        ? `Limite temporário de solicitações atingido para ${target}.`
        : 'Limite temporário de solicitações atingido.',
  },
  'auth.profile.switched': {
    label: 'Troca de perfil',
    category: 'acesso',
    buildSummary: (target) =>
      target
        ? `${target} alternou entre os perfis vinculados.`
        : 'Alternância entre perfis vinculados realizada.',
  },
  'auth.password.changed': {
    label: 'Senha alterada pelo usuário',
    category: 'contas',
    buildSummary: (target) =>
      target
        ? `${target} atualizou a própria senha de acesso.`
        : 'Senha de acesso atualizada pelo usuário.',
  },
  'auth.password.reset': {
    label: 'Senha temporária redefinida',
    category: 'contas',
    buildSummary: (target, actor) => {
      if (actor && target) {
        return `${actor} definiu uma nova senha temporária para ${target}.`;
      }
      if (target) return `Nova senha temporária definida para ${target}.`;
      return 'Nova senha temporária definida para uma conta.';
    },
  },
  'auth.account.created': {
    label: 'Conta criada',
    category: 'contas',
    buildSummary: (target, actor) => {
      if (actor && target) return `${actor} cadastrou a conta de ${target}.`;
      if (target) return `Conta de ${target} cadastrada.`;
      return 'Nova conta cadastrada.';
    },
  },
  'auth.account.updated': {
    label: 'Cadastro atualizado',
    category: 'contas',
    buildSummary: (target, actor) => {
      if (actor && target) return `${actor} atualizou o cadastro de ${target}.`;
      if (target) return `Cadastro de ${target} atualizado.`;
      return 'Dados cadastrais atualizados.';
    },
  },
  'auth.account.deactivated': {
    label: 'Conta desativada',
    category: 'contas',
    buildSummary: (target, actor) => {
      if (actor && target) return `${actor} desativou a conta de ${target}.`;
      if (target) return `Conta de ${target} desativada.`;
      return 'Conta desativada.';
    },
  },
  'auth.account.reactivated': {
    label: 'Conta reativada',
    category: 'contas',
    buildSummary: (target, actor) => {
      if (actor && target) return `${actor} reativou a conta de ${target}.`;
      if (target) return `Conta de ${target} reativada.`;
      return 'Conta reativada.';
    },
  },
  'link.requested': {
    label: 'Convite de vínculo enviado',
    category: 'vinculos',
    buildSummary: (target, actor) => {
      if (actor && target) return `${actor} enviou convite de vínculo para ${target}.`;
      if (target) return `Convite de vínculo enviado para ${target}.`;
      return 'Convite de vínculo enviado.';
    },
  },
  'link.accepted': {
    label: 'Vínculo aceito pelo aluno',
    category: 'vinculos',
    buildSummary: (target) =>
      target ? `${target} aceitou o vínculo com o personal.` : 'Vínculo aceito pelo aluno.',
  },
  'link.rejected': {
    label: 'Convite de vínculo recusado',
    category: 'vinculos',
    buildSummary: (target) =>
      target ? `${target} recusou o convite de vínculo.` : 'Convite de vínculo recusado.',
  },
  'link.ended': {
    label: 'Vínculo encerrado',
    category: 'vinculos',
    buildSummary: (target, actor) => {
      if (actor && target && actor !== target) {
        return `${actor} encerrou o vínculo envolvendo ${target}.`;
      }
      if (target) return `Vínculo envolvendo ${target} encerrado.`;
      return 'Vínculo encerrado.';
    },
  },
};

const REASON_BUSINESS_MAP: Record<string, string> = {
  invalid_credentials: 'Credenciais incorretas',
  account_inactive: 'Conta desativada',
  lockout_active: 'Acesso temporariamente bloqueado por excesso de tentativas',
  max_attempts_reached: 'Limite de tentativas incorretas atingido',
  global_failure_spike: 'Volume incomum de tentativas de login recusadas',
  token_revoked: 'Sessão encerrada após alteração na conta ou na senha',
  expired: 'Sessão expirada',
  no_token: 'Acesso sem sessão ativa',
  invalid: 'Sessão inválida',
  forbidden_role: 'Perfil sem permissão para esta ação',
  password_change_required: 'Troca obrigatória de senha pendente',
  rate_limit: 'Muitas solicitações em pouco tempo',
  reception_cannot_create_non_trainee: 'Portaria tentou cadastrar perfil fora do permitido',
  personal_cannot_create_non_trainee: 'Personal tentou cadastrar perfil fora do permitido',
  reception_cannot_reset_admin_or_reception: 'Portaria sem permissão para redefinir senha deste perfil',
  reception_cannot_modify_admin_or_reception: 'Portaria sem permissão para alterar status deste perfil',
  reception_cannot_reactivate_personal: 'Reativação de personal restrita à administração',
  reception_cannot_edit_non_trainee: 'Portaria só pode editar cadastro de alunos',
  deactivated_by_admin: 'Desativada pela administração',
  TRAINER_DEACTIVATED: 'Personal desativado',
  TRAINEE_ENDED: 'Encerrado pelo aluno',
  TRAINER_ENDED: 'Encerrado pelo personal',
  TRAINER_CANCELLED: 'Convite cancelado pelo personal',
};

const TECHNICAL_REASON_RE = /(?:_|\/api\/|\b(?:401|403|429|500|jwt|token|http)\b)/i;

function formatPerson(
  user: AccessLogUserSummary | null,
  fallbackIdentifier?: string | null,
): string | null {
  if (user) return `${user.name} (@${user.username})`;
  if (fallbackIdentifier) return fallbackIdentifier;
  return null;
}

export function describeAuditEvent(event: string): {
  label: string;
  category: AuditCategory;
} {
  const meta = EVENT_BUSINESS_CATALOG[event];
  if (meta) return { label: meta.label, category: meta.category };
  return { label: 'Atividade registrada', category: 'seguranca' };
}

export function describeAuditReason(reason: string | null | undefined): string | null {
  if (!reason) return null;
  const trimmed = reason.trim();
  if (!trimmed) return null;
  const exact = REASON_BUSINESS_MAP[trimmed];
  if (exact) return exact;
  const lower = REASON_BUSINESS_MAP[trimmed.toLowerCase()];
  if (lower) return lower;
  if (TECHNICAL_REASON_RE.test(trimmed)) {
    return 'Ocorrência registrada pelo sistema';
  }
  return trimmed;
}

export function buildAuditBusinessSummary(item: AccessLogDetailed): string {
  const meta = EVENT_BUSINESS_CATALOG[item.event];
  const target = formatPerson(item.user, item.identifierMasked);
  const actor = formatPerson(item.actor, null);
  if (meta) {
    return meta.buildSummary(target, actor);
  }
  return target ? `Atividade registrada para ${target}.` : 'Atividade registrada no sistema.';
}

/**
 * Projeta um registro de auditoria conforme o escopo do visualizador:
 *  - `academy`: linguagem de negócio pura, SEM IP, rota, método HTTP, status,
 *    userAgent, duração, requestId ou código técnico de motivo.
 *  - `platform`: inclui tanto a tradução de negócio quanto a telemetria técnica.
 */
export function serializeAccessLogForScope(
  item: AccessLogDetailed,
  scope: AdminAuditScope,
): ScopedAuditLogItem {
  const { label, category } = describeAuditEvent(item.event);
  const academyItem: AcademyAuditLogItem = {
    id: item.id,
    event: item.event,
    eventLabel: label,
    category,
    summary: buildAuditBusinessSummary(item),
    detail: describeAuditReason(item.reason),
    identifierMasked: item.identifierMasked ?? null,
    createdAt: item.createdAt,
    user: item.user ?? null,
    actor: item.actor ?? null,
  };

  if (scope === 'academy') {
    return academyItem;
  }

  return {
    ...academyItem,
    userId: item.userId ?? null,
    actorUserId: item.actorUserId ?? null,
    ip: item.ip,
    userAgent: item.userAgent ?? null,
    method: item.method ?? null,
    path: item.path ?? null,
    statusCode: item.statusCode ?? null,
    reason: item.reason ?? null,
    requestId: item.requestId ?? null,
    durationMs: item.durationMs ?? null,
  };
}
