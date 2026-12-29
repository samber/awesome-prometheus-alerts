"""Fake DigitalOcean API v2 and status page, with one healthy resource of each kind."""
import json
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

REGION = {"slug": "fra1", "name": "Frankfurt 1"}
DROPLET = {"id": 1, "name": "fake-droplet", "status": "active", "vcpus": 1, "memory": 1024, "disk": 25,
           "region": REGION, "size": {"price_hourly": 0.009, "price_monthly": 6}}

RESPONSES = {
    "/v2/account": {"account": {"droplet_limit": 25, "floating_ip_limit": 3, "email_verified": True,
                                "status": "active"}},
    "/v2/droplets": {"droplets": [DROPLET]},
    "/v2/databases": {"databases": [{
        "id": "db-1", "name": "fake-db", "engine": "pg", "version": "16", "status": "online", "num_nodes": 1,
        "region": "fra1", "size": "db-s-1vcpu-1gb",
        "maintenance_window": {"day": "sunday", "hour": "02:00:00", "pending": False}}]},
    "/v2/kubernetes/clusters": {"kubernetes_clusters": [{
        "id": "k8s-1", "name": "fake-cluster", "region": "fra1", "version": "1.34.1-do.0",
        "status": {"state": "running"}, "node_pools": [{"id": "pool-1", "name": "fake-pool", "count": 3}]}]},
    "/v2/load_balancers": {"load_balancers": [{
        "id": "lb-1", "name": "fake-lb", "ip": "192.0.2.10", "status": "active", "droplet_ids": [1]}]},
    "/v2/floating_ips": {"floating_ips": [{"ip": "192.0.2.20", "region": REGION, "droplet": DROPLET}]},
    "/v2/volumes": {"volumes": [{"id": "vol-1", "name": "fake-volume", "region": REGION, "size_gigabytes": 10,
                                 "droplet_ids": [1]}]},
    "/v2/snapshots": {"snapshots": [{"id": "snap-1", "name": "fake-snapshot", "resource_type": "droplet",
                                     "regions": ["fra1"], "min_disk_size": 25, "size_gigabytes": 2.5}]},
    "/v2/domains": {"domains": []},
    "/v2/images": {"images": []},
    "/v2/account/keys": {"ssh_keys": []},
    "/v2/apps": {"apps": []},
    "/v2/customers/my/balance": {"month_to_date_balance": "1.00", "account_balance": "0.00",
                                 "month_to_date_usage": "1.00", "generated_at": "2026-01-01T00:00:00Z"},
    # Status page summary: one open incident, so the per-region series exists too.
    "/api/v2/summary.json": {"incidents": [{"name": "Networking in FRA1"}]},
}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = RESPONSES.get(urlparse(self.path).path)
        data = json.dumps(body if body is not None else {"id": "not_found"}).encode()
        self.send_response(200 if body is not None else 404)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


server = ThreadingHTTPServer(("", 443), Handler)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain("/cert.pem", "/key.pem")
server.socket = context.wrap_socket(server.socket, server_side=True)
server.serve_forever()
