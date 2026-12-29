set -e
umask 077
# Throwaway keys, generated at each start.
wg genkey > /tmp/a
wg genkey > /tmp/b
a=$(wg pubkey < /tmp/a)
b=$(wg pubkey < /tmp/b)
offline=$(wg genkey | wg pubkey)
for i in wg0 wg1; do ip link show $i >/dev/null 2>&1 || ip link add $i type wireguard; done
wg set wg0 listen-port 51820 private-key /tmp/a \
  peer "$b" allowed-ips 10.0.0.2/32 endpoint 127.0.0.1:51821 persistent-keepalive 5 \
  peer "$offline" allowed-ips 10.0.0.3/32
wg set wg1 listen-port 51821 private-key /tmp/b \
  peer "$a" allowed-ips 10.0.0.1/32 endpoint 127.0.0.1:51820 persistent-keepalive 5
ip link set wg0 up
ip link set wg1 up
exec sleep infinity
