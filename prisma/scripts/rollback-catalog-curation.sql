-- Rollback da curadoria do catálogo (2026.12.26-demanda3)
-- Restaura todos os duplicados arquivados para visibilidade ativa no catálogo.
-- Após rodar este SQL, execute `npm run seed:traducoes` se desejar recalcular os nomes automáticos.

UPDATE "Exercise"
SET "archivedAt" = NULL
WHERE "createdById" IS NULL
  AND "externalId" IN ('0077', '0079', '2800', '1371', '0097', '0119', '0121', '0125', '0060', '0287', '1731', '1657', '2136', '0304', '0309', '0312', '0317', '0342', '0360', '0395', '1680', '0382', '1288', '0434', '1628', '3698', '0497', '0513', '0576', '1439', '1479', '1614', '3760', '0869', '2318', '2736', '1307', '0656', '0658', '1766', '1394', '2801', '2371', '1461', '1462', '1765', '1464', '1463', '0316');
