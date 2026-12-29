set -e
es=http://elasticsearch:9200
curl -sf "$es/_cluster/health?wait_for_status=yellow&timeout=60s"
for i in 1 2 3 4 5; do
  curl -sf -XPOST "$es/demo/_doc?refresh=true" -H 'Content-Type: application/json' -d "{\"n\":$i}"
  curl -sf "$es/demo/_search?q=n:$i"
done
