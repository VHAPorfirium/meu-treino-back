import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../../shared/auth/roles.decorator';
import { CurrentUser } from '../../shared/auth/current-user.decorator';
import { AuthUser } from '../../shared/auth/jwt-payload';
import { RescheduleWorkoutDto } from './application/dto/reschedule-workout.dto';
import { ListRescheduleOptionsUseCase } from './application/use-cases/list-reschedule-options.use-case';
import { ListReschedulesUseCase } from './application/use-cases/list-reschedules.use-case';
import { RescheduleWorkoutUseCase } from './application/use-cases/reschedule-workout.use-case';
import { UndoRescheduleUseCase } from './application/use-cases/undo-reschedule.use-case';

@Controller('workout-reschedules')
export class WorkoutReschedulesController {
  constructor(
    private readonly listReschedules: ListReschedulesUseCase,
    private readonly listOptions: ListRescheduleOptionsUseCase,
    private readonly rescheduleWorkout: RescheduleWorkoutUseCase,
    private readonly undoReschedule: UndoRescheduleUseCase,
  ) {}

  // GET /api/workout-reschedules  (TRAINEE) — as próprias, recentes e futuras
  @Roles(Role.TRAINEE)
  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.listReschedules.listOwn(user.userId);
  }

  // GET /api/workout-reschedules/options/:workoutId  (TRAINEE) — para quais dias dá para mudar
  @Roles(Role.TRAINEE)
  @Get('options/:workoutId')
  options(@CurrentUser() user: AuthUser, @Param('workoutId') workoutId: string) {
    return this.listOptions.execute(user.userId, workoutId);
  }

  // GET /api/workout-reschedules/trainee/:traineeId  (PERSONAL) — só aluno com vínculo ativo
  @Roles(Role.PERSONAL)
  @Get('trainee/:traineeId')
  ofTrainee(@CurrentUser() trainer: AuthUser, @Param('traineeId') traineeId: string) {
    return this.listReschedules.listOfTrainee(trainer.userId, traineeId);
  }

  // POST /api/workout-reschedules { workoutId, originalDayKey, scheduledDayKey }  (TRAINEE)
  @Roles(Role.TRAINEE)
  @Post()
  reschedule(@CurrentUser() user: AuthUser, @Body() dto: RescheduleWorkoutDto) {
    return this.rescheduleWorkout.execute(user.userId, dto);
  }

  // DELETE /api/workout-reschedules/:id  (TRAINEE) — volta para o dia da rotina
  @Roles(Role.TRAINEE)
  @Delete(':id')
  undo(@CurrentUser() user: AuthUser, @Param('id') rescheduleId: string) {
    return this.undoReschedule.execute(user.userId, rescheduleId);
  }
}
