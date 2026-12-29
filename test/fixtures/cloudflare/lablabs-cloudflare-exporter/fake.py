"""Minimal Cloudflare API: one account, one paid zone, one load balancer pool."""
import json
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

ACCOUNT = {"id": "a" * 32, "name": "Fake Account"}
# Any plan id other than the free one: free zones are skipped by default.
ZONE = {"id": "b" * 32, "name": "example.com", "account": ACCOUNT, "plan": {"id": "fake-pro-plan"}}
POOL = {"id": "c" * 32, "name": "fake-pool", "enabled": True, "origins": []}

STATUSES = [{"edgeResponseStatus": s, "requests": n} for s, n in ((200, 900), (404, 80), (500, 20))]
ZONE_DATA = {
    "zoneTag": ZONE["id"],
    "httpRequests1mGroups": [{
        "sum": {"requests": 1000, "threats": 5, "bytes": 100000, "responseStatusMap": STATUSES},
        "uniq": {"uniques": 10},
    }],
    "loadBalancingRequestsAdaptive": [{
        "lbName": "lb.example.com",
        "pools": [{"id": POOL["id"], "poolName": POOL["name"], "healthy": 0, "avgRttMs": 12}],
    }],
}
GRAPHQL = {"data": {"viewer": {"zones": [ZONE_DATA], "accounts": []}}}


class Handler(BaseHTTPRequestHandler):
    def reply(self, body):
        payload = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path.removeprefix("/client/v4")
        page = int(parse_qs(url.query).get("page", ["1"])[0])
        results = {
            "/accounts": [ACCOUNT],
            "/zones": [ZONE],
            f"/accounts/{ACCOUNT['id']}/load_balancers/pools": [POOL],
        }.get(path, [])
        if page > 1:  # the SDK pages until it gets an empty result
            results = []
        self.reply({"success": True, "errors": [], "messages": [], "result": results,
                    "result_info": {"page": page, "per_page": 50, "count": len(results),
                                    "total_count": len(results), "total_pages": 1}})

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.reply(GRAPHQL)


context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain("/cert.pem", "/key.pem")
server = ThreadingHTTPServer(("0.0.0.0", 443), Handler)
server.socket = context.wrap_socket(server.socket, server_side=True)
server.serve_forever()
