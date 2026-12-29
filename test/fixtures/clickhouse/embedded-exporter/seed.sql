CREATE TABLE IF NOT EXISTS default.events ON CLUSTER fixture (id UInt64)
    ENGINE = ReplicatedMergeTree('/clickhouse/tables/events', '{replica}') ORDER BY id;
INSERT INTO default.events SELECT number FROM numbers(1000);
SYSTEM SYNC REPLICA ON CLUSTER fixture default.events;
