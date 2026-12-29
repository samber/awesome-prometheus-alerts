FROM debian:trixie
RUN apt-get update && apt-get install -y --no-install-recommends openssh-server
RUN useradd fixture && echo 'fixture:fixture-fake-password' | chpasswd && mkdir -p /run/sshd
COPY --chmod=755 cli.sh /cli.sh
COPY interfaces.xml /interfaces.xml
CMD ["/usr/sbin/sshd", "-D", "-e", "-o", "PasswordAuthentication=yes", "-o", "ForceCommand=/cli.sh"]
