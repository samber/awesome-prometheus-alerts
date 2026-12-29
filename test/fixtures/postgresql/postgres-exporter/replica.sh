#!/bin/bash
# Clones the primary, then runs as a hot standby. Fails until the primary accepts connections.
set -e
pg_basebackup -h primary -U postgres -D /tmp/data -R -X stream
chmod 700 /tmp/data
exec postgres -D /tmp/data
