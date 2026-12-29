import time, urllib.request

INTERVAL_S = 2  # fast enough for non-zero rates between two scrapes
URLS = (
    "http://hotrod:8080/dispatch?customer=123",  # emits spans through the agent over UDP
    "http://agent:5778/sampling?service=frontend",  # agent HTTP server
    "http://query:16686/api/services",
    "http://query:16686/api/traces?service=frontend",
    "http://old-all-in-one:16686/api/services",  # traced by the all-in-one itself
)

while True:
    for url in URLS:
        try:
            urllib.request.urlopen(url, timeout=10).read()
        except OSError as e:  # services are still starting
            print(url, e)
    time.sleep(INTERVAL_S)
