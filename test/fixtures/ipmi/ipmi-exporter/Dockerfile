# ipmi_sim is the BMC simulator of OpenIPMI. No public image ships it.
FROM debian:latest
RUN apt-get update && apt-get install -y --no-install-recommends openipmi
COPY lan.conf sim.emu chassis.sh *.val /etc/ipmi_sim/
CMD ["ipmi_sim", "-c", "/etc/ipmi_sim/lan.conf", "-f", "/etc/ipmi_sim/sim.emu", "-s", "/tmp", "-n"]
