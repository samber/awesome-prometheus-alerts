import time

from prometheus_client import start_http_server

start_http_server(8000)
while True:
    for _ in range(10_000):
        cycle = []
        cycle.append(cycle)  # reference cycle: gives the garbage collector work
    time.sleep(1)
