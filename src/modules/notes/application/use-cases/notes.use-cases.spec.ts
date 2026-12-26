import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PushService } from '../../../push/application/push.service';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { UserRepository } from '../../../users/domain/user.repository';
import { NoteRepository } from '../../domain/note.repository';
import {
  BroadcastNoteUseCase,
  CreateNoteUseCase,
  ListMyNotesUseCase,
  ListNotesForUserUseCase,
} from './notes.use-cases';

describe('Notes — isolamento de privacidade por vínculo Personal ↔ Aluno', () => {
  it('Personal B só vê recados do próprio vínculo ACTIVE (nunca recados do Personal A)', async () => {
    const notes = {
      listByTrainerLink: jest.fn().mockResolvedValue([{ id: 'n-b', trainerLinkId: 'link-b' }]),
    } as unknown as jest.Mocked<NoteRepository>;
    const trainerAccess = {
      assertActiveLink: jest.fn().mockResolvedValue({ id: 'link-b' }),
    } as unknown as jest.Mocked<TrainerAccessService>;

    const useCase = new ListNotesForUserUseCase(notes, trainerAccess);
    const result = await useCase.execute('personal-b', 'u-aluna');

    expect(trainerAccess.assertActiveLink).toHaveBeenCalledWith('personal-b', 'u-aluna');
    expect(notes.listByTrainerLink).toHaveBeenCalledWith('u-aluna', 'link-b', 100);
    expect(result).toHaveLength(1);
  });

  it('bloqueia envio de recado quando personal não tem vínculo ACTIVE com o aluno', async () => {
    const notes = { create: jest.fn() } as unknown as NoteRepository;
    const users = {
      findById: jest.fn().mockResolvedValue({ id: 'u-aluna', role: Role.TRAINEE }),
    } as unknown as UserRepository;
    const push = { notifyUsers: jest.fn() } as unknown as PushService;
    const trainerAccess = {
      assertActiveLink: jest.fn().mockRejectedValue(new ForbiddenException('sem vínculo')),
    } as unknown as TrainerAccessService;

    const useCase = new CreateNoteUseCase(notes, users, push, trainerAccess);
    await expect(
      useCase.execute('personal-outro', { toId: 'u-aluna', text: 'Oi' }),
    ).rejects.toThrow(ForbiddenException);
    expect(notes.create).not.toHaveBeenCalled();
  });

  it('sinaliza isCurrentTrainer para o aluno distinguir recados do personal atual e de anteriores', async () => {
    const notes = {
      listForUser: jest.fn().mockResolvedValue([
        { id: 'n2', trainerLinkId: 'link-b', text: 'Novo' },
        { id: 'n1', trainerLinkId: 'link-a', text: 'Antigo' },
      ]),
      countUnread: jest.fn().mockResolvedValue(1),
    } as unknown as NoteRepository;
    const trainerAccess = {
      getActiveLinkForTrainee: jest.fn().mockResolvedValue({ id: 'link-b' }),
    } as unknown as TrainerAccessService;

    const useCase = new ListMyNotesUseCase(notes, trainerAccess);
    const res = await useCase.execute('u-aluna');

    expect(res.unread).toBe(1);
    expect(res.items[0].isCurrentTrainer).toBe(true);
    expect(res.items[1].isCurrentTrainer).toBe(false);
  });

  it('envia recado em massa para todos os alunos vinculados com trainerLinkId individual e bloqueia aluno de outro personal', async () => {
    const notes = {
      create: jest.fn().mockResolvedValue({ id: 'n-ok' }),
    } as unknown as jest.Mocked<NoteRepository>;
    const push = {
      notifyUsers: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<PushService>;
    const trainerAccess = {
      getActiveLinks: jest.fn().mockResolvedValue([
        { id: 'link-1', traineeId: 'aluno-1' },
        { id: 'link-2', traineeId: 'aluno-2' },
      ]),
    } as unknown as jest.Mocked<TrainerAccessService>;

    const broadcast = new BroadcastNoteUseCase(notes, push, trainerAccess);

    // Envio para toda a carteira ativa
    const allRes = await broadcast.execute('personal-a', {
      text: '  Academia fecha sábado às 14h  ',
    });
    expect(allRes).toEqual({
      sentCount: 2,
      recipientIds: ['aluno-1', 'aluno-2'],
    });
    expect(notes.create).toHaveBeenCalledWith({
      fromId: 'personal-a',
      toId: 'aluno-1',
      text: 'Academia fecha sábado às 14h',
      trainerLinkId: 'link-1',
    });
    expect(notes.create).toHaveBeenCalledWith({
      fromId: 'personal-a',
      toId: 'aluno-2',
      text: 'Academia fecha sábado às 14h',
      trainerLinkId: 'link-2',
    });
    expect(push.notifyUsers).toHaveBeenCalledWith(
      ['aluno-1', 'aluno-2'],
      expect.objectContaining({ url: '/treino/recados' }),
    );

    // Tentativa de incluir aluno de outro personal -> rejeita tudo sem criar notas
    notes.create.mockClear();
    await expect(
      broadcast.execute('personal-a', {
        text: 'Oi',
        toIds: ['aluno-1', 'aluno-de-outro-personal'],
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(notes.create).not.toHaveBeenCalled();

    // Personal sem alunos vinculados -> BadRequest
    trainerAccess.getActiveLinks.mockResolvedValueOnce([]);
    await expect(
      broadcast.execute('personal-sem-alunos', { text: 'Aviso' }),
    ).rejects.toThrow(BadRequestException);
  });
});
