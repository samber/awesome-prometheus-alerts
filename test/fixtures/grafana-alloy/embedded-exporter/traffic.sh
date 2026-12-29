post() {
  wget -qO /dev/null --header 'Content-Type: application/json' --post-data "$2" "http://alloy:4318/v1/$1"
}

while true; do
  now="$(date +%s)000000000"
  post traces "{\"resourceSpans\":[{\"scopeSpans\":[{\"spans\":[{\"traceId\":\"5b8efff798038103d269b633813fc60c\",\"spanId\":\"eee19b7ec3c1b174\",\"name\":\"fixture\",\"kind\":2,\"startTimeUnixNano\":\"$now\",\"endTimeUnixNano\":\"$now\"}]}]}]}"
  post metrics "{\"resourceMetrics\":[{\"scopeMetrics\":[{\"metrics\":[{\"name\":\"fixture\",\"gauge\":{\"dataPoints\":[{\"timeUnixNano\":\"$now\",\"asDouble\":1}]}}]}]}]}"
  post logs "{\"resourceLogs\":[{\"scopeLogs\":[{\"logRecords\":[{\"timeUnixNano\":\"$now\",\"body\":{\"stringValue\":\"fixture\"}}]}]}]}"
  sleep 1
done
