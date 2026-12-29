while true; do
  wget -qO /dev/null 'http://mimir:8080/prometheus/api/v1/query?query=fixture:one'
  sleep 2
done
