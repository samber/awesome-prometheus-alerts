set -e
until vault status >/dev/null 2>&1 || [ $? -eq 2 ]; do sleep 1; done
# One throwaway key share: the fixture only lives for the duration of a scrape.
out=$(vault operator init -key-shares=1 -key-threshold=1)
key=$(echo "$out" | sed -n 's/^Unseal Key 1: //p')
export VAULT_TOKEN=$(echo "$out" | sed -n 's/^Initial Root Token: //p')
vault operator unseal "$key" >/dev/null
until vault token lookup >/dev/null 2>&1; do sleep 1; done
vault audit enable file file_path=stdout
# Non-expiring tokens, plus a 404 for a non-2xx response code.
for i in 1 2 3 4; do vault token create -policy=root -ttl=0 >/dev/null; done
vault read secret/missing || true
