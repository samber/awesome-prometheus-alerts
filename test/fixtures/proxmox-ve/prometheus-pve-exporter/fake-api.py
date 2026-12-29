"""Minimal Proxmox VE API: one node of a cluster, one VM, one container, one storage, one replication job."""
import json
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

GIB = 1024**3
PORT = 8006  # default port of the Proxmox VE API

NODE = {"id": "node/pve1", "node": "pve1", "type": "node", "status": "online", "cpu": 0.12, "maxcpu": 8,
        "mem": 8 * GIB, "maxmem": 32 * GIB, "disk": 20 * GIB, "maxdisk": 100 * GIB, "uptime": 86400}
GUEST = {"node": "pve1", "status": "running", "template": 0, "cpu": 0.05, "maxcpu": 2, "mem": GIB,
         "maxmem": 4 * GIB, "disk": 2 * GIB, "maxdisk": 32 * GIB, "uptime": 3600, "netin": 1000, "netout": 2000,
         "diskread": 3000, "diskwrite": 4000}
GUESTS = [
    {**GUEST, "id": "qemu/100", "type": "qemu", "vmid": 100, "name": "fake-vm", "tags": "prod"},
    {**GUEST, "id": "lxc/101", "type": "lxc", "vmid": 101, "name": "fake-ct"},
]
STORAGE = {"id": "storage/pve1/local", "type": "storage", "node": "pve1", "storage": "local", "status": "available",
           "plugintype": "dir", "content": "iso,backup", "shared": 0, "disk": 20 * GIB, "maxdisk": 100 * GIB}

ROUTES = {
    "cluster/status": [
        {"type": "cluster", "id": "cluster", "name": "fake", "nodes": 1, "quorate": 1, "version": 2},
        {"type": "node", "id": "node/pve1", "name": "pve1", "nodeid": 1, "online": 1, "local": 1, "level": "",
         "ip": "10.0.0.1"},
    ],
    "cluster/resources": [NODE, *GUESTS, STORAGE],
    "cluster/backup-info/not-backed-up": [{"type": "lxc", "vmid": 101, "name": "fake-ct"}],
    "cluster/config/qdevice": {},
    "version": {"release": "9.1", "repoid": "0000000", "version": "9.1.1"},
    "nodes/pve1/qemu": [{"vmid": 100}],
    "nodes/pve1/lxc": [{"vmid": 101}],
    "nodes/pve1/qemu/100/config": {"onboot": 1},
    "nodes/pve1/lxc/101/config": {"onboot": 0},
    "nodes/pve1/replication": [
        {"id": "100-0", "type": "local", "source": "pve1", "target": "pve2", "vmtype": "qemu", "guest": 100},
    ],
    "nodes/pve1/replication/100-0/status": {"duration": 2.5, "last_sync": 1700000000, "last_try": 1700000000,
                                            "next_sync": 1700000900, "fail_count": 0},
    "nodes/pve1/subscription": {"status": "notfound"},
}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlparse(self.path)
        path = url.path.removeprefix("/api2/json/").strip("/")
        data = ROUTES.get(path)
        kind = parse_qs(url.query).get("type")
        if path == "cluster/resources" and kind:
            wanted = {"vm": ("qemu", "lxc"), "storage": ("storage",)}[kind[0]]
            data = [r for r in data if r["type"] in wanted]
        body = json.dumps({"data": data}).encode()
        self.send_response(404 if data is None else 200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


server = ThreadingHTTPServer(("", PORT), Handler)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain("/tmp/cert.pem", "/tmp/key.pem")
server.socket = context.wrap_socket(server.socket, server_side=True)
server.serve_forever()
