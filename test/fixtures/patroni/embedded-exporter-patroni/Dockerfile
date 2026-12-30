# No official Patroni image exists: add Patroni to the official PostgreSQL one.
FROM postgres:latest
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3-pip python3-psycopg \
    && pip install --no-cache-dir --break-system-packages "patroni[etcd3]"
USER postgres
ENTRYPOINT ["patroni", "/etc/patroni.yml"]
