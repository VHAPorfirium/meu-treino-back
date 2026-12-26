-- Demanda 4: adiciona status intermediário IN_PROGRESS ao enum ExerciseStatus
-- para registrar séries parciais (ex.: 1/3) sem marcar o exercício como DONE.

ALTER TYPE "ExerciseStatus" ADD VALUE IF NOT EXISTS 'IN_PROGRESS';
