import { Role } from '@prisma/client';
import type { Response } from 'express';
import type { AuthUser } from '../../shared/auth/jwt-payload';
import { ROLES_KEY } from '../../shared/auth/roles.decorator';
import {
  AccessLogDetailed,
  AccessLogService,
} from '../../shared/security/access-log.service';
import { escapeCsvCell, formatAccessLogsCsv } from './application/csv-export';
import { GetAdminOverviewUseCase } from './application/get-admin-overview.use-case';
import { AdminController } from './admin.controller';

const ACADEMY_ADMIN: AuthUser = {
  userId: 'adm-gym-1',
  role: Role.ADMIN,
  name: 'Admin Academia',
  username: 'admin.academia',
  mustChangePassword: false,
  isPlatformAdmin: false,
};

const PLATFORM_ADMIN: AuthUser = {
  userId: 'adm-plat-1',
  role: Role.ADMIN,
  name: 'Admin Plataforma',
  username: 'ops.plataforma',
  mustChangePassword: false,
  isPlatformAdmin: true,
};

function makeDetailedLog(overrides: Partial<AccessLogDetailed> = {}): AccessLogDetailed {
  return {
    id: 'log-1',
    event: 'auth.login.success',
    userId: 'u1',
    actorUserId: null,
    identifierMasked: '***.111.222-**',
    ip: '203.0.113.10',
    userAgent: 'Mozilla/5.0',
    method: 'POST',
    path: '/api/auth/login',
    statusCode: 200,
    reason: null,
    requestId: 'req-99',
    durationMs: 14,
    createdAt: new Date('2026-11-27T10:00:00.000Z'),
    user: { id: 'u1', name: 'Victor Hugo', username: 'victor.hugo', role: 'TRAINEE' },
    actor: null,
    ...overrides,
  };
}

