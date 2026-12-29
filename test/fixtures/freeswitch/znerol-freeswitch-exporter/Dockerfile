FROM python:3.13.7-bookworm
RUN pip install --no-cache-dir prometheus-freeswitch-exporter==1.0.1
CMD ["freeswitch_exporter", "/etc/esl.yml", "9724"]
