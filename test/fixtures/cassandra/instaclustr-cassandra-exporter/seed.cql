CREATE KEYSPACE IF NOT EXISTS demo WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1};
CREATE TABLE IF NOT EXISTS demo.items (id int, c int, v text, PRIMARY KEY (id, c));
INSERT INTO demo.items (id, c, v) VALUES (1, 1, 'a');
INSERT INTO demo.items (id, c, v) VALUES (1, 2, 'b');
DELETE FROM demo.items WHERE id = 1 AND c = 2;
SELECT * FROM demo.items WHERE id = 1;
