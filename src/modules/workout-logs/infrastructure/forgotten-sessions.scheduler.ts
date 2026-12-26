import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { CloseForgottenSessionsUseCase } from '../application/use-cases/close-forgotten-sessions.use-case';

const CHECK_INTERVAL_IN_MILLISECONDS = 15 * 60 * 1000;

/** Roda o fechamento de sessões esquecidas ao subir a API e a cada 15 minutos. */
@Injectable()
export class ForgottenSessionsScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ForgottenSessionsScheduler.name);
  private checkInterval?: NodeJS.Timeout;

  constructor(private readonly closeForgottenSessions: CloseForgottenSessionsUseCase) {}

  onApplicationBootstrap(): void {
    void this.run();
    this.checkInterval = setInterval(() => void this.run(), CHECK_INTERVAL_IN_MILLISECONDS);
  }

  onModuleDestroy(): void {
    clearInterval(this.checkInterval);
  }

  /** Nunca lança: banco fora do ar não pode derrubar a API; a próxima rodada tenta de novo. */
  private async run(): Promise<void> {
    try {
      await this.closeForgottenSessions.execute();
    } catch (error) {
      this.logger.error(
        'Falha ao buscar sessões esquecidas',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
