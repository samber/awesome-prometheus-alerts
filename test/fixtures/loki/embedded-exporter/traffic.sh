while true; do
  body="{\"streams\":[{\"stream\":{\"app\":\"fixture\"},\"values\":[[\"$(date +%s)000000000\",\"hello\"]]}]}"
  wget -qO- --header 'Content-Type: application/json' --post-data "$body" http://loki:3100/loki/api/v1/push
  wget -qO /dev/null 'http://loki:3100/loki/api/v1/query_range?query=%7Bapp%3D%22fixture%22%7D'
  sleep 1
done
