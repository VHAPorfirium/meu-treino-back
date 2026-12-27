import { BodyMeasurement, TraineeProfile } from '@prisma/client';
import type { MeasurementValue } from './body-measurement';
import type { LoadRecord } from './load-progress';

export const EVOLUTION_REPOSITORY = Symbol('EVOLUTION_REPOSITORY');

export type ProfileChanges = Partial<
  Pick<TraineeProfile, 'goal' | 'goalDetails' | 'heightInCentimeters' | 'targetWeight'>
>;

export interface EvolutionRepository {
  /** Dia local de cada treino concluído, desde o primeiro. */
  listCompletedDayKeys(traineeId: string): Promise<string[]>;
  listLoadRecords(traineeId: string, sinceDayKey: string): Promise<LoadRecord[]>;
  findProfile(traineeId: string): Promise<TraineeProfile | null>;
  saveProfile(traineeId: string, changes: ProfileChanges): Promise<void>;
  /** Da mais antiga para a mais nova. */
  listMeasurements(traineeId: string): Promise<BodyMeasurement[]>;
  findMeasurement(measurementId: string): Promise<BodyMeasurement | null>;
  /** Grava ou corrige as medidas de um dia. */
  saveMeasurements(input: {
    traineeId: string;
    recordedById: string;
    dayKey: string;
    values: MeasurementValue[];
  }): Promise<void>;
  deleteMeasurement(measurementId: string): Promise<void>;
}
