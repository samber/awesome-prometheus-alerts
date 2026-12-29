"""Fake FreeSWITCH inbound event socket, answering the four commands the exporter sends."""
import json
import socketserver

UUID = "00000000-0000-0000-0000-000000000001"
STATUS = {"command": "status", "status": "success", "response": {
    "systemStatus": "ready",
    "version": "1.10.12",
    "sessions": {"count": {"total": 42, "active": 3, "peak": 10, "limit": 1000}},
    "stackSizeKB": {"current": 240, "max": 8192},
}}
CALLS = {"row_count": 1, "rows": [{"uuid": UUID, "name": "sofia/internal/1000@example.org"}]}
DUMP = {"variable_rtp_audio_in_raw_bytes": "1720", "variable_rtp_audio_out_raw_bytes": "1720",
        "variable_sip_user_agent": "FixturePhone"}


class Handler(socketserver.StreamRequestHandler):
    def send(self, headers, body=""):
        if body:
            headers += f"\nContent-Length: {len(body)}"
        self.wfile.write(f"{headers}\n\n{body}".encode())

    def handle(self):
        self.send("Content-Type: auth/request")
        while line := self.rfile.readline():
            command = line.decode().strip()
            if not command:
                continue
            if command.startswith("auth "):
                self.send("Content-Type: command/reply\nReply-Text: +OK accepted")
                continue
            if command.startswith("api json"):
                body = json.dumps(STATUS)
            elif command.startswith("api show calls"):
                body = json.dumps(CALLS)
            elif command.startswith("api uuid_dump"):
                body = json.dumps(DUMP)
            else:
                body = "+OK\n"
            self.send("Content-Type: api/response", body)


socketserver.ThreadingTCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer(("", 8021), Handler).serve_forever()
