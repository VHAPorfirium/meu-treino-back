import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role, User } from '@prisma/client';
import { ROLES_KEY } from '../../../../shared/auth/roles.decorator';
import { CryptoService } from '../../../../shared/security/crypto.service';
import { SecurityLogger } from '../../../../shared/security/security-logger';
import { ExercisesController } from '../../../exercises/exercises.controller';
import { NotesController } from '../../../notes/notes.controller';
import { UserRepository } from '../../domain/user.repository';
import { UsersController } from '../../users.controller';
import {
  formatTraineesCsv,
  MAX_CSV_IMPORT_ROWS,
  parseTraineesCsv,
} from '../trainees-csv';
import { CreateTraineeUseCase } from './create-trainee.use-case';
import { ImportTraineesCsvUseCase } from './import-trainees-csv.use-case';
import { ListUsersUseCase } from './list-users.use-case';

const CPF_1 = '52998224725';
const CPF_2 = '11144477735';
const CPF_3 = '39053344705';

function makeInMemoryRepo() {
  const store = new Map<string, User>();
  const activeLinks: Array<{ trainerId: string; traineeId: string }> = [];

  const repo: UserRepository = {
    async findAll() {
      return Array.from(store.values());
    },
    async findManyForList(filter) {
      return Array.from(store.values()).filter(
        (u) =>
          (!filter.ids || filter.ids.includes(u.id)) &&
          (!filter.roles || filter.roles.includes(u.role)) &&
          (filter.active === undefined || u.active === filter.active),
      );
    },
    async findRolesByIds(ids) {
      return Array.from(store.values())
        .filter((u) => ids.includes(u.id))
        .map((u) => ({ id: u.id, role: u.role }));
    },
    async findById(id) {
      return store.get(id) ?? null;
    },
    async findByCpfHash(cpfHash) {
      for (const u of store.values()) {
        if (u.cpfHash === cpfHash) return u;
      }
      return null;
    },
    async findManyByCpfHash(cpfHash) {
      return Array.from(store.values()).filter((u) => u.cpfHash === cpfHash);
    },
    async findByUsername(username) {
      for (const u of store.values()) {
        if (u.username === username) return u;
      }
      return null;
    },
    async create(data) {
      const user: User = {
        id: data.id ?? `u_${store.size + 1}`,
        name: data.name,
        username: data.username ?? 'user',
        cpfHash: data.cpfHash ?? null,
        cpfEncrypted: data.cpfEncrypted ?? null,
        role: data.role,
        pinHash: data.pinHash,
        active: data.active ?? true,
        mustChangePassword: data.mustChangePassword ?? false,
        tokenVersion: 0,
        createdAt: new Date(),
      };
      store.set(user.id, user);
      if (data.linkToTrainerId) {
        activeLinks.push({ trainerId: data.linkToTrainerId, traineeId: user.id });
      }
      return user;
    },
    async update(id, data) {
      const existing = store.get(id);
      if (!existing) throw new Error('not found');
      const updated = { ...existing, ...data, tokenVersion: existing.tokenVersion };
      store.set(id, updated);
      return updated;
    },
  };

  return { repo, activeLinks };
}

