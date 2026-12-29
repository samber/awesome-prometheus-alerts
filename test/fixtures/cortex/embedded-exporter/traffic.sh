while true; do
  wget -qO /dev/null 'http://cortex:9009/prometheus/api/v1/query?query=fixture:one'
  # Never answered: the query waits in the frontend queue.
  wget -T 30 -qO /dev/null 'http://query-frontend:9009/prometheus/api/v1/query?query=vector(1)' &
  sleep 2
done
