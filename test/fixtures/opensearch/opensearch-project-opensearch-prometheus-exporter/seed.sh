set -e
os=http://opensearch:9200
curl -sf "$os/_cluster/health?wait_for_status=yellow&timeout=60s"
for i in 1 2 3 4 5; do
  curl -sf -XPOST "$os/demo/_doc?refresh=true" -H 'Content-Type: application/json' -d "{\"n\":$i}"
done
