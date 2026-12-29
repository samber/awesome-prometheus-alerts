"""Send a few A queries, some of which the upstream answers with SERVFAIL."""
import socket
import struct
import time


def query(name):
    header = struct.pack(">HHHHHH", 1, 0x0100, 1, 0, 0, 0)
    qname = b"".join(bytes([len(label)]) + label.encode() for label in name.split(".")) + b"\0"
    return header + qname + struct.pack(">HH", 1, 1)


sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
sock.settimeout(2)
time.sleep(2)  # let CoreDNS bind
for i in range(20):
    for name in (f"host{i}.example.org", f"host{i}.fail.example"):
        sock.sendto(query(name), ("coredns", 53))
        sock.recv(512)
