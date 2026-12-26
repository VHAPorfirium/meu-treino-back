import { Injectable } from '@nestjs/common';
import { Exercise } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import {
  ExerciseWorkout,
  OwnExerciseChanges,
  OwnExerciseRepository,
} from '../domain/own-exercise.repository';

@Injectable()
export class PrismaOwnExerciseRepository implements OwnExerciseRepository {
  constructor(private readonly prisma: PrismaService) {}

  findOwn(exerciseId: string, trainerId: string): Promise<Exercise | null> {
    return this.prisma.exercise.findFirst({
      where: { id: exerciseId, createdById: trainerId, archivedAt: null },
    });
  }

  update(exerciseId: string, changes: OwnExerciseChanges): Promise<Exercise> {
    return this.prisma.exercise.update({ where: { id: exerciseId }, data: changes });
  }

  listWorkoutsUsing(exerciseId: string, trainerId: string): Promise<ExerciseWorkout[]> {
    return this.prisma.workout.findMany({
      where: { ownerTrainerId: trainerId, exercises: { some: { exerciseId } } },
      select: { id: true, name: true, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async isStillReferenced(exerciseId: string): Promise<boolean> {
    const [workoutExerciseCount, exerciseLogCount] = await Promise.all([
      this.prisma.workoutExercise.count({ where: { exerciseId } }),
      this.prisma.workoutExerciseLog.count({
        where: { OR: [{ actualExerciseId: exerciseId }, { prescribedExerciseId: exerciseId }] },
      }),
    ]);
    return workoutExerciseCount + exerciseLogCount > 0;
  }

  async archive(exerciseId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.favoriteExercise.deleteMany({ where: { exerciseId } }),
      this.prisma.exercise.update({ where: { id: exerciseId }, data: { archivedAt: new Date() } }),
    ]);
  }

  async delete(exerciseId: string): Promise<void> {
    await this.prisma.exercise.delete({ where: { id: exerciseId } });
  }
}
