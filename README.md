# meu-treino-back

API do app de treino — **NestJS + Prisma (Clean Architecture / DDD)**, PostgreSQL, Docker.

Parte do projeto descrito em `../SYSTEM_DESIGN.md`. 2 usuários (ADMIN + TRAINEE), auth por PIN.

---

## Stack
- NestJS 10 (Clean Architecture: `domain` / `application` / `infrastructure` por módulo)
- Prisma 5 + PostgreSQL
- Auth por PIN → JWT (argon2 no hash)
- Docker + docker-compose

## Estrutura
```
src/
  modules/{auth,users,exercises,muscle-groups,workouts,workout-logs,programs,progress-photos,evolution,notes,push,health}/
    domain/         # interfaces de repositório + tipos
    application/    # use-cases + DTOs
    infrastructure/ # implementação Prisma dos repositórios
    *.controller.ts *.module.ts
  shared/
    prisma/   # PrismaService + módulo global
    auth/     # JWT strategy, guards, decorators (@Roles, @Public, @CurrentUser)
    cache/    # CacheService em memória com single-flight e invalidação por usuário
    security/ # LoginThrottleService + audit logs estruturados (pino)
    storage/  # FileStorage (interface) + DiskFileStorage (volume da VPS), recebimento e entrega
    time/     # diaLocal() e utilitários de fuso (APP_TIMEZONE)
prisma/
  schema.prisma
  seed.ts                    # catálogo + tradução + alternativas + usuários
  translations.pt-BR.json    # cache de tradução (commitado)
Dockerfile  docker-compose.yml  .env.example
```

---

## Rodar local

### Opção A — tudo no Docker (recomendado)
```bash
cp .env.example .env         # ajuste os PINs e o JWT_SECRET
docker compose up --build    # sobe Postgres + API (migrations aplicadas no boot)
```
A API sobe em `http://localhost:3000/api`.

O **seed roda fora do container** (precisa do dataset em `../exercises-dataset`):
```bash
npm install
npm run seed                 # usa DATABASE_URL do .env apontando p/ localhost:5432
```

### Opção B — Node local + Postgres no Docker
```bash
cp .env.example .env
docker compose up -d db      # só o Postgres
npm install
npx prisma db push           # cria as tabelas (ou `prisma migrate dev` se quiser migrations versionadas)
npm run seed                 # popula catálogo + usuários
npm run start:dev            # API em watch mode
```

---

## Variáveis de ambiente (`.env`)

