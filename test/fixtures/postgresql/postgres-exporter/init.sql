-- Runs once, when the data directory of the primary is created.
CREATE TABLE items (id serial PRIMARY KEY, name text);
INSERT INTO items (name) SELECT md5(i::text) FROM generate_series(1, 20000) i;
CREATE INDEX items_name_idx ON items (name);
UPDATE items SET name = 'updated' WHERE id <= 1000;
ANALYZE items;
SELECT pg_create_physical_replication_slot('unused');
