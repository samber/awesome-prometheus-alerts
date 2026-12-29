// Initiates the replica set once. The legacy shell returns ok: 0 instead of throwing when it is not initialized.
if (!rs.status().ok) {
  rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "mongo-a:27017", priority: 2 }, { _id: 1, host: "mongo-b:27017" }] });
}
