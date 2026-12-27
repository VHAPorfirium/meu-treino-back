#!/usr/bin/env bash
# Backup do banco E dos arquivos (fotos e vídeos) num pacote só, mandado para a saída.
#
# Rode do SEU computador, para a cópia ficar fora da VPS e não ocupar o disco dela:
#   ssh usuario@vps 'cd /pasta/do/meu-treino-back && bash ops/backup.sh' > ritmo-2026-12-27.tar
#
# Dentro do pacote: banco.sql.gz e arquivos/. Como restaurar: seção "Arquivos" do README.
set -euo pipefail

cd "$(dirname "$0")/.."

COMPOSE_COMMAND="docker compose -f docker-compose.prod.yml"

# lê uma variável do .env sem executar o arquivo
read_env_value() {
  grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- | tr -d '"'"'" || true
}

if [ -t 1 ]; then
  echo "ERRO: mande a saída para um arquivo, como no exemplo do começo deste script." >&2
  exit 1
fi
if ! $COMPOSE_COMMAND ps --services --status running | grep -qx db; then
  echo "ERRO: o banco não está rodando nesta VPS; o backup ficaria sem ele." >&2
  exit 1
fi

WORK_DIRECTORY="$(mktemp -d)"
trap 'rm -rf "$WORK_DIRECTORY"' EXIT
chmod 755 "$WORK_DIRECTORY" # o container lê com o usuário dele

# o banco primeiro: foto enviada durante o backup sobra no pacote, em vez de faltar
echo "===> 1/2 Banco" >&2
DATABASE_USER="$(read_env_value POSTGRES_USER)"
DATABASE_NAME="$(read_env_value POSTGRES_DB)"
$COMPOSE_COMMAND exec -T db pg_dump -U "${DATABASE_USER:-treino}" "${DATABASE_NAME:-meu_treino}" \
  | gzip > "$WORK_DIRECTORY/banco.sql.gz"

echo "===> 2/2 Fotos e vídeos" >&2
$COMPOSE_COMMAND run --rm --no-deps -T -v "$WORK_DIRECTORY:/backup:ro" --entrypoint tar api \
  -cf - -C /backup banco.sql.gz -C /data --exclude=arquivos/.recebendo arquivos
echo "===> Pronto. Confira com: tar -tf NOME-DO-ARQUIVO.tar | head" >&2