| Var | Descrição |
|---|---|
| `DATABASE_URL` | Postgres. Local: `postgresql://treino:treino@localhost:5432/meu_treino?schema=public`. |
| `DIRECT_URL` | Conexão direta (migrations). Igual à `DATABASE_URL`, a não ser que haja um pooler na frente do banco. |
| `JWT_SECRET` | Segredo do JWT. **Troque em produção.** |
| `JWT_EXPIRES_IN` | Validade do token (padrão `30d`). |
| `ADMIN_PIN` / `TRAINEE_PIN` | PINs de login (usados no seed p/ gerar o hash). |
| `PORT` | Porta da API (padrão 3000). |
| `CORS_ORIGIN` | Origem do frontend (Vercel em produção). |
| `APP_TIMEZONE` | Fuso local do app para virada do dia e métricas (padrão `America/Sao_Paulo`). |
| `DATASET_PATH` | Caminho do dataset clonado (padrão `../exercises-dataset`). |
| `TRANSLATION_PROVIDER` | `none` (mantém inglês) ou `libretranslate`. |
| `LIBRETRANSLATE_URL` / `LIBRETRANSLATE_API_KEY` | Endpoint LibreTranslate (se provider = libretranslate). |
| `FILES_DIRECTORY` / `DISK_ALERT_PERCENT` | Pasta das fotos e vídeos e o aviso de disco (ver [Arquivos](#arquivos-fotos-e-vídeos)). |

---

## Seed — detalhes

O `prisma/seed.ts`:
1. Lê `exercises.json` local (`DATASET_PATH`).
2. Cria os 10 `MuscleGroup` (body_parts) com `displayName` pt-BR.
3. Traduz as instruções (provider plugável, com cache em `translations.pt-BR.json`).
4. Aponta a mídia do catálogo para o GitHub do dataset.
5. Faz `upsert` dos exercícios (idempotente por `externalId`).
6. Gera `ExerciseAlternative` (mesmo `target`+`bodyPart`, equipamento diferente, até 6 por exercício → ~7.900 relações).
7. Cria os usuários ADMIN e TRAINEE com PIN via env.

> **MVP rápido:** deixe `TRANSLATION_PROVIDER=none` para rodar sem dependências externas (instruções em inglês, GIFs servidos do GitHub). Depois troque para `libretranslate` e rode o seed de novo (idempotente; a tradução fica cacheada).

---

## Sessões esquecidas

Ao subir e a cada 15 minutos, a API fecha as sessões abertas há mais de 6 horas ou de um dia anterior:
- com pelo menos um exercício marcado, conclui pela mesma regra do finalizar manual (inclusive programa/jornada);
- sem nenhuma marcação, descarta a sessão.

Cada fechamento gera uma linha no log: procure por `Sessão fechada automaticamente`.

---

## Arquivos (fotos e vídeos)

Foto de progresso, foto e vídeo de exercício próprio ficam no disco da VPS, no volume Docker
`arquivos_prod`, montado em `/data/arquivos` no container. Deploy e reinício não tocam nele.
**`docker compose down -v` apaga o volume, junto do banco: nunca use `-v` na VPS.**

| Pasta | O que é | Quem abre |
|---|---|---|
| `exercicios/<personal>/` | foto, vídeo e capa dos exercícios próprios | qualquer pessoa logada |
| `fotos-de-progresso/<aluno>/` | fotos de progresso | o próprio aluno e o personal do vínculo em que foram tiradas |
| `.recebendo/` | envio em andamento | ninguém |

- O tipo é conferido pelo conteúdo do arquivo: foto em JPG, PNG, WebP ou GIF, até 10 MB; vídeo em
  MP4, MOV ou WebM, até 30 MB. O nome é gerado pela API.
- Excluir o exercício, trocar a mídia ou excluir a foto apaga o arquivo. A cada 6 horas a API
  também apaga o que ficou mais de um dia sem nenhum registro no banco (envio abandonado). Se mais
  da metade dos arquivos parecer sem registro, ela não apaga nada e avisa no log.
- Para trocar o disco por outro lugar (S3, por exemplo), basta outra implementação de
  `FileStorage` (`src/shared/storage/file-storage.ts`), registrada no `StorageModule`.

### Quanto ocupa
No app, em `/admin`, aba **Saúde técnica**: arquivos, tamanho e disco usado. A partir de
`DISK_ALERT_PERCENT` (90 por padrão) aparece um aviso na Visão geral e no log da API. Em 95% a API
para de aceitar envio, porque o banco mora no mesmo disco. Pela linha de comando:
```bash
df -h /                                                                           # o disco
docker compose -f docker-compose.prod.yml exec api du -sh /data/arquivos/         # os arquivos
docker compose -f docker-compose.prod.yml exec api sh -c 'du -sh /data/arquivos/*'
```
Para estimar: uma foto fica perto de 0,3 MB (o app reduz antes de enviar) e um vídeo, entre 5 e
30 MB.

### Backup
O deploy copia só o banco, para a própria VPS. O backup completo é o `ops/backup.sh`: banco e
arquivos num pacote só, baixado para o seu computador sem ocupar o disco da VPS:
```bash
ssh usuario@vps 'cd /pasta/do/meu-treino-back && bash ops/backup.sh' > ritmo-$(date +%F).tar
```
Faça pelo menos uma vez por semana e guarde fora da VPS. As fotos dos alunos vão junto: trate o
pacote como dado pessoal.

Para restaurar, com o pacote na pasta do projeto na VPS (o **banco primeiro**, com a API parada,
para a limpeza de arquivos não rodar com o banco vazio):
```bash
COMPOSE="docker compose -f docker-compose.prod.yml"
$COMPOSE stop api
tar -xOf ritmo-AAAA-MM-DD.tar banco.sql.gz | gunzip | $COMPOSE exec -T db psql -U treino meu_treino
$COMPOSE run --rm --no-deps -T --entrypoint tar api -xf - -C /data arquivos < ritmo-AAAA-MM-DD.tar
$COMPOSE up -d api
```
O banco de destino precisa estar vazio (volume novo).

---

## Endpoints

Base: `/api` · Auth: cookie `mt_token` (`HttpOnly; SameSite=Lax`) ou `Authorization: Bearer <jwt>`

| Método | Rota | Papel |
|---|---|---|
| POST | `/auth/login` `{ pin }` | público |
| POST | `/auth/logout` | autenticado |
| GET | `/auth/me` | autenticado |
| GET | `/health` | público |
| GET | `/health/db` · `/health/cache` | ADMIN |
| GET | `/exercises?muscleGroup=&search=&equipment=&page=&pageSize=` | ambos |
| GET | `/exercises/:id/alternatives` | ambos |
| GET | `/exercises/similar?name=` | PERSONAL · ADMIN (parecidos do catálogo, antes de criar) |
| POST / PUT | `/exercises` · `/exercises/:id` | PERSONAL (exercício próprio; `photoPath`/`videoPath` vêm de `/exercises/media`) |
| POST | `/exercises/media` formulário `{ file }` | PERSONAL (foto até 10 MB, vídeo até 30 MB) |
| GET | `/exercises/media/:trainerId/:fileName` | autenticado |
| GET | `/exercises/:id/workouts` | PERSONAL (em quais treinos está) |
| DELETE | `/exercises/:id` | PERSONAL (409 se estiver em algum treino) |
| GET | `/muscle-groups` | ambos |
| GET/POST/PATCH/DELETE | `/workouts` · `/workouts/:id/exercises` | ADMIN |
| PUT | `/workouts/:id/exercises/:weId/exercise` | PERSONAL (troca o exercício, mantém prescrição e posição) |
| GET | `/workouts/today?dayOfWeek=` · `/workouts/mine` | TRAINEE |
| GET | `/workout-reschedules` · `/workout-reschedules/options/:workoutId` | TRAINEE |
| POST | `/workout-reschedules` `{ workoutId, originalDayKey, scheduledDayKey }` | TRAINEE |
| DELETE | `/workout-reschedules/:id` | TRAINEE |
| GET | `/workout-reschedules/trainee/:traineeId` | PERSONAL (vínculo ativo) |
| GET | `/evolution` · `/evolution/trainee/:traineeId` | TRAINEE · PERSONAL (vínculo ativo) |
| PATCH | `/evolution/profile` `{ goal?, goalDetails?, heightInCentimeters?, targetWeight?, currentWeight? }` | TRAINEE |
| POST | `/evolution/measurements` · `/evolution/trainee/:traineeId/measurements` `{ dayKey, values: [{ type, value }] }` | TRAINEE · PERSONAL (vínculo ativo) |
| DELETE | `/evolution/measurements/:id` | TRAINEE (as próprias) · PERSONAL (as que registrou) |
| POST | `/workout-logs` `{ workoutId }` | TRAINEE |
| PATCH | `/workout-logs/:id/exercises/:weId` | TRAINEE |
| PATCH | `/workout-logs/:id/complete` | TRAINEE |
| GET | `/workout-logs/history?limit=&offset=&userId=` | ADMIN |
| GET | `/workout-logs/my-history?limit=&offset=` | TRAINEE |
| GET | `/workout-logs/progress-summary?userId=` | ADMIN |
| GET/POST/PATCH/DELETE | `/programs` · `/programs/current` · `/programs/achievements` | ADMIN / TRAINEE |
| GET/POST/DELETE | `/progress-photos` (envio: formulário `{ file, note? }`) · `/notes` · `/push` | ADMIN / TRAINEE |
| GET | `/progress-photos/:id/file` | o próprio aluno e o personal do vínculo |

### Exemplo — login
```bash
curl -i -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"pin":"5678"}'
```

---

## Deploy

### Backend — VPS própria (Docker)
1. Clone o repositório na VPS:
   ```bash
   git clone <URL_DO_REPO> meu-treino-back
   cd meu-treino-back
   ```
2. Crie e preencha as variáveis de produção:
   ```bash
   cp .env.production.example .env
   nano .env
   ```
3. Suba o backend:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
   *(Ou execute `./ops/deploy-vps.sh`)*
   O container aplica as migrações Prisma (`prisma migrate deploy`) automaticamente na inicialização e expõe a porta `3000` em `127.0.0.1`.
4. Configure o proxy reverso (Nginx ou Caddy) com SSL (veja o modelo em `ops/nginx/api.conf`).
5. Execute o seed caso seja a primeira instalação:
   ```bash
   docker compose -f docker-compose.prod.yml exec api npm run seed
   ```

### Frontend — Vercel
Ver `../meu-treino-front` (Fase 2). `NEXT_PUBLIC_API_URL` aponta para a URL pública do backend.

---

## Scripts
```
npm run start:dev     # dev (watch)
npm run build         # compila p/ dist/
npm run start:prod    # roda dist/main.js
npm run prisma:migrate# prisma migrate dev
npm run seed          # popula o banco
npm run db:reset      # reseta o banco (cuidado)
```

## Notas de licença
As mídias (GIFs/thumbnails) são © Gym visual, redistribuídas via dataset MIT com atribuição obrigatória. O campo `attribution` é preservado em cada exercício e deve aparecer na tela de detalhe. Uso pessoal/não-comercial.
