-- Evolução do aluno: resumo (objetivo, altura, peso desejado) e medidas corporais com histórico.
-- Só acrescenta tipos e tabelas; nenhum dado existente muda.

CREATE TYPE "TraineeGoal" AS ENUM ('LOSE_WEIGHT', 'GAIN_MUSCLE', 'GAIN_STRENGTH', 'CONDITIONING', 'HEALTH');
CREATE TYPE "BodyMeasurementType" AS ENUM ('WEIGHT', 'WAIST', 'HIP', 'CHEST', 'ARM', 'THIGH', 'CALF');

CREATE TABLE "TraineeProfile" (
    "userId" TEXT NOT NULL,
    "goal" "TraineeGoal",
    "goalDetails" TEXT,
    "heightInCentimeters" INTEGER,
    "targetWeight" DOUBLE PRECISION,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TraineeProfile_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "BodyMeasurement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "BodyMeasurementType" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "dayKey" TEXT NOT NULL,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BodyMeasurement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BodyMeasurement_userId_type_dayKey_key" ON "BodyMeasurement"("userId", "type", "dayKey");

ALTER TABLE "TraineeProfile" ADD CONSTRAINT "TraineeProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BodyMeasurement" ADD CONSTRAINT "BodyMeasurement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BodyMeasurement" ADD CONSTRAINT "BodyMeasurement_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
