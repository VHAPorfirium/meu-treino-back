-- Remarcar treino de dia: move UMA ocorrência, sem mexer na rotina semanal.
-- Só acrescenta tabela e coluna opcional; nenhum dado existente muda.

ALTER TABLE "WorkoutLog" ADD COLUMN IF NOT EXISTS "rescheduledFromDayKey" TEXT;

CREATE TABLE IF NOT EXISTS "WorkoutReschedule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workoutId" TEXT NOT NULL,
    "originalDayKey" TEXT NOT NULL,
    "scheduledDayKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkoutReschedule_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WorkoutReschedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkoutReschedule_workoutId_fkey" FOREIGN KEY ("workoutId") REFERENCES "Workout"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "WorkoutReschedule_userId_workoutId_originalDayKey_key" ON "WorkoutReschedule"("userId", "workoutId", "originalDayKey");
CREATE UNIQUE INDEX IF NOT EXISTS "WorkoutReschedule_userId_workoutId_scheduledDayKey_key" ON "WorkoutReschedule"("userId", "workoutId", "scheduledDayKey");
CREATE INDEX IF NOT EXISTS "WorkoutReschedule_userId_scheduledDayKey_idx" ON "WorkoutReschedule"("userId", "scheduledDayKey");
