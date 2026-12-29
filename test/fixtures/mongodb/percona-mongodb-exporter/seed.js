// Initiates the replica set once; a restart finds it already done.
try {
  rs.status();
} catch (e) {
  rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "mongo-a:27017", priority: 2 }, { _id: 1, host: "mongo-b:27017" }] });
}
