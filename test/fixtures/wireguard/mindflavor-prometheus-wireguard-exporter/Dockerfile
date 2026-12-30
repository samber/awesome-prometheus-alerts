FROM debian:latest
RUN apt-get update && apt-get install -y --no-install-recommends wireguard-tools iproute2
COPY wg.sh /wg.sh
CMD ["sh", "/wg.sh"]
