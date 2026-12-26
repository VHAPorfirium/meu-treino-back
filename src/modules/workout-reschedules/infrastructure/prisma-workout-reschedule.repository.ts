import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { diaLocal } from '../../../shared/time/dia-local';
import { AssignedRoutineWorkout, Reschedule } from '../domain/reschedule-policy';
import { WorkoutRescheduleRepository } from '../domain/workout-reschedule.repository';

const RESCHEDULE_SELECT = {
  id: true,
  workoutId: true,
  originalDayKey: true,
  scheduledDayKey: true,
};

@Injectable()
export class PrismaWorkoutRescheduleRepository implements WorkoutRescheduleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listAssignedWorkouts(userId: string): Promise<AssignedRoutineWorkout[]> {
    const assignments = await this.prisma.workoutAssignment.findMany({
      where: { userId, workout: { active: true } },
      select: {
        assignedAt: true,
        workout: { select: { id: true, name: true, dayOfWeek: true } },
      },
    });
    return assignments.map(({ assignedAt, workout }) => ({
      ...workout,
      assignedDayKey: diaLocal(assignedAt),
    }));
  }

  listSince(userId: string, sinceDayKey: string): Promise<Reschedule[]> {
    return this.prisma.workoutReschedule.findMany({
      where: {
        userId,
        OR: [{ scheduledDayKey: { gte: sinceDayKey } }, { originalDayKey: { gte: sinceDayKey } }],
      },
      orderBy: { scheduledDayKey: 'asc' },
      select: RESCHEDULE_SELECT,
    });
  }

  async listSessionDayKeys(
    userId: string,
    workoutId: string,
    sinceDayKey: string,
  ): Promise<string[]> {
    const sessions = await this.prisma.workoutLog.findMany({
      where: { userId, workoutId, dayKey: { gte: sinceDayKey } },
      select: { dayKey: true },
    });
    return sessions.map(({ dayKey }) => dayKey);
  }

  findOwned(userId: string, rescheduleId: string): Promise<Reschedule | null> {
    return this.prisma.workoutReschedule.findFirst({
      where: { id: rescheduleId, userId },
      select: RESCHEDULE_SELECT,
    });
  }

  findByScheduledDay(
    userId: string,
    workoutId: string,
    scheduledDayKey: string,
  ): Promise<Reschedule | null> {
    return this.prisma.workoutReschedule.findUnique({
      where: { userId_workoutId_scheduledDayKey: { userId, workoutId, scheduledDayKey } },
      select: RESCHEDULE_SELECT,
    });
  }

  save(userId: string, reschedule: Omit<Reschedule, 'id'>): Promise<Reschedule> {
    const { workoutId, originalDayKey, scheduledDayKey } = reschedule;
    return this.prisma.workoutReschedule.upsert({
      where: { userId_workoutId_originalDayKey: { userId, workoutId, originalDayKey } },
      create: { userId, workoutId, originalDayKey, scheduledDayKey },
      update: { scheduledDayKey },
      select: RESCHEDULE_SELECT,
    });
  }

  async delete(rescheduleId: string): Promise<void> {
    await this.prisma.workoutReschedule.deleteMany({ where: { id: rescheduleId } });
  }

  async deleteByOriginalDay(
    userId: string,
    workoutId: string,
    originalDayKey: string,
  ): Promise<void> {
    await this.prisma.workoutReschedule.deleteMany({
      where: { userId, workoutId, originalDayKey },
    });
  }
}
