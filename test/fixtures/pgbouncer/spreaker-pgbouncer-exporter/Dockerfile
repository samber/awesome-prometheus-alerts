# No official PgBouncer image exists: install the PGDG package on the official PostgreSQL one.
FROM postgres:latest
RUN apt-get update && apt-get install -y --no-install-recommends pgbouncer
USER postgres
ENTRYPOINT ["pgbouncer", "/etc/fixture/pgbouncer.ini"]
