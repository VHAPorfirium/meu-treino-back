-- Curadoria versionada do catálogo (2026.12.26-demanda3)
-- Idempotente e reversível via prisma/scripts/rollback-catalog-curation.sql
-- Preserva muscleGroupId, equipment e exercícios próprios (createdById IS NOT NULL).

ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Exercise_archivedAt_idx" ON "Exercise"("archivedAt");

-- 1. Arquiva 49 duplicados evidentes sem quebrar vínculos históricos
UPDATE "Exercise"
SET "archivedAt" = COALESCE("archivedAt", CURRENT_TIMESTAMP)
WHERE "createdById" IS NULL
  AND "externalId" IN ('0077', '0079', '2800', '1371', '0097', '0119', '0121', '0125', '0060', '0287', '1731', '1657', '2136', '0304', '0309', '0312', '0317', '0342', '0360', '0395', '1680', '0382', '1288', '0434', '1628', '3698', '0497', '0513', '0576', '1439', '1479', '1614', '3760', '0869', '2318', '2736', '1307', '0656', '0658', '1766', '1394', '2801', '2371', '1461', '1462', '1765', '1464', '1463', '0316');

-- 2. Corrige nomes com tradução automática ruim ou mojibake preservando grupo muscular e equipamento
UPDATE "Exercise" SET "namePt" = 'Levantamento terra stiff com elástico' WHERE "createdById" IS NULL AND "externalId" = '1009';
UPDATE "Exercise" SET "namePt" = 'Levantamento terra pernas estendidas com elástico' WHERE "createdById" IS NULL AND "externalId" = '1010';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento com rotação com elástico' WHERE "createdById" IS NULL AND "externalId" = '1012';
UPDATE "Exercise" SET "namePt" = 'Remada sentada com corda na polia' WHERE "createdById" IS NULL AND "externalId" = '1323';
UPDATE "Exercise" SET "namePt" = 'Extensão lombar na bola suíça (mãos na cabeça)' WHERE "createdById" IS NULL AND "externalId" = '1334';
UPDATE "Exercise" SET "namePt" = 'Alongamento lombar na bola suíça' WHERE "createdById" IS NULL AND "externalId" = '1341';
UPDATE "Exercise" SET "namePt" = 'Aterrissagem unilateral do caixote' WHERE "createdById" IS NULL AND "externalId" = '1374';
UPDATE "Exercise" SET "namePt" = 'Panturrilha sentado no leg press' WHERE "createdById" IS NULL AND "externalId" = '1385';
UPDATE "Exercise" SET "namePt" = 'Flexão de joelho unilateral na bola suíça' WHERE "createdById" IS NULL AND "externalId" = '1417';
UPDATE "Exercise" SET "namePt" = 'Alongamento de quadríceps em quatro apoios' WHERE "createdById" IS NULL AND "externalId" = '1512';
UPDATE "Exercise" SET "namePt" = 'Rosca scott pegada martelo na máquina' WHERE "createdById" IS NULL AND "externalId" = '1615';
UPDATE "Exercise" SET "namePt" = 'Rosca scott pegada martelo com corda na polia' WHERE "createdById" IS NULL AND "externalId" = '1639';
UPDATE "Exercise" SET "namePt" = 'Rosca scott unilateral pegada martelo na polia' WHERE "createdById" IS NULL AND "externalId" = '1640';
UPDATE "Exercise" SET "namePt" = 'Afundo com rosca bíceps com halteres' WHERE "createdById" IS NULL AND "externalId" = '1651';
UPDATE "Exercise" SET "namePt" = 'Rosca bíceps em equilíbrio unilateral com halteres' WHERE "createdById" IS NULL AND "externalId" = '1653';
UPDATE "Exercise" SET "namePt" = 'Remada com agachamento e corda na polia' WHERE "createdById" IS NULL AND "externalId" = '1717';
UPDATE "Exercise" SET "namePt" = 'Tríceps acima da cabeça na polia alta' WHERE "createdById" IS NULL AND "externalId" = '1722';
UPDATE "Exercise" SET "namePt" = 'Tríceps corda acima da cabeça na polia alta' WHERE "createdById" IS NULL AND "externalId" = '1724';
UPDATE "Exercise" SET "namePt" = 'Tríceps coice em equilíbrio unilateral com halteres' WHERE "createdById" IS NULL AND "externalId" = '1742';
UPDATE "Exercise" SET "namePt" = 'Panturrilha na máquina articulada' WHERE "createdById" IS NULL AND "externalId" = '2289';
UPDATE "Exercise" SET "namePt" = 'Abdominal completo na bola suíça' WHERE "createdById" IS NULL AND "externalId" = '2297';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento Scott com halteres' WHERE "createdById" IS NULL AND "externalId" = '2397';
UPDATE "Exercise" SET "namePt" = 'Rosca direta com barra W (arm blaster)' WHERE "createdById" IS NULL AND "externalId" = '2404';
UPDATE "Exercise" SET "namePt" = 'Supino pegada fechada com barra W' WHERE "createdById" IS NULL AND "externalId" = '2432';
UPDATE "Exercise" SET "namePt" = 'Rosca direta em pé pegada aberta com barra W' WHERE "createdById" IS NULL AND "externalId" = '2741';
UPDATE "Exercise" SET "namePt" = 'Abdominal curto' WHERE "createdById" IS NULL AND "externalId" = '3016';
UPDATE "Exercise" SET "namePt" = 'Meio abdominal' WHERE "createdById" IS NULL AND "externalId" = '3202';
UPDATE "Exercise" SET "namePt" = 'Toque nos pés alternado' WHERE "createdById" IS NULL AND "externalId" = '3213';
UPDATE "Exercise" SET "namePt" = 'Toque circular nos pés' WHERE "createdById" IS NULL AND "externalId" = '3214';
UPDATE "Exercise" SET "namePt" = 'Salto alternado' WHERE "createdById" IS NULL AND "externalId" = '3220';
UPDATE "Exercise" SET "namePt" = 'Polichinelo com salto' WHERE "createdById" IS NULL AND "externalId" = '3224';
UPDATE "Exercise" SET "namePt" = 'Flexão nórdica assistida na polia' WHERE "createdById" IS NULL AND "externalId" = '3235';
UPDATE "Exercise" SET "namePt" = 'Prancha ajoelhada com toque no ombro' WHERE "createdById" IS NULL AND "externalId" = '3239';
UPDATE "Exercise" SET "namePt" = 'Panturrilha na parede com bola entre os joelhos' WHERE "createdById" IS NULL AND "externalId" = '3240';
UPDATE "Exercise" SET "namePt" = 'Panturrilha na parede com bola entre os tornozelos' WHERE "createdById" IS NULL AND "externalId" = '3241';
UPDATE "Exercise" SET "namePt" = 'Elevação escapular na barra' WHERE "createdById" IS NULL AND "externalId" = '3292';
UPDATE "Exercise" SET "namePt" = 'Abdominal com toque nos joelhos' WHERE "createdById" IS NULL AND "externalId" = '3640';
UPDATE "Exercise" SET "namePt" = 'Abdominal com braços cruzados no peito' WHERE "createdById" IS NULL AND "externalId" = '3679';
UPDATE "Exercise" SET "namePt" = 'Abdominal parcial (3/4)' WHERE "createdById" IS NULL AND "externalId" = '0001';
UPDATE "Exercise" SET "namePt" = 'Abdominal completo' WHERE "createdById" IS NULL AND "externalId" = '0735';
UPDATE "Exercise" SET "namePt" = 'Abdominal supra no chão' WHERE "createdById" IS NULL AND "externalId" = '0274';
UPDATE "Exercise" SET "namePt" = 'Abdominal supra declinado' WHERE "createdById" IS NULL AND "externalId" = '0277';
UPDATE "Exercise" SET "namePt" = 'Abdominal completo declinado' WHERE "createdById" IS NULL AND "externalId" = '0282';
UPDATE "Exercise" SET "namePt" = 'Abdominal cruzado' WHERE "createdById" IS NULL AND "externalId" = '0262';
UPDATE "Exercise" SET "namePt" = 'Abdominal na bola suíça (braços estendidos)' WHERE "createdById" IS NULL AND "externalId" = '0272';
UPDATE "Exercise" SET "namePt" = 'Abdominal completo com joelhos flexionados' WHERE "createdById" IS NULL AND "externalId" = '0456';
UPDATE "Exercise" SET "namePt" = 'Abdominal completo com braços estendidos' WHERE "createdById" IS NULL AND "externalId" = '0457';
UPDATE "Exercise" SET "namePt" = 'Abdominal com desenvolvimento com barra' WHERE "createdById" IS NULL AND "externalId" = '0071';
UPDATE "Exercise" SET "namePt" = 'Abdominal canivete com elástico' WHERE "createdById" IS NULL AND "externalId" = '0981';
UPDATE "Exercise" SET "namePt" = 'Abdominal em pé com corda na polia' WHERE "createdById" IS NULL AND "externalId" = '0874';
UPDATE "Exercise" SET "namePt" = 'Abdominal elevação de quadril' WHERE "createdById" IS NULL AND "externalId" = '0138';
UPDATE "Exercise" SET "namePt" = 'Roda abdominal' WHERE "createdById" IS NULL AND "externalId" = '0857';
UPDATE "Exercise" SET "namePt" = 'Roda abdominal em pé' WHERE "createdById" IS NULL AND "externalId" = '0796';
UPDATE "Exercise" SET "namePt" = 'Roda abdominal em pé com barra' WHERE "createdById" IS NULL AND "externalId" = '0103';
UPDATE "Exercise" SET "namePt" = 'Barra fixa assistida na máquina' WHERE "createdById" IS NULL AND "externalId" = '0017';
UPDATE "Exercise" SET "namePt" = 'Barra fixa assistida com elástico' WHERE "createdById" IS NULL AND "externalId" = '0970';
UPDATE "Exercise" SET "namePt" = 'Flexão nórdica autoassistida' WHERE "createdById" IS NULL AND "externalId" = '0697';
UPDATE "Exercise" SET "namePt" = 'Tríceps na polia' WHERE "createdById" IS NULL AND "externalId" = '0201';
UPDATE "Exercise" SET "namePt" = 'Tríceps na polia com barra V' WHERE "createdById" IS NULL AND "externalId" = '0241';
UPDATE "Exercise" SET "namePt" = 'Tríceps corda na polia' WHERE "createdById" IS NULL AND "externalId" = '0200';
UPDATE "Exercise" SET "namePt" = 'Tríceps francês com corda na polia' WHERE "createdById" IS NULL AND "externalId" = '0194';
UPDATE "Exercise" SET "namePt" = 'Tríceps concentrado na polia' WHERE "createdById" IS NULL AND "externalId" = '0152';
UPDATE "Exercise" SET "namePt" = 'Remada sentada na polia' WHERE "createdById" IS NULL AND "externalId" = '0861';
UPDATE "Exercise" SET "namePt" = 'Pulldown braço estendido na polia' WHERE "createdById" IS NULL AND "externalId" = '0238';
UPDATE "Exercise" SET "namePt" = 'Pulldown braço estendido com corda na polia' WHERE "createdById" IS NULL AND "externalId" = '0237';
UPDATE "Exercise" SET "namePt" = 'Puxada alta com corda na polia' WHERE "createdById" IS NULL AND "externalId" = '0177';
UPDATE "Exercise" SET "namePt" = 'Pullover deitado com corda na polia' WHERE "createdById" IS NULL AND "externalId" = '0184';
UPDATE "Exercise" SET "namePt" = 'Remada posterior de ombro na polia' WHERE "createdById" IS NULL AND "externalId" = '0202';
UPDATE "Exercise" SET "namePt" = 'Panturrilha unilateral com halter' WHERE "createdById" IS NULL AND "externalId" = '0409';
UPDATE "Exercise" SET "namePt" = 'Panturrilha unilateral apoiado no halter' WHERE "createdById" IS NULL AND "externalId" = '0727';
UPDATE "Exercise" SET "namePt" = 'Panturrilha no leg press 45°', "name" = 'sled 45° calf press' WHERE "createdById" IS NULL AND "externalId" = '0738';
UPDATE "Exercise" SET "namePt" = 'Leg press 45°', "name" = 'sled 45° leg press' WHERE "createdById" IS NULL AND "externalId" = '0739';
UPDATE "Exercise" SET "namePt" = 'Leg press 45° pés afastados', "name" = 'sled 45° leg wide press' WHERE "createdById" IS NULL AND "externalId" = '0740';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento Bradford sentado com barra' WHERE "createdById" IS NULL AND "externalId" = '0087';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento sentado com barra' WHERE "createdById" IS NULL AND "externalId" = '0091';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento lateral alternado com halteres' WHERE "createdById" IS NULL AND "externalId" = '0286';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento sentado no banco com halteres' WHERE "createdById" IS NULL AND "externalId" = '0290';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento sentado alternado com halteres' WHERE "createdById" IS NULL AND "externalId" = '0388';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento alternado em pé com halteres' WHERE "createdById" IS NULL AND "externalId" = '0414';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento unilateral em pé pegada neutra com halter' WHERE "createdById" IS NULL AND "externalId" = '0424';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento em pé com halteres' WHERE "createdById" IS NULL AND "externalId" = '0426';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento em pé pegada neutra com halteres' WHERE "createdById" IS NULL AND "externalId" = '0427';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento alternado com kettlebell' WHERE "createdById" IS NULL AND "externalId" = '0520';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento inclinado com kettlebell' WHERE "createdById" IS NULL AND "externalId" = '0524';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento sentado com kettlebell' WHERE "createdById" IS NULL AND "externalId" = '0546';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento por trás no Smith' WHERE "createdById" IS NULL AND "externalId" = '0747';
UPDATE "Exercise" SET "namePt" = 'Desenvolvimento em pé por trás com barra' WHERE "createdById" IS NULL AND "externalId" = '0788';
UPDATE "Exercise" SET "namePt" = 'Elevação lateral com rotação externa com halteres' WHERE "createdById" IS NULL AND "externalId" = '0311';
UPDATE "Exercise" SET "namePt" = 'Elevação frontal estilo esqui com barra' WHERE "createdById" IS NULL AND "externalId" = '0100';
UPDATE "Exercise" SET "namePt" = 'Agachamento com salto' WHERE "createdById" IS NULL AND "externalId" = '0514';
UPDATE "Exercise" SET "namePt" = 'Agachamento com salto com barra' WHERE "createdById" IS NULL AND "externalId" = '0053';
UPDATE "Exercise" SET "namePt" = 'Rotação landmine 180°' WHERE "createdById" IS NULL AND "externalId" = '0562';
UPDATE "Exercise" SET "namePt" = 'Barra fixa lateral alternada' WHERE "createdById" IS NULL AND "externalId" = '0720';
