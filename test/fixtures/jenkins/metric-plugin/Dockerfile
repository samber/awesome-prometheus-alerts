# No public image ships the Prometheus metrics plugin.
FROM jenkins/jenkins:2.580.3-lts-jdk21

RUN jenkins-plugin-cli --plugins \
    prometheus:886.v7c990f6321f3 \
    junit:1458.1460.vd53b_087eeb_2c
COPY seed.groovy /usr/share/jenkins/ref/init.groovy.d/seed.groovy
