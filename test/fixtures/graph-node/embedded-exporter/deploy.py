# Uploads a minimal subgraph to IPFS, then deploys it through the graph-node admin JSON-RPC.
# Its only handler listens to an event nobody emits, so an empty WASM module is enough.
import json, urllib.request, uuid

IPFS = "http://ipfs:5001/api/v0/add"
ADMIN = "http://graph-node:8020"
NAME = "test/minimal"

SCHEMA = b"type Ping @entity { id: ID! }\n"
ABI = json.dumps([{"type": "event", "name": "Ping", "inputs": [], "anonymous": False}]).encode()
WASM = b"\x00asm\x01\x00\x00\x00"


def add(content):
    boundary = uuid.uuid4().hex
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="f"\r\n'
            "Content-Type: application/octet-stream\r\n\r\n").encode() + content + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(IPFS, body, {"Content-Type": f"multipart/form-data; boundary={boundary}"})
    return json.load(urllib.request.urlopen(req, timeout=10))["Hash"]


def rpc(method, params):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    req = urllib.request.Request(ADMIN, body, {"Content-Type": "application/json"})
    answer = json.load(urllib.request.urlopen(req, timeout=60))
    print(method, answer)
    return answer


manifest = f"""specVersion: 0.0.4
schema:
  file:
    /: /ipfs/{add(SCHEMA)}
dataSources:
  - kind: ethereum/contract
    name: Minimal
    network: dev
    source:
      abi: Minimal
      address: "0x0000000000000000000000000000000000000001"
      startBlock: 0
    mapping:
      kind: ethereum/events
      apiVersion: 0.0.6
      language: wasm/assemblyscript
      entities: [Ping]
      abis:
        - name: Minimal
          file:
            /: /ipfs/{add(ABI)}
      eventHandlers:
        - event: Ping()
          handler: handlePing
      file:
        /: /ipfs/{add(WASM)}
"""

rpc("subgraph_create", {"name": NAME})
if "error" in rpc("subgraph_deploy", {"name": NAME, "ipfs_hash": add(manifest.encode())}):
    raise SystemExit(1)