describe('AdminController', () => {
  it('restringe todo o controller exclusivamente ao papel ADMIN', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, AdminController) as Role[];
    expect(roles).toEqual([Role.ADMIN]);
  });

  it('listAccessLogs retorna auditoria em linguagem de negócio e sem campos técnicos para admin de academia', async () => {
    const sample = makeDetailedLog({
      event: 'auth.login.failure',
      statusCode: 401,
      reason: 'invalid_credentials',
    });
    const accessLogs = {
      listDetailed: jest.fn().mockResolvedValue({
        items: [sample],
        total: 42,
        limit: 25,
        offset: 0,
      }),
    } as unknown as AccessLogService;
    const overview = {
      execute: jest.fn(),
    } as unknown as GetAdminOverviewUseCase;

    const controller = new AdminController(overview, accessLogs);
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;

    const result = await controller.listAccessLogs(
      {
        event: 'auth.login.failure',
        ip: '203.0.113.10',
        search: 'victor',
        limit: 25,
        offset: 0,
      },
      res,
      ACADEMY_ADMIN,
    );

    expect(result.scope).toBe('academy');
    expect(result.total).toBe(42);
    expect(setHeader).toHaveBeenCalledWith('X-Total-Count', '42');
    // Filtro técnico por IP é ignorado para admin de academia
    expect(accessLogs.listDetailed).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'auth.login.failure',
        ip: undefined,
        search: 'victor',
        limit: 25,
        offset: 0,
        includeTechnicalSearch: false,
      }),
    );

    const item = result.items[0] as unknown as Record<string, unknown>;
    expect(item.eventLabel).toBe('Tentativa de login recusada');
    expect(item.summary).toContain('Victor Hugo');
    expect(item.detail).toBe('Credenciais incorretas');
    expect('ip' in item).toBe(false);
    expect('path' in item).toBe(false);
    expect('method' in item).toBe(false);
    expect('statusCode' in item).toBe(false);
    expect('requestId' in item).toBe(false);
    expect('durationMs' in item).toBe(false);
    expect('userAgent' in item).toBe(false);
    expect('reason' in item).toBe(false);
  });

  it('listAccessLogs inclui IP, rota técnica e filtro por IP apenas para admin da plataforma', async () => {
    const sample = makeDetailedLog();
    const accessLogs = {
      listDetailed: jest.fn().mockResolvedValue({
        items: [sample],
        total: 1,
        limit: 50,
        offset: 0,
      }),
    } as unknown as AccessLogService;
    const overview = {
      execute: jest.fn(),
    } as unknown as GetAdminOverviewUseCase;

    const controller = new AdminController(overview, accessLogs);
    const res = { setHeader: jest.fn() } as unknown as Response;

    const result = await controller.listAccessLogs(
      { ip: '203.0.113.10' },
      res,
      PLATFORM_ADMIN,
    );

    expect(result.scope).toBe('platform');
    expect(accessLogs.listDetailed).toHaveBeenCalledWith(
      expect.objectContaining({
        ip: '203.0.113.10',
        includeTechnicalSearch: true,
      }),
    );
    expect(result.items[0]).toMatchObject({
      ip: '203.0.113.10',
      method: 'POST',
      path: '/api/auth/login',
      statusCode: 200,
      requestId: 'req-99',
      durationMs: 14,
    });
  });

  it('exportAccessLogs gera CSV de negócio sem IP/rota para admin de academia e protege fórmulas', async () => {
    const sample = makeDetailedLog({
      id: 'log-2',
      event: 'auth.login.failure',
      identifierMasked: '=cmd|"/C calc"!A0',
      reason: 'invalid_credentials',
      user: { id: 'u1', name: '+Evil Name', username: 'evil.user', role: 'TRAINEE' },
    });

    const accessLogs = {
      listDetailedForExport: jest.fn().mockResolvedValue([sample]),
    } as unknown as AccessLogService;
    const overview = {
      execute: jest.fn(),
    } as unknown as GetAdminOverviewUseCase;

    const controller = new AdminController(overview, accessLogs);
    const setHeader = jest.fn();
    const send = jest.fn();
    const res = { setHeader, send } as unknown as Response;

    await controller.exportAccessLogs(
      { to: '2026-11-27', ip: '203.0.113.10' },
      res,
      ACADEMY_ADMIN,
    );

    expect(accessLogs.listDetailedForExport).toHaveBeenCalledWith(
      expect.objectContaining({
        ip: undefined,
        includeTechnicalSearch: false,
      }),
      5000,
    );

    const csv = send.mock.calls[0][0] as string;
    expect(csv.startsWith('\uFEFFdata_hora_utc,evento,categoria,resumo,')).toBe(true);
    expect(csv).not.toContain('203.0.113.10');
    expect(csv).not.toContain('/api/auth/login');
    expect(csv).not.toContain('req-99');
    expect(csv).toContain('Tentativa de login recusada');
    expect(csv).toContain('Credenciais incorretas');
    // Neutralizou fórmula iniciada com '=' e '+'
    expect(csv).toContain('"\'=cmd|""/C calc""!A0"');
    expect(csv).toContain("'+Evil Name (evil.user)");
  });

  it('exportAccessLogs gera CSV técnico completo UTF-8 para admin da plataforma e neutraliza CSV Formula Injection', async () => {
    const sample = makeDetailedLog({
      id: 'log-2',
      event: 'auth.login.failure',
      identifierMasked: '=cmd|"/C calc"!A0',
      reason: 'invalid_credentials, "bad"',
      statusCode: 401,
      user: { id: 'u1', name: '+Evil Name', username: 'evil.user', role: 'TRAINEE' },
    });

    const accessLogs = {
      listDetailedForExport: jest.fn().mockResolvedValue([sample]),
    } as unknown as AccessLogService;
    const overview = {
      execute: jest.fn(),
    } as unknown as GetAdminOverviewUseCase;

    const controller = new AdminController(overview, accessLogs);
    const setHeader = jest.fn();
    const send = jest.fn();
    const res = { setHeader, send } as unknown as Response;

    await controller.exportAccessLogs({ to: '2026-11-27' }, res, PLATFORM_ADMIN);

    expect(accessLogs.listDetailedForExport).toHaveBeenCalledWith(
      expect.objectContaining({
        to: new Date('2026-11-27T23:59:59.999Z'),
        limit: 5000,
        offset: 0,
        includeTechnicalSearch: true,
      }),
      5000,
    );
    expect(setHeader).toHaveBeenCalledWith(
      'Content-Type',
      'text/csv; charset=utf-8',
    );
    expect(setHeader).toHaveBeenCalledWith(
      'X-Content-Type-Options',
      'nosniff',
    );

    const csv = send.mock.calls[0][0] as string;
    expect(csv.startsWith('\uFEFFdata_hora_utc,evento,usuario,ator,identificador,ip,')).toBe(true);
    expect(csv).toContain('203.0.113.10');
    expect(csv).toContain('/api/auth/login');
    expect(csv).toContain('"\'=cmd|""/C calc""!A0"');
    expect(csv).toContain("'+Evil Name (evil.user)");
    expect(csv).toContain('"invalid_credentials, ""bad"""');
  });

  it('overview propaga o escopo do administrador para o use-case', () => {
    const accessLogs = {} as AccessLogService;
    const overview = {
      execute: jest.fn().mockResolvedValue({ scope: 'academy' }),
    } as unknown as GetAdminOverviewUseCase;
    const controller = new AdminController(overview, accessLogs);

    controller.overview('60', ACADEMY_ADMIN);
    expect(overview.execute).toHaveBeenCalledWith(60, 'academy');

    controller.overview('360', PLATFORM_ADMIN);
    expect(overview.execute).toHaveBeenCalledWith(360, 'platform');
  });

  it('rejeita parâmetro de data inválido com BadRequestException', async () => {
    const accessLogs = {
      listDetailed: jest.fn(),
    } as unknown as AccessLogService;
    const overview = {
      execute: jest.fn(),
    } as unknown as GetAdminOverviewUseCase;

    const controller = new AdminController(overview, accessLogs);
    const res = { setHeader: jest.fn() } as unknown as Response;

    await expect(
      controller.listAccessLogs({ from: 'data-invalida' }, res, ACADEMY_ADMIN),
    ).rejects.toThrow('Parâmetro de data inválido');
    expect(accessLogs.listDetailed).not.toHaveBeenCalled();
  });

  it('escapeCsvCell e formatAccessLogsCsv protegem todos os prefixos de fórmula (inclusive com espaços)', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('  =1+1')).toBe("'  =1+1");
    expect(escapeCsvCell('+SUM(A1)')).toBe("'+SUM(A1)");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@admin')).toBe("'@admin");
    expect(formatAccessLogsCsv([], 'academy')).toContain(
      'data_hora_utc,evento,categoria,resumo',
    );
    expect(formatAccessLogsCsv([], 'platform')).toContain(
      'data_hora_utc,evento,usuario,ator,identificador,ip',
    );
  });
});
