FROM python:latest
RUN pip install --no-cache-dir prometheus-freeswitch-exporter
CMD ["freeswitch_exporter", "/etc/esl.yml", "9724"]
