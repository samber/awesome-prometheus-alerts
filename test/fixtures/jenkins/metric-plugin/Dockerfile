# No public image ships the Prometheus metrics plugin.
FROM jenkins/jenkins:latest

RUN jenkins-plugin-cli --plugins \
    prometheus \
    junit
COPY seed.groovy /usr/share/jenkins/ref/init.groovy.d/seed.groovy
