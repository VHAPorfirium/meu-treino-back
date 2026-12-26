-- Exercícios próprios: vídeo do exercício e troca de exercício que preserva o histórico.
-- Só acrescenta colunas opcionais; nenhum dado existente muda.

ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "videoUrl" TEXT;

-- Preenchida quando o personal troca o exercício do treino: as sessões já feitas
-- continuam mostrando o exercício que estava lá naquele dia.
ALTER TABLE "WorkoutExerciseLog" ADD COLUMN IF NOT EXISTS "prescribedExerciseId" TEXT;

DO $$ BEGIN
  ALTER TABLE "WorkoutExerciseLog"
    ADD CONSTRAINT "WorkoutExerciseLog_prescribedExerciseId_fkey"
    FOREIGN KEY ("prescribedExerciseId") REFERENCES "Exercise"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
