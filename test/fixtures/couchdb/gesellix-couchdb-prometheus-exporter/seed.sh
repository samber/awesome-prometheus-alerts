#!/bin/bash
set -e
url=http://admin:fake-password@couchdb:5984
auth='"auth":{"basic":{"username":"admin","password":"fake-password"}}'

curl -sf "$url/_up"
for db in _users _replicator _global_changes source; do
  curl -sf -X PUT "$url/$db" || curl -sf "$url/$db"
done
json() { curl -s -H 'Content-Type: application/json' "$@"; }
json -X PUT "$url/source/doc1" -d '{"type":"fixture"}'
json -X PUT "$url/_replicator/source-to-target" -d "{
  \"source\":{\"url\":\"http://couchdb:5984/source\",$auth},
  \"target\":{\"url\":\"http://couchdb:5984/target\",$auth},
  \"create_target\":true,\"continuous\":true}"
# A Mango query without index, then reads that produce 4xx responses.
json -X POST "$url/source/_find" -d '{"selector":{"type":"fixture"}}'
json "$url/source/missing"
