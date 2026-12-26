import { Role } from '@prisma/client';
import {
  isPlatformAdminUser,
  resolveAdminAuditScope,
} from '../../../shared/auth/platform-admin';
import type { AccessLogDetailed } from '../../../shared/security/access-log.service';
import {
  describeAuditReason,
  serializeAccessLogForScope,
} from './audit-presenter';

function makeSampleLog(overrides: Partial<AccessLogDetailed> = {}): AccessLogDetailed {
  return {
    id: 'log-1',
    event: 'auth.login.failure',
    userId: 'u-1',
    actorUserId: null,
    identifierMasked: '***.456.789-**',
    ip: '198.51.100.25',
    userAgent: 'Mozilla/5.0',
    method: 'POST',
    path: '/api/auth/login',
    statusCode: 401,
    reason: 'invalid_credentials',
    requestId: 'req-abc-123',
    durationMs: 22,
    createdAt: new Date('2026-12-25T15:00:00.000Z'),
    user: { id: 'u-1', name: 'Ana Paula', username: 'ana.paula', role: 'TRAINEE' },
    actor: null,
    ...overrides,
  };
}

describe('platform-admin & audit-presenter', () => {
  it('resolve escopo como academy por padrão (fail-closed) e só libera platform quando autorizado', () => {
    expect(
      resolveAdminAuditScope({ role: Role.ADMIN, username: 'admin' }, ''),
    ).toBe('academy');

    expect(
      resolveAdminAuditScope(
        { role: Role.ADMIN, username: 'admin.academia' },
        'ops.plataforma,suporte.core',
      ),
    ).toBe('academy');

    expect(
      resolveAdminAuditScope(
        { role: Role.ADMIN, username: 'OPS.PLATAFORMA' },
        'ops.plataforma,suporte.core',
      ),
    ).toBe('platform');

    expect(
      resolveAdminAuditScope(
        { role: Role.ADMIN, username: 'admin', isPlatformAdmin: true },
        '',
      ),
    ).toBe('platform');

    // Nenhum outro papel jamais recebe escopo platform mesmo se listado
    expect(
      isPlatformAdminUser(
        { role: Role.PERSONAL, username: 'ops.plataforma', isPlatformAdmin: true },
        'ops.plataforma',
      ),
    ).toBe(false);
  });

  it('remove todos os campos técnicos no escopo academy e traduz o evento para linguagem de negócio', () => {
    const serialized = serializeAccessLogForScope(makeSampleLog(), 'academy');

    expect(serialized).toMatchObject({
      id: 'log-1',
      event: 'auth.login.failure',
      eventLabel: 'Tentativa de login recusada',
      category: 'seguranca',
      summary: 'Tentativa de login recusada para Ana Paula (@ana.paula).',
      detail: 'Credenciais incorretas',
    });

    // Nenhum campo técnico de infraestrutura pode vazar para admin de academia
    expect('ip' in serialized).toBe(false);
    expect('path' in serialized).toBe(false);
    expect('method' in serialized).toBe(false);
    expect('statusCode' in serialized).toBe(false);
    expect('requestId' in serialized).toBe(false);
    expect('durationMs' in serialized).toBe(false);
    expect('userAgent' in serialized).toBe(false);
    expect('reason' in serialized).toBe(false);
  });

  it('preserva IP, rota técnica, método, status e requestId apenas no escopo platform', () => {
    const serialized = serializeAccessLogForScope(makeSampleLog(), 'platform');

    expect(serialized).toMatchObject({
      eventLabel: 'Tentativa de login recusada',
      ip: '198.51.100.25',
      method: 'POST',
      path: '/api/auth/login',
      statusCode: 401,
      reason: 'invalid_credentials',
      requestId: 'req-abc-123',
      durationMs: 22,
    });
  });

  it('traduz motivos técnicos desconhecidos sem expor snake_case ou rotas', () => {
    expect(describeAuditReason('forbidden_role')).toBe('Perfil sem permissão para esta ação');
    expect(describeAuditReason('TRAINER_DEACTIVATED')).toBe('Personal desativado');
    expect(describeAuditReason('unexpected_internal_code')).toBe(
      'Ocorrência registrada pelo sistema',
    );
    expect(describeAuditReason('error on /api/users/123')).toBe(
      'Ocorrência registrada pelo sistema',
    );
  });
});
