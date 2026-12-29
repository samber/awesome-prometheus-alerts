"""Just enough SIP, SDP and RTP to produce calls: `sip.py uas` answers, `sip.py uac` calls."""
import socket
import struct
import sys
import threading
import time

SIP_PORT = 5060
RTP_PORT = 30000
PACKETS = 100  # 20 ms of G.711 each, so 2 s of media
SCENARIOS = ("ok", "redirect", "nortp", "oneway")


def udp(port):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("", port))
    return sock


def my_ip():
    return socket.gethostbyname(socket.gethostname())


def sdp(port):
    ip = my_ip()
    return (f"v=0\r\no=- 1 1 IN IP4 {ip}\r\ns=-\r\nc=IN IP4 {ip}\r\nt=0 0\r\n"
            f"m=audio {port} RTP/AVP 0\r\na=rtpmap:0 PCMU/8000\r\n")


def message(start, headers, body=""):
    if body:
        headers = headers + ["Content-Type: application/sdp"]
    head = "\r\n".join([start, *headers, "User-Agent: FixturePhone", f"Content-Length: {len(body)}"])
    return f"{head}\r\n\r\n{body}".encode()


def stream(dest, port, ssrc):
    sock = udp(port)
    for seq in range(PACKETS):
        sock.sendto(struct.pack(">BBHII", 0x80, 0, seq, seq * 160, ssrc) + b"\xff" * 160, dest)
        time.sleep(0.02)
    sock.close()


def uas():
    sock = udp(SIP_PORT)
    while True:
        data, peer = sock.recvfrom(4096)
        text = data.decode()
        method = text.split(" ", 1)[0]
        if method not in ("INVITE", "BYE"):
            continue
        head = text.split("\r\n\r\n")[0].split("\r\n")
        echo = [h for h in head if h.startswith(("Via:", "From:", "Call-ID:", "CSeq:"))]
        to = next(h for h in head if h.startswith("To:"))
        if ";tag=" not in to:
            to += ";tag=uas"
        headers = echo + [to, f"Contact: <sip:uas@{my_ip()}:{SIP_PORT}>"]
        scenario = head[0].split("sip:")[1].split("@")[0]
        if method == "BYE":
            sock.sendto(message("SIP/2.0 200 OK", headers), peer)
        elif scenario == "redirect":
            sock.sendto(message("SIP/2.0 302 Moved Temporarily", headers), peer)
        else:
            sock.sendto(message("SIP/2.0 100 Trying", headers), peer)
            port = RTP_PORT + 2 * SCENARIOS.index(scenario)
            sock.sendto(message("SIP/2.0 200 OK", headers, sdp(port)), peer)
            if scenario == "ok":
                threading.Timer(0.3, stream, ((peer[0], port), port, 2)).start()


def uac():
    sock = udp(SIP_PORT)
    sock.settimeout(5)
    server = (socket.gethostbyname("uas"), SIP_PORT)
    call = 0
    time.sleep(5)  # let the exporter attach its filter
    while True:
        index = call % len(SCENARIOS)
        scenario = SCENARIOS[index]
        port = RTP_PORT + 2 * index
        call_id = f"call-{call}-{time.time_ns()}"
        to = f"To: <sip:{scenario}@{server[0]}>"

        def request(method, cseq, to_header, body=""):
            headers = [f"Via: SIP/2.0/UDP {my_ip()}:{SIP_PORT};branch=z9hG4bK{call_id}-{cseq}{method}",
                       "Max-Forwards: 70", f"From: <sip:+33100000001@{my_ip()}>;tag=uac", to_header,
                       f"Call-ID: {call_id}", f"CSeq: {cseq} {method}",
                       f"Contact: <sip:+33100000001@{my_ip()}:{SIP_PORT}>"]
            sock.sendto(message(f"{method} sip:{scenario}@{server[0]} SIP/2.0", headers, body), server)

        def final_response():
            while True:
                text = sock.recv(4096).decode()
                if f"Call-ID: {call_id}" in text and not text.startswith("SIP/2.0 1"):
                    return text

        try:
            request("INVITE", 1, to, sdp(port))
            reply = final_response()
            to = next(h for h in reply.split("\r\n") if h.startswith("To:"))
            request("ACK", 1, to)
            if reply.startswith("SIP/2.0 200"):
                if scenario == "nortp":
                    time.sleep(2)
                else:
                    time.sleep(0.3)
                    stream((server[0], port), port, 1)
                    time.sleep(0.5)
                request("BYE", 2, to)
                final_response()
        except TimeoutError:
            pass
        call += 1
        time.sleep(1)


{"uas": uas, "uac": uac}[sys.argv[1]]()
