import json, time, urllib.request

INTERVAL_S = 2  # fast enough for non-zero rates between two scrapes
BODY = json.dumps({"model": "claude-sonnet-4-5", "messages": [{"role": "user", "content": "hi"}]}).encode()
HEADERS = {"Content-Type": "application/json", "Authorization": "Bearer sk-fake-master-key"}

while True:
    try:
        req = urllib.request.Request("http://litellm:4000/v1/chat/completions", BODY, HEADERS)
        urllib.request.urlopen(req, timeout=30).read()
    except OSError as e:  # the proxy takes a while to start
        print(e)
    time.sleep(INTERVAL_S)
