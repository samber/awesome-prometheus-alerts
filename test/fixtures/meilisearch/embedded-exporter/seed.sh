set -e
url=http://meilisearch:7700
curl -sf -XPOST "$url/indexes/demo/documents" -H 'Content-Type: application/json' -d '[{"id":1,"title":"hello"}]'
sleep 3
curl -sf -XPOST "$url/indexes/demo/search" -H 'Content-Type: application/json' -d '{"q":"hello"}'
