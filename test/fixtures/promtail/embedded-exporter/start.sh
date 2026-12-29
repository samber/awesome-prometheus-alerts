# Writes the tailed file inside the Promtail container, so no shared volume is needed.
(while true; do echo "fixture line $(date +%s)" >> /tmp/fixture.log; sleep 1; done) &
exec /usr/bin/promtail -config.file=/etc/promtail/fixture.yaml
