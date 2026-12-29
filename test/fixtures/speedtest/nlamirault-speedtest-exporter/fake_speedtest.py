"""Minimal speedtest.net: config, server list, latency, download and upload."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CONFIG = b'<settings><client ip="192.0.2.10" lat="47.21" lon="-1.55" isp="Fixture ISP"/></settings>'
SERVERS = (b'<settings><servers><server url="http://speedtest:8080/speedtest/upload.php" lat="47.21" lon="-1.55" '
           b'name="Fixture" country="France" cc="FR" sponsor="Fixture" id="1"/></servers></settings>')
# Size of each fake random<N>x<N>.jpg: large enough to time, small enough to stay quick.
IMAGE = bytes(500_000)


class Handler(BaseHTTPRequestHandler):
    def reply(self, body):
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if "speedtest-config" in self.path:
            self.reply(CONFIG)
        elif "speedtest-servers" in self.path:
            self.reply(SERVERS)
        elif self.path.endswith(".jpg"):
            self.reply(IMAGE)
        else:
            self.reply(b"test=test\n")

    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        self.reply(b"size=1")


ThreadingHTTPServer(("", 8080), Handler).serve_forever()
