set -ex
IP=$(hostname -i)
FSID=$(uuidgen)
# Authentication is off: nothing but the metrics port leaves the container.
cat > /etc/ceph/ceph.conf <<CONF
[global]
fsid = $FSID
mon_host = $IP
auth_cluster_required = none
auth_service_required = none
auth_client_required = none
osd_objectstore = memstore
memstore_device_bytes = 536870912
osd_crush_chooseleaf_type = 0
osd_pool_default_size = 3
CONF
if [ ! -d /var/lib/ceph/mon/ceph-a/store.db ]; then
  monmaptool --create --add a "$IP" --fsid "$FSID" /tmp/monmap
  mkdir -p /var/lib/ceph/mon/ceph-a
  ceph-mon --mkfs -i a --monmap /tmp/monmap
fi
ceph-mon -i a
mkdir -p /var/lib/ceph/mgr/ceph-x
ceph-mgr -i x
for id in 0 1 2; do
  ceph osd create
  mkdir -p /var/lib/ceph/osd/ceph-$id
  ceph-osd -i $id --mkfs
  ceph-osd -i $id
done
ceph mgr module enable prometheus
ceph osd pool create fixture 8
ceph osd pool application enable fixture rados
rados -p fixture put ceph.conf /etc/ceph/ceph.conf
exec sleep infinity
