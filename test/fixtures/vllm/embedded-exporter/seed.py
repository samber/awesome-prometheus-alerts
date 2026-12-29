import json, time, urllib.request

INTERVAL_S = 2  # fast enough for non-zero rates between two scrapes
BODY = json.dumps({"model": "HuggingFaceTB/SmolLM2-135M-Instruct", "prompt": "Hello", "max_tokens": 8}).encode()

while True:
    try:
        req = urllib.request.Request("http://vllm:8000/v1/completions", BODY, {"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=60).read()
    except OSError as e:  # the model takes minutes to load
        print(e)
    time.sleep(INTERVAL_S)
