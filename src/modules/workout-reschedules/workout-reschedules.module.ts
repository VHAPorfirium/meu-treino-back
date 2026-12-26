import { Module } from '@nestjs/common';
import { OccurrenceFinder } from './application/services/occurrence-finder.service';
import { RescheduledSessionService } from './application/services/rescheduled-session.service';
import { ListRescheduleOptionsUseCase } from './application/use-cases/list-reschedule-options.use-case';
import { ListReschedulesUseCase } from './application/use-cases/list-reschedules.use-case';
import { RescheduleWorkoutUseCase } from './application/use-cases/reschedule-workout.use-case';
import { UndoRescheduleUseCase } from './application/use-cases/undo-reschedule.use-case';
import { WORKOUT_RESCHEDULE_REPOSITORY } from './domain/workout-reschedule.repository';
import { PrismaWorkoutRescheduleRepository } from './infrastructure/prisma-workout-reschedule.repository';
import { WorkoutReschedulesController } from './workout-reschedules.controller';

@Module({
  controllers: [WorkoutReschedulesController],
  providers: [
    { provide: WORKOUT_RESCHEDULE_REPOSITORY, useClass: PrismaWorkoutRescheduleRepository },
    OccurrenceFinder,
    RescheduledSessionService,
    ListRescheduleOptionsUseCase,
    ListReschedulesUseCase,
    RescheduleWorkoutUseCase,
    UndoRescheduleUseCase,
  ],
  exports: [WORKOUT_RESCHEDULE_REPOSITORY, RescheduledSessionService],
})
export class WorkoutReschedulesModule {}
