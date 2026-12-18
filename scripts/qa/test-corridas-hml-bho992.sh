#!/usr/bin/env bash
# BHO992 - run only Corridas RPC fixtures; production and Entregas are not inputs.
# No published ports, no external database, no repository credentials in the container.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="apois-bho992-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-$$"
container=''
cleanup() {
  if [[ "$container" =~ ^[a-f0-9]{64}$ ]]; then docker rm -f "$container" >/dev/null; fi
}
trap cleanup EXIT
container=$(docker run --detach --rm --network none --name "$name"   -e POSTGRES_PASSWORD=disposable-local-only postgres:17.6-alpine)
[[ "$container" =~ ^[a-f0-9]{64}$ ]]
[[ $(docker inspect -f '{{.HostConfig.NetworkMode}}' "$container") == none ]]
query() { docker exec -i "$container" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"; }
fixture() { query < "scripts/qa/$1-v1.sql"; }
extract() { node "scripts/qa/extract-corridas-$1-sql-v1.mjs" | query; }
start_case() {
  db=$1
  docker exec "$container" createdb -U postgres "$db"
  fixture driver-presence-fixture
  if [[ "$db" != driver_operations_qa ]]; then fixture ride-acceptance-fixture; fi
}
privileges() {
  fixture driver-rpc-privileges-fixture
  fixture driver-rpc-privileges-assertions
}
stage_guard() {
  query -c 'CREATE TRIGGER qa_enforce_driver_stage BEFORE UPDATE OF status, driver_id ON public.rides FOR EACH ROW EXECUTE FUNCTION private.enforce_driver_operational_stage_transition()'
}

db=postgres
# pg_isready can succeed while the entrypoint is still initializing the cluster.
ready=false
for _ in $(seq 1 60); do
  if docker logs "$container" 2>&1 | grep -F 'PostgreSQL init process complete' >/dev/null &&
    query -tA -c 'select 1' 2>/dev/null | grep -x 1 >/dev/null; then ready=true; break; fi
  sleep 1
done
[[ $ready == true ]]
[[ $(query -tA -c 'show server_version_num') == 17???? ]]
query -c 'CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;'
echo BHO992_PG17_NO_NETWORK_OK

start_case driver_operations_qa
extract operational
privileges
stage_guard
fixture driver-presence-assertions
fixture driver-presence-kyc-revocation
fixture driver-presence-ineligibility-revocation
echo BHO992_GPS_PRESENCE_KYC_OK

start_case ride_acceptance_qa
extract acceptance
stage_guard
privileges
fixture ride-acceptance-assertions
echo BHO992_ACCEPTANCE_AND_GRANTS_OK
bash scripts/qa/test-ride-acceptance-race-v1.sh "$container"
echo BHO992_LOCK_ONE_WINNER_OK

start_case ride_busy_candidates_qa
extract busy-candidates
query -c 'CREATE TRIGGER qa_busy_candidates BEFORE UPDATE OF candidate_driver_ids ON public.rides FOR EACH ROW EXECUTE FUNCTION public.append_nearby_busy_driver_candidates()'
fixture corridas-busy-driver-candidates
echo BHO992_DISPATCH_GPS_ELIGIBILITY_OK

start_case ride_finish_qa
fixture ride-finish-fixture
extract finish
stage_guard
privileges
fixture ride-finish-assertions
echo BHO992_FINISH_QUEUE_OK
