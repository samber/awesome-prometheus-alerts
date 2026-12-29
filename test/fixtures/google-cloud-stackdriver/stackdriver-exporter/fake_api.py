"""Fake GCE metadata server (port 80, access token) and Cloud Monitoring API v3 (port 443)."""
import datetime
import json
import ssl
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

METRIC_TYPE = "pubsub.googleapis.com/subscription/num_undelivered_messages"


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlparse(self.path).path
        if path.endswith("/token"):
            body = {"access_token": "fake-token", "expires_in": 3600, "token_type": "Bearer"}
        elif path.endswith("/metricDescriptors"):
            body = {"metricDescriptors": [{"type": METRIC_TYPE, "metricKind": "GAUGE", "valueType": "INT64",
                                           "unit": "1", "description": "Unacknowledged messages."}]}
        elif path.endswith("/timeSeries"):
            body = {"timeSeries": [{
                "metric": {"type": METRIC_TYPE},
                "resource": {"type": "pubsub_subscription",
                             "labels": {"project_id": "fake-project", "subscription_id": "fake-subscription"}},
                "metricKind": "GAUGE", "valueType": "INT64",
                "points": [{"interval": {"startTime": now(), "endTime": now()}, "value": {"int64Value": "3"}}],
            }]}
        elif path.startswith("/computeMetadata/") and "universe" in path:
            self.send_error(404)
            return
        else:
            body = {}
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Metadata-Flavor", "Google")
        self.end_headers()
        self.wfile.write(data)


metadata = ThreadingHTTPServer(("", 80), Handler)
threading.Thread(target=metadata.serve_forever, daemon=True).start()
api = ThreadingHTTPServer(("", 443), Handler)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain("/cert.pem", "/key.pem")
api.socket = context.wrap_socket(api.socket, server_side=True)
api.serve_forever()
