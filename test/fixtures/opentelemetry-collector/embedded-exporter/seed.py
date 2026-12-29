import json, sys, time, urllib.request

BASE = sys.argv[1]
INTERVAL_S = 2  # fast enough for non-zero rates between two scrapes


def post(path, body):
    req = urllib.request.Request(BASE + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=5).read()


resource = {"attributes": [{"key": "service.name", "value": {"stringValue": "seed"}}]}
while True:
    now = str(time.time_ns())
    post("/v1/traces", {"resourceSpans": [{"resource": resource, "scopeSpans": [{"spans": [{
        "traceId": "5b8efff798038103d269b633813fc60c", "spanId": "eee19b7ec3c1b174", "name": "op",
        "kind": 2, "startTimeUnixNano": now, "endTimeUnixNano": now}]}]}]})
    post("/v1/metrics", {"resourceMetrics": [{"resource": resource, "scopeMetrics": [{"metrics": [{
        "name": "seed_gauge", "gauge": {"dataPoints": [{"timeUnixNano": now, "asInt": "1"}]}}]}]}]})
    post("/v1/logs", {"resourceLogs": [{"resource": resource, "scopeLogs": [{"logRecords": [{
        "timeUnixNano": now, "body": {"stringValue": "hello"}}]}]}]})
    time.sleep(INTERVAL_S)
