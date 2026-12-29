while true; do
  now="$(date +%s)"
  trace="5b8efff798038103d269b6$now"
  body="{\"resourceSpans\":[{\"resource\":{\"attributes\":[{\"key\":\"service.name\",\"value\":{\"stringValue\":\"fixture\"}}]},\"scopeSpans\":[{\"spans\":[{\"traceId\":\"$trace\",\"spanId\":\"eee19b7ec3c1b174\",\"name\":\"fixture\",\"kind\":3,\"startTimeUnixNano\":\"${now}000000000\",\"endTimeUnixNano\":\"${now}000000001\"}]}]}]}"
  wget -qO /dev/null --header 'Content-Type: application/json' --post-data "$body" http://distributor:4318/v1/traces
  wget -T 5 -qO /dev/null "http://query-frontend:3200/api/search?start=$((now - 3600))&end=$now"
  wget -T 5 -qO /dev/null "http://query-frontend:3200/api/traces/5b8efff798038103d269b6$((now - 120))"
  sleep 1
done