describe('ImportTraineesCsvUseCase, formatTraineesCsv e RBAC de endpoints de Personal', () => {
  const crypto = new CryptoService();

  it('personal novo importa alunos por CSV, vincula todos como ACTIVE e isola carteira de outro personal', async () => {
    const { repo, activeLinks } = makeInMemoryRepo();
    const security = { event: jest.fn() } as unknown as SecurityLogger;
    const createTrainee = new CreateTraineeUseCase(repo, crypto, security);
    const importCsv = new ImportTraineesCsvUseCase(createTrainee);

    const csv = [
      '\uFEFFnome;cpf;apelido;senha',
      '# linha de comentário ignorada',
      'Ana Souza;529.982.247-25;@ana.souza;Treino@2026',
      'Bruno Lima;11144477735;;',
      'CPF Ruim;111.111.111-11;;',
      'Duplicado;52998224725;;Treino@2026',
    ].join('\r\n');

    const result = await importCsv.execute(
      { csv },
      {
        actorUserId: 'personal-novo-a',
        actorRole: Role.PERSONAL,
        ip: '127.0.0.1',
      },
    );

    expect(result.totalRows).toBe(4);
    expect(result.createdCount).toBe(2);
    expect(result.errorCount).toBe(2);

    expect(result.created[0].user).toMatchObject({
      name: 'Ana Souza',
      username: 'ana.souza',
      role: Role.TRAINEE,
      cpfMasked: null,
      mustChangePassword: true,
    });
    expect(result.created[0].temporaryPassword).toBe('Treino@2026');

    expect(result.created[1].user).toMatchObject({
      name: 'Bruno Lima',
      username: 'bruno.lima',
      role: Role.TRAINEE,
      cpfMasked: null,
    });
    expect(result.created[1].temporaryPassword.length).toBe(10);

    expect(result.errors).toEqual([
      expect.objectContaining({ line: 5, name: 'CPF Ruim', reason: 'CPF inválido' }),
      expect.objectContaining({ line: 6, name: 'Duplicado' }),
    ]);

    // Ambos os alunos foram vinculados ACTIVE ao personal-novo-a
    expect(activeLinks).toHaveLength(2);
    expect(activeLinks.every((l) => l.trainerId === 'personal-novo-a')).toBe(true);

    // Personal B importa um aluno próprio e NÃO enxerga alunos do Personal A
    await importCsv.execute(
      { csv: `nome,cpf\nCarlos Dias,${CPF_3}` },
      {
        actorUserId: 'personal-novo-b',
        actorRole: Role.PERSONAL,
        ip: '127.0.0.1',
      },
    );

    const trainerAccess = {
      getActiveTraineeIds: jest.fn().mockImplementation(async (trainerId: string) =>
        activeLinks.filter((l) => l.trainerId === trainerId).map((l) => l.traineeId),
      ),
    };
    const listUsers = new ListUsersUseCase(repo, crypto, trainerAccess as never);

    const listA = await listUsers.execute(Role.TRAINEE, undefined, {
      userId: 'personal-novo-a',
      role: Role.PERSONAL,
    });
    const listB = await listUsers.execute(Role.TRAINEE, undefined, {
      userId: 'personal-novo-b',
      role: Role.PERSONAL,
    });

    expect(listA.map((u) => u.username).sort()).toEqual(['ana.souza', 'bruno.lima']);
    expect(listB.map((u) => u.username)).toEqual(['carlos.dias']);
  });

  it('rejeita importação CSV de TRAINEE, cabeçalho sem nome/cpf e acima do limite de 100 linhas', async () => {
    const { repo } = makeInMemoryRepo();
    const security = { event: jest.fn() } as unknown as SecurityLogger;
    const importCsv = new ImportTraineesCsvUseCase(
      new CreateTraineeUseCase(repo, crypto, security),
    );

    await expect(
      importCsv.execute(
        { csv: `nome;cpf\nAna;${CPF_1}` },
        { actorUserId: 'u-aluno', actorRole: Role.TRAINEE, ip: '127.0.0.1' },
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(() => parseTraineesCsv('email;telefone\na@b.com;123')).toThrow(
      BadRequestException,
    );

    const tooManyRows = [
      'nome;cpf',
      ...Array.from({ length: MAX_CSV_IMPORT_ROWS + 1 }, (_, i) => `Aluno ${i};${CPF_1}`),
    ].join('\n');
    expect(() => parseTraineesCsv(tooManyRows)).toThrow(BadRequestException);
  });

  it('exporta CSV de alunos com BOM UTF-8, separador ";" e proteção contra Formula Injection', () => {
    const csv = formatTraineesCsv([
      {
        id: 'u1',
        name: '=CMD()";Ana',
        username: 'ana.silva',
        role: Role.TRAINEE,
        active: true,
        mustChangePassword: false,
        cpfMasked: null,
      },
      {
        id: 'u2',
        name: '+Bruno',
        username: 'bruno.lima',
        role: Role.TRAINEE,
        active: false,
        mustChangePassword: true,
        cpfMasked: null,
      },
    ]);

    expect(csv.startsWith('\uFEFFnome;apelido;status;troca_senha_pendente\r\n')).toBe(true);
    expect(csv).toContain('"\'=CMD()"";Ana";ana.silva;Ativo;Não');
    expect(csv).toContain("'+Bruno;bruno.lima;Inativo;Sim");
  });

  it('autoriza PERSONAL na API para criar aluno, sugerir apelido, importar/exportar CSV, recado em massa e criar exercício sem liberar gestão de contas', () => {
    const rolesOf = (target: object, method: string): Role[] =>
      Reflect.getMetadata(
        ROLES_KEY,
        (target as Record<string, object>)[method],
      ) ?? [];

    expect(rolesOf(UsersController.prototype, 'create')).toEqual(
      expect.arrayContaining([Role.ADMIN, Role.RECEPTION, Role.PERSONAL]),
    );
    expect(rolesOf(UsersController.prototype, 'suggestUsername')).toEqual(
      expect.arrayContaining([Role.ADMIN, Role.RECEPTION, Role.PERSONAL]),
    );
    expect(rolesOf(UsersController.prototype, 'importCsv')).toEqual(
      expect.arrayContaining([Role.ADMIN, Role.RECEPTION, Role.PERSONAL]),
    );
    expect(rolesOf(UsersController.prototype, 'exportCsv')).toEqual(
      expect.arrayContaining([Role.ADMIN, Role.RECEPTION, Role.PERSONAL]),
    );

    // Edição cadastral, desativação e reset de senha continuam proibidos para PERSONAL
    expect(rolesOf(UsersController.prototype, 'update')).not.toContain(Role.PERSONAL);
    expect(rolesOf(UsersController.prototype, 'setStatus')).not.toContain(Role.PERSONAL);
    expect(rolesOf(UsersController.prototype, 'resetPassword')).not.toContain(Role.PERSONAL);

    // Recado em massa e criação de exercício próprio autorizados para PERSONAL
    expect(rolesOf(NotesController.prototype, 'broadcast')).toEqual([Role.PERSONAL]);
    expect(rolesOf(ExercisesController.prototype, 'create')).toEqual(
      expect.arrayContaining([Role.PERSONAL, Role.ADMIN]),
    );
    expect(rolesOf(ExercisesController.prototype, 'create')).not.toContain(Role.TRAINEE);
  });
});
