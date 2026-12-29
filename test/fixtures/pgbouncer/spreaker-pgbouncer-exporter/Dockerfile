# No official PgBouncer image exists: install the PGDG package on the official PostgreSQL one.
FROM postgres:18.7
RUN apt-get update && apt-get install -y --no-install-recommends pgbouncer
USER postgres
ENTRYPOINT ["pgbouncer", "/etc/fixture/pgbouncer.ini"]
