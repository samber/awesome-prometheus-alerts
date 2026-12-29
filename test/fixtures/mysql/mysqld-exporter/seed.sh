#!/bin/sh
# Fails until both servers answer: compose restarts it.
set -e
export MYSQL_PWD=fake-password

mysql -h primary -uroot -e "SELECT 1"
mysql -h replica -uroot <<'SQL'
STOP REPLICA;
CHANGE REPLICATION SOURCE TO SOURCE_HOST='primary', SOURCE_USER='root', SOURCE_PASSWORD='fake-password',
  SOURCE_AUTO_POSITION=1, GET_SOURCE_PUBLIC_KEY=1;
START REPLICA;
SQL
mysql -h primary -uroot <<'SQL'
CREATE DATABASE IF NOT EXISTS heartbeat;
CREATE TABLE IF NOT EXISTS heartbeat.heartbeat (ts varchar(26) NOT NULL, server_id int unsigned NOT NULL PRIMARY KEY);
REPLACE INTO heartbeat.heartbeat VALUES (DATE_FORMAT(NOW(6), '%Y-%m-%dT%H:%i:%s.%f'), @@server_id);
SQL
