import { BadRequestException, Controller, Get, Query, Res } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser } from '../../shared/auth/current-user.decorator';
import type { AuthUser } from '../../shared/auth/jwt-payload';
import { resolveAdminAuditScope } from '../../shared/auth/platform-admin';
import { Roles } from '../../shared/auth/roles.decorator';
import { AccessLogService } from '../../shared/security/access-log.service';
import { diaLocal } from '../../shared/time/dia-local';
import { serializeAccessLogForScope } from './application/audit-presenter';
import { ListAccessLogsQueryDto } from './application/dto/list-access-logs-query.dto';
import { formatAccessLogsCsv } from './application/csv-export';
import { GetAdminOverviewUseCase } from './application/get-admin-overview.use-case';

const MAX_CSV_EXPORT_ROWS = 5_000;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateParam(
  raw: string | undefined,
  endOfDay = false,
): Date | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  const iso =
    DATE_ONLY_RE.test(trimmed) && endOfDay
      ? `${trimmed}T23:59:59.999Z`
      : trimmed;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException('Parâmetro de data inválido');
  }
  return parsed;
}

@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly getOverview: GetAdminOverviewUseCase,
    private readonly accessLogs: AccessLogService,
  ) {}

  /** GET /api/admin/overview — saúde, performance HTTP, contadores e segurança. */
  @Get('overview')
  overview(
    @Query('windowMinutes') rawWindow?: string,
    @CurrentUser() user?: AuthUser,
  ) {
    const parsed = rawWindow ? Number.parseInt(rawWindow, 10) : 1440;
    const windowMinutes = Number.isFinite(parsed) ? parsed : 1440;
    const scope = resolveAdminAuditScope(user);
    return this.getOverview.execute(windowMinutes, scope);
  }

  /** GET /api/admin/access-logs — auditoria paginada com header X-Total-Count. */
  @Get('access-logs')
  async listAccessLogs(
    @Query() query: ListAccessLogsQueryDto,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user?: AuthUser,
  ) {
    const scope = resolveAdminAuditScope(user);
    const isPlatform = scope === 'platform';
    const page = await this.accessLogs.listDetailed({
      event: query.event,
      userId: query.userId,
      actorUserId: query.actorUserId,
      ip: isPlatform ? query.ip : undefined,
      search: query.search,
      from: parseDateParam(query.from, false),
      to: parseDateParam(query.to, true),
      limit: query.limit ?? 50,
      offset: query.offset ?? 0,
      includeTechnicalSearch: isPlatform,
    });
    res.setHeader('X-Total-Count', String(page.total));
    return {
      scope,
      items: page.items.map((item) => serializeAccessLogForScope(item, scope)),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
    };
  }

  /** GET /api/admin/access-logs/export — exportação CSV segura com filtros aplicados. */
  @Get('access-logs/export')
  async exportAccessLogs(
    @Query() query: ListAccessLogsQueryDto,
    @Res() res: Response,
    @CurrentUser() user?: AuthUser,
  ) {
    const scope = resolveAdminAuditScope(user);
    const isPlatform = scope === 'platform';
    const filter = {
      event: query.event,
      userId: query.userId,
      actorUserId: query.actorUserId,
      ip: isPlatform ? query.ip : undefined,
      search: query.search,
      from: parseDateParam(query.from, false),
      to: parseDateParam(query.to, true),
      limit: MAX_CSV_EXPORT_ROWS,
      offset: 0,
      includeTechnicalSearch: isPlatform,
    };
    const items =
      typeof this.accessLogs.listDetailedForExport === 'function'
        ? await this.accessLogs.listDetailedForExport(filter, MAX_CSV_EXPORT_ROWS)
        : (await this.accessLogs.listDetailed(filter, MAX_CSV_EXPORT_ROWS)).items;

    const filename = `ritmo-access-logs-${diaLocal()}.csv`;
    const csv = formatAccessLogsCsv(items, scope);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(csv);
  }
}
