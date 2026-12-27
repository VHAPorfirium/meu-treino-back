import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../shared/auth/current-user.decorator';
import { AuthUser } from '../../shared/auth/jwt-payload';
import { Roles } from '../../shared/auth/roles.decorator';
import { ReceiveFile } from '../../shared/storage/receive-file.interceptor';
import { sendStoredFile } from '../../shared/storage/send-stored-file';
import type { ReceivedFile } from '../../shared/storage/upload-receiver.service';
import { CreateExerciseDto } from './application/dto/create-exercise.dto';
import { ListExercisesQuery } from './application/dto/list-exercises.query';
import { SimilarExercisesQuery } from './application/dto/similar-exercises.query';
import { ExerciseMediaService } from './application/exercise-media.service';
import {
  DeleteOwnExerciseUseCase,
  ListOwnExerciseWorkoutsUseCase,
  UpdateOwnExerciseUseCase,
} from './application/use-cases/own-exercise.use-cases';
import { SuggestSimilarExercisesUseCase } from './application/use-cases/suggest-similar-exercises.use-case';
import { CreateExerciseUseCase } from './application/use-cases/create-exercise.use-case';
import {
  ListEquipmentUseCase,
  ListExercisesUseCase,
} from './application/use-cases/list-exercises.use-case';
import { GetAlternativesUseCase } from './application/use-cases/get-alternatives.use-case';
import { GetExerciseUseCase } from './application/use-cases/get-exercise.use-case';
import {
  AddFavoriteExerciseUseCase,
  ListFavoriteExercisesUseCase,
  RemoveFavoriteExerciseUseCase,
} from './application/use-cases/favorite-exercises.use-cases';

@Controller('exercises')
export class ExercisesController {
  constructor(
    private readonly listExercises: ListExercisesUseCase,
    private readonly listEquipment: ListEquipmentUseCase,
    private readonly createExercise: CreateExerciseUseCase,
    private readonly getAlternatives: GetAlternativesUseCase,
    private readonly getExercise: GetExerciseUseCase,
    private readonly listFavoriteExercises: ListFavoriteExercisesUseCase,
    private readonly addFavoriteExercise: AddFavoriteExerciseUseCase,
    private readonly removeFavoriteExercise: RemoveFavoriteExerciseUseCase,
    private readonly suggestSimilarExercises: SuggestSimilarExercisesUseCase,
    private readonly updateOwnExercise: UpdateOwnExerciseUseCase,
    private readonly listOwnExerciseWorkouts: ListOwnExerciseWorkoutsUseCase,
    private readonly deleteOwnExercise: DeleteOwnExerciseUseCase,
    private readonly exerciseMedia: ExerciseMediaService,
  ) {}

  // GET /api/exercises?muscleGroup=&equipment=&search=&onlyOwn=&page=&pageSize=
  // Resposta: { items, total, page, pageSize, totalPages, hasPrev, hasNext }
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListExercisesQuery) {
    return this.listExercises.execute(query, user);
  }

  // GET /api/exercises/similar?name=supino — já existe no catálogo? (antes de /:id)
  @Roles(Role.PERSONAL, Role.ADMIN)
  @Get('similar')
  similar(@Query() { name }: SimilarExercisesQuery) {
    return this.suggestSimilarExercises.execute(name);
  }

  // POST /api/exercises/media  formulário { file } → { path }, que vai em photoPath ou videoPath
  @Roles(Role.PERSONAL)
  @Post('media')
  @UseInterceptors(ReceiveFile('video'))
  sendMedia(@CurrentUser() trainer: AuthUser, @UploadedFile() file?: ReceivedFile) {
    return this.exerciseMedia.receive(trainer.userId, file);
  }

  // GET /api/exercises/media/:trainerId/:fileName — qualquer pessoa logada
  @SkipThrottle() // uma tela abre dezenas de miniaturas, e o vídeo vem em pedaços
  @Get('media/:trainerId/:fileName')
  async openMedia(
    @Param('trainerId') trainerId: string,
    @Param('fileName') fileName: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const file = await this.exerciseMedia.open(trainerId, fileName);
    // trocar a mídia gera outro nome: este endereço nunca muda de conteúdo
    await sendStoredFile(request, response, file, 'private, max-age=31536000, immutable');
  }

  // PUT /api/exercises/:id — só o personal que criou
  @Roles(Role.PERSONAL)
  @Put(':id')
  update(
    @CurrentUser() trainer: AuthUser,
    @Param('id') exerciseId: string,
    @Body() dto: CreateExerciseDto,
  ) {
    return this.updateOwnExercise.execute(exerciseId, dto, trainer.userId);
  }

  // DELETE /api/exercises/:id — só o personal que criou; 409 se estiver em algum treino dele
  @Roles(Role.PERSONAL)
  @Delete(':id')
  remove(@CurrentUser() trainer: AuthUser, @Param('id') exerciseId: string) {
    return this.deleteOwnExercise.execute(exerciseId, trainer.userId);
  }

  // GET /api/exercises/:id/workouts — treinos do personal que usam o exercício próprio
  @Roles(Role.PERSONAL)
  @Get(':id/workouts')
  workoutsUsing(@CurrentUser() trainer: AuthUser, @Param('id') exerciseId: string) {
    return this.listOwnExerciseWorkouts.execute(exerciseId, trainer.userId);
  }

  // POST /api/exercises { name, muscleGroupId, target, equipment?, instructions?, photoPath?, videoPath? }  (PERSONAL | ADMIN)
  @Roles(Role.PERSONAL, Role.ADMIN)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateExerciseDto) {
    return this.createExercise.execute(dto, user);
  }

  // GET /api/exercises/equipment — precisa vir ANTES de /:id, senão "equipment" cai como id
  @Get('equipment')
  equipment(@CurrentUser() user: AuthUser) {
    return this.listEquipment.execute(user);
  }

  // GET /api/exercises/favorites — favoritos do usuário logado (antes de /:id)
  @Get('favorites')
  favorites(@CurrentUser() user: AuthUser) {
    return this.listFavoriteExercises.execute(user.userId);
  }

  // PUT /api/exercises/:id/favorite — marca com estrela (idempotente)
  @Put(':id/favorite')
  favorite(@CurrentUser() user: AuthUser, @Param('id') exerciseId: string) {
    return this.addFavoriteExercise.execute(user.userId, exerciseId, user.role);
  }

  // DELETE /api/exercises/:id/favorite — tira a estrela (idempotente)
  @Delete(':id/favorite')
  unfavorite(@CurrentUser() user: AuthUser, @Param('id') exerciseId: string) {
    return this.removeFavoriteExercise.execute(user.userId, exerciseId);
  }

  // GET /api/exercises/:id/alternatives  — coração do produto
  @Get(':id/alternatives')
  alternatives(@Param('id') id: string) {
    return this.getAlternatives.execute(id);
  }

  // GET /api/exercises/:id
  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.getExercise.execute(id, user);
  }
}
