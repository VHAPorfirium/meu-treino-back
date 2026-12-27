import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { Roles } from '../../shared/auth/roles.decorator';
import { CurrentUser } from '../../shared/auth/current-user.decorator';
import { AuthUser } from '../../shared/auth/jwt-payload';
import { ReceiveFile } from '../../shared/storage/receive-file.interceptor';
import { sendStoredFile } from '../../shared/storage/send-stored-file';
import type { ReceivedFile } from '../../shared/storage/upload-receiver.service';
import { CreatePhotoDto } from './application/dto/progress-photo.dto';
import {
  CreatePhotoUseCase,
  DeletePhotoUseCase,
  ListPhotosUseCase,
  OpenPhotoFileUseCase,
} from './application/use-cases/progress-photos.use-cases';

@Controller('progress-photos')
export class ProgressPhotosController {
  constructor(
    private readonly create: CreatePhotoUseCase,
    private readonly list: ListPhotosUseCase,
    private readonly openFile: OpenPhotoFileUseCase,
    private readonly remove: DeletePhotoUseCase,
  ) {}

  // POST /api/progress-photos  formulário { file, note?, takenAt? }  (TRAINEE)
  @Roles(Role.TRAINEE)
  @Post()
  @UseInterceptors(ReceiveFile('photo'))
  send(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePhotoDto,
    @UploadedFile() file?: ReceivedFile,
  ) {
    return this.create.execute(user.userId, dto, file);
  }

  // GET /api/progress-photos  (TRAINEE) — todas as minhas fotos
  @Roles(Role.TRAINEE)
  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.list.execute(user.userId);
  }

  // GET /api/progress-photos/user/:userId  (PERSONAL) — apenas fotos do vínculo ACTIVE atual
  @Roles(Role.PERSONAL)
  @Get('user/:userId')
  ofUser(@CurrentUser() trainer: AuthUser, @Param('userId') userId: string) {
    return this.list.executeForTrainer(trainer.userId, userId);
  }

  // GET /api/progress-photos/:id/file — a imagem; 404 para quem não pode ver
  @Roles(Role.TRAINEE, Role.PERSONAL)
  @SkipThrottle() // uma tela abre dezenas de fotos de uma vez
  @Get(':id/file')
  async file(
    @CurrentUser() viewer: AuthUser,
    @Param('id') photoId: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const file = await this.openFile.execute(photoId, viewer);
    // `no-cache` guarda, mas pergunta à API antes de mostrar: vínculo encerrado, foto fechada
    await sendStoredFile(request, response, file, 'private, no-cache');
  }

  // DELETE /api/progress-photos/:id  (TRAINEE) — apaga a própria foto
  @Roles(Role.TRAINEE)
  @Delete(':id')
  delete(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.remove.execute(user.userId, id);
  }
}
