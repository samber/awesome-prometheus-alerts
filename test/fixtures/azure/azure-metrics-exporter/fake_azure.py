"""Fake of the two Azure APIs the exporter calls: the managed identity token endpoint (HTTP) and
Azure Resource Manager (HTTPS, because the Azure SDK refuses to send a token over plain HTTP)."""

import base64
import json
import ssl
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CERT, KEY = "/certs/cert.pem", "/certs/key.pem"
TOKEN_PORT = 8080  # IDENTITY_ENDPOINT of the exporter
ARM_PORT = 8443  # resourceManager endpoint of the exporter
TOKEN_TTL = 3600  # seconds, the usual lifetime of an Azure access token
SUBSCRIPTION = "00000000-0000-0000-0000-000000000000"
READS_REMAINING = "11999"  # Azure reports the remaining read quota on each read


def b64(data):
    return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")


def token():
    expires = int(time.time()) + TOKEN_TTL
    claims = {"tid": "11111111-1111-1111-1111-111111111111", "exp": expires}
    return {
        "access_token": f'{b64({"alg": "none"})}.{b64(claims)}.fake',
        "expires_on": str(expires),
        "resource": "https://fake:8443",
        "token_type": "Bearer",
    }


def subscription():
    return {
        "id": f"/subscriptions/{SUBSCRIPTION}",
        "subscriptionId": SUBSCRIPTION,
        "displayName": "fake",
        "state": "Enabled",
    }


def metrics(path):
    resource = path.split("/providers/Microsoft.Insights/metrics")[0]
    now = time.strftime("%Y-%m-%dT%H:%M:00Z", time.gmtime())
    return {
        "timespan": f"{now}/{now}",
        "interval": "PT1M",
        "namespace": "Microsoft.Compute/virtualMachines",
        "resourceregion": "westeurope",
        "value": [
            {
                "id": f"{resource}/providers/Microsoft.Insights/metrics/Percentage CPU",
                "type": "Microsoft.Insights/metrics",
                "name": {"value": "Percentage CPU", "localizedValue": "Percentage CPU"},
                "unit": "Percent",
                "errorCode": "Success",
                "timeseries": [{"metadatavalues": [], "data": [{"timeStamp": now, "average": 12.5}]}],
            }
        ],
    }


class Handler(BaseHTTPRequestHandler):
    def reply(self, body, headers=()):
        payload = json.dumps(body).encode()
        self.send_response(200 if body is not None else 404)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        path = self.path.split("?")[0]
        if self.server.server_port == TOKEN_PORT:
            return self.reply(token())
        ratelimit = [("x-ms-ratelimit-remaining-subscription-reads", READS_REMAINING)]
        if path.endswith("/providers/Microsoft.Insights/metrics"):
            return self.reply(metrics(path), ratelimit)
        if path == "/subscriptions":
            return self.reply({"value": [subscription()]}, ratelimit)
        if path == f"/subscriptions/{SUBSCRIPTION}":
            return self.reply(subscription(), ratelimit)
        if path == f"/subscriptions/{SUBSCRIPTION}/resources":  # read for the resource tags
            return self.reply({"value": []}, ratelimit)
        return self.reply(None)


def serve(port, context=None):
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    if context:
        server.socket = context.wrap_socket(server.socket, server_side=True)
    server.serve_forever()


subprocess.run(
    ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=fake",
     "-addext", "subjectAltName=DNS:fake", "-keyout", KEY, "-out", CERT],
    check=True,
)
tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
tls.load_cert_chain(CERT, KEY)
threading.Thread(target=serve, args=(ARM_PORT, tls), daemon=True).start()
serve(TOKEN_PORT)
