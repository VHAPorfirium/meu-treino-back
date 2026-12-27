import { Injectable } from '@nestjs/common';
import { BodyMeasurement, ExerciseStatus, TraineeProfile } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { EvolutionRepository, ProfileChanges } from '../domain/evolution.repository';
import { LoadRecord } from '../domain/load-progress';

const EXERCISE_SELECT = { select: { id: true, name: true, namePt: true } };

@Injectable()
export class PrismaEvolutionRepository implements EvolutionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listCompletedDayKeys(traineeId: string): Promise<string[]> {
    const sessions = await this.prisma.workoutLog.findMany({
      where: { userId: traineeId, completed: true },
      select: { dayKey: true },
    });
    return sessions.map(({ dayKey }) => dayKey);
  }

  async listLoadRecords(traineeId: string, sinceDayKey: string): Promise<LoadRecord[]> {
    const exerciseLogs = await this.prisma.workoutExerciseLog.findMany({
      where: {
        loadUsed: { gt: 0 },
        status: { not: ExerciseStatus.SKIPPED },
        workoutLog: { userId: traineeId, completed: true, dayKey: { gte: sinceDayKey } },
      },
      select: {
        loadUsed: true,
        actualExercise: EXERCISE_SELECT,
        prescribedExercise: EXERCISE_SELECT,
        workoutExercise: { select: { exercise: EXERCISE_SELECT } },
        workoutLog: { select: { dayKey: true } },
      },
    });
    return exerciseLogs.map((exerciseLog) => {
      // o que foi feito de verdade no dia (mesma ordem de `performedExerciseId`)
      const { id, name, namePt } =
        exerciseLog.actualExercise ??
        exerciseLog.prescribedExercise ??
        exerciseLog.workoutExercise.exercise;
      return {
        exerciseId: id,
        name,
        namePt,
        dayKey: exerciseLog.workoutLog.dayKey,
        load: exerciseLog.loadUsed as number,
      };
    });
  }

  findProfile(traineeId: string): Promise<TraineeProfile | null> {
    return this.prisma.traineeProfile.findUnique({ where: { userId: traineeId } });
  }

  async saveProfile(traineeId: string, changes: ProfileChanges): Promise<void> {
    await this.prisma.traineeProfile.upsert({
      where: { userId: traineeId },
      create: { userId: traineeId, ...changes },
      update: changes,
    });
  }

  listMeasurements(traineeId: string): Promise<BodyMeasurement[]> {
    return this.prisma.bodyMeasurement.findMany({
      where: { userId: traineeId },
      orderBy: { dayKey: 'asc' },
    });
  }

  findMeasurement(measurementId: string): Promise<BodyMeasurement | null> {
    return this.prisma.bodyMeasurement.findUnique({ where: { id: measurementId } });
  }

  async saveMeasurements({
    traineeId,
    recordedById,
    dayKey,
    values,
  }: Parameters<EvolutionRepository['saveMeasurements']>[0]): Promise<void> {
    await this.prisma.$transaction(
      values.map(({ type, value }) =>
        this.prisma.bodyMeasurement.upsert({
          where: { userId_type_dayKey: { userId: traineeId, type, dayKey } },
          create: { userId: traineeId, type, dayKey, value, recordedById },
          update: { value, recordedById },
        }),
      ),
    );
  }

  async deleteMeasurement(measurementId: string): Promise<void> {
    await this.prisma.bodyMeasurement.deleteMany({ where: { id: measurementId } });
  }
}
