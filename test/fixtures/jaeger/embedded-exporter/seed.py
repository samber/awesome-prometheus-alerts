import json, sys, time, urllib.error, urllib.request

OTLP, QUERY = sys.argv[1], sys.argv[2]
INTERVAL_S = 2  # fast enough for non-zero rates between two scrapes
TRACE_ID = "5b8efff798038103d269b633813fc60c"
resource = {"attributes": [{"key": "service.name", "value": {"stringValue": "seed"}}]}

while True:
    now = time.time_ns()
    body = {"resourceSpans": [{"resource": resource, "scopeSpans": [{"spans": [{
        "traceId": TRACE_ID, "spanId": "eee19b7ec3c1b174", "name": "op", "kind": 2,
        "startTimeUnixNano": str(now), "endTimeUnixNano": str(now + 1000000)}]}]}]}
    req = urllib.request.Request(OTLP + "/v1/traces", json.dumps(body).encode(), {"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=5).read()
    # /api/v3 serves services and search; /api/traces/{id} is the remaining legacy read route
    end = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 3600))
    for path in ("/api/v3/services", f"/api/traces/{TRACE_ID}",
                 f"/api/v3/traces?query.service_name=seed&query.start_time_min=2020-01-01T00:00:00Z"
                 f"&query.start_time_max={end}&query.search_depth=20"):
        try:
            urllib.request.urlopen(QUERY + path, timeout=5).read()
        except urllib.error.HTTPError as e:  # 404 while the first trace is still in the batch processor
            print(path, e.code)
    time.sleep(INTERVAL_S)
