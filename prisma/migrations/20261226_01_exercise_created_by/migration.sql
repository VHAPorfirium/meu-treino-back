-- Exercícios próprios criados por personais (`createdById = NULL` mantém catálogo global).
-- Idempotente para bancos já populados em produção.

ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "createdById" TEXT;

CREATE INDEX IF NOT EXISTS "Exercise_createdById_idx" ON "Exercise"("createdById");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Exercise_createdById_fkey'
  ) THEN
    ALTER TABLE "Exercise"
      ADD CONSTRAINT "Exercise_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
