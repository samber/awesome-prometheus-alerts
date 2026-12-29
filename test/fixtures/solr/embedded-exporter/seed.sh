#!/bin/bash
set -e
url=http://solr:8983/solr

curl -sf "$url/admin/collections?action=LIST" | grep -q fixture ||
  curl -sf "$url/admin/collections?action=CREATE&name=fixture&numShards=1&replicationFactor=1"
curl -sf -H 'Content-Type: application/json' "$url/fixture/update?commit=true" -d '[{"id":"1"}]'
curl -sf "$url/fixture/select?q=*:*"
