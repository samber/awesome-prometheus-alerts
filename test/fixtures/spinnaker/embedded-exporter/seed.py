# Sends a wait orchestration to orca and a burst of requests to gate (above its rate limit).
import json
import urllib.error
import urllib.request


def call(url, body=None):
    data = json.dumps(body).encode() if body else None
    request = urllib.request.Request(url, data, {"Content-Type": "application/context+json"})
    try:
        urllib.request.urlopen(request, timeout=10).close()
    except urllib.error.HTTPError as error:
        print(url, error.code)


# fails until orca listens: restart: on-failure retries
call("http://orca:8083/ops", {"application": "fixture", "description": "wait",
                                      "job": [{"type": "wait", "waitTime": 1}]})
for _ in range(20):
    call("http://gate:8084/version")
    call("http://gate:8084/credentials")
