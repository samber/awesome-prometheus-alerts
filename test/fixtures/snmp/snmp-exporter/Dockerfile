FROM debian:latest
RUN apt-get update && apt-get install -y --no-install-recommends snmpd
COPY snmpd.conf /etc/snmp/snmpd.conf
CMD ["snmpd", "-f", "-Lo", "-C", "-c", "/etc/snmp/snmpd.conf"]
