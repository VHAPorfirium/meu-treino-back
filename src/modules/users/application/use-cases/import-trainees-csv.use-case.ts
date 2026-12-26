import { ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ImportTraineesCsvDto } from '../dto/import-trainees-csv.dto';
import {
  generateTemporaryStrongPassword,
  parseTraineesCsv,
} from '../trainees-csv';
import type { AuditActorContext } from '../username-generator';
import { CreateTraineeUseCase } from './create-trainee.use-case';
import type { UserSummary } from './list-users.use-case';

export interface ImportedTraineeEntry {
  line: number;
  user: UserSummary;
  temporaryPassword: string;
}

export interface ImportedTraineeError {
  line: number;
  name?: string;
  reason: string;
}

export interface ImportTraineesCsvResult {
  totalRows: number;
  createdCount: number;
  errorCount: number;
  created: ImportedTraineeEntry[];
  errors: ImportedTraineeError[];
}

/**
 * Importa alunos (`TRAINEE`) em lote a partir de CSV (`nome;cpf;apelido?;senha?`).
 *
 * Delega cada linha para `CreateTraineeUseCase` com `role: Role.TRAINEE` fixo,
 * herdando validação de CPF, senha forte, proteção anti-oráculo, auditoria e
 * vínculo `ACTIVE` automático quando executado por um `PERSONAL`.
 */
@Injectable()
export class ImportTraineesCsvUseCase {
  constructor(private readonly createTrainee: CreateTraineeUseCase) {}

  async execute(
    dto: ImportTraineesCsvDto,
    ctx: AuditActorContext,
  ): Promise<ImportTraineesCsvResult> {
    if (
      ctx.actorRole !== Role.ADMIN &&
      ctx.actorRole !== Role.RECEPTION &&
      ctx.actorRole !== Role.PERSONAL
    ) {
      throw new ForbiddenException(
        'Apenas administradores, portaria ou personais podem importar alunos',
      );
    }

    const rows = parseTraineesCsv(dto.csv);
    const created: ImportedTraineeEntry[] = [];
    const errors: ImportedTraineeError[] = [];

    for (const row of rows) {
      if (row.name.length < 2 || row.name.length > 60) {
        errors.push({
          line: row.line,
          name: row.name || undefined,
          reason: 'O nome deve ter entre 2 e 60 caracteres',
        });
        continue;
      }

      const password = row.password ?? generateTemporaryStrongPassword();
      try {
        const user = await this.createTrainee.execute(
          {
            name: row.name,
            cpf: row.cpf,
            password,
            username: row.username,
            role: Role.TRAINEE,
          },
          ctx,
        );
        created.push({
          line: row.line,
          user,
          temporaryPassword: password,
        });
      } catch (err) {
        const reason =
          err instanceof HttpException
            ? err.message
            : 'Erro inesperado ao cadastrar aluno';
        errors.push({
          line: row.line,
          name: row.name || undefined,
          reason,
        });
      }
    }

    return {
      totalRows: rows.length,
      createdCount: created.length,
      errorCount: errors.length,
      created,
      errors,
    };
  }
}
