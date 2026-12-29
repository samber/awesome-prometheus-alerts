# Minimal apcupsd NIS: the client sends a length-prefixed "status" command,
# the server answers one length-prefixed "KEY : value" line per field, then a zero length.
import socketserver, struct

STATUS = {
    "APC": "001,036,0879", "HOSTNAME": "fake", "VERSION": "3.14.14", "UPSNAME": "fake-ups",
    "MODEL": "Back-UPS RS 1500G", "STATUS": "ONLINE", "LINEV": "230.0 Volts", "LOADPCT": "24.0 Percent",
    "BCHARGE": "100.0 Percent", "TIMELEFT": "42.0 Minutes", "OUTPUTV": "230.0 Volts", "ITEMP": "29.2 C",
    "BATTV": "27.3 Volts", "NOMINV": "230 Volts", "NOMBATTV": "24.0 Volts", "NOMPOWER": "865 Watts",
    "NUMXFERS": "1", "TONBATT": "0 Seconds", "CUMONBATT": "12 Seconds",
    "XONBATT": "2026-01-01 10:00:00 +0000", "XOFFBATT": "2026-01-01 10:00:12 +0000",
    "LASTSTEST": "2026-01-01 09:00:00 +0000",
}


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        while len(head := self.rfile.read(2)) == 2:
            self.rfile.read(struct.unpack(">H", head)[0])
            for key, value in STATUS.items():
                line = f"{key:<9}: {value}\n".encode()
                self.wfile.write(struct.pack(">H", len(line)) + line)
            self.wfile.write(struct.pack(">H", 0))


socketserver.ThreadingTCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer(("0.0.0.0", 3551), Handler).serve_forever()
