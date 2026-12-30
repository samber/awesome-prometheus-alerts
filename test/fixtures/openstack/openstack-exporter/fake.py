# Fake Keystone, Nova, Neutron, Cinder, Octavia and Placement APIs for openstack-exporter.
# Shapes follow the exporter's recorded responses (exporters/fixtures/ in openstack-exporter 1.7.0).
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

PORT = 5000
BASE = f"http://fake-openstack:{PORT}"
TENANT = "0c4e939acacf4376bdcd1129f1a054ad"


def endpoint(kind, path):
    return {"type": kind, "name": kind, "id": kind,
            "endpoints": [{"id": kind, "interface": "public", "region": "RegionOne",
                           "region_id": "RegionOne", "url": BASE + path}]}


TOKEN = {"token": {"methods": ["password"], "expires_at": "2099-01-01T00:00:00.000000Z", "catalog": [
    endpoint("identity", "/identity"), endpoint("compute", "/compute"), endpoint("network", "/neutron"),
    endpoint("volumev3", "/volumes"), endpoint("load-balancer", "/loadbalancer"), endpoint("placement", "/placement"),
]}}


def server(uid, status):
    return {"id": uid, "name": f"vm-{uid}", "status": status, "tenant_id": TENANT, "user_id": "u1",
            "hostId": "h1", "OS-EXT-AZ:availability_zone": "nova",
            "OS-EXT-SRV-ATTR:hypervisor_hostname": "compute1", "OS-EXT-SRV-ATTR:instance_name": uid,
            "flavor": {"original_name": "m1.small"}, "addresses": {}}


def volume(uid, status):
    return {"id": uid, "name": f"vol-{uid}", "status": status, "size": 10, "bootable": "false",
            "availability_zone": "nova", "os-vol-tenant-attr:tenant_id": TENANT, "user_id": "u1",
            "volume_type": "ssd", "attachments": []}


def inventory(total, ratio):
    return {"total": total, "allocation_ratio": ratio, "reserved": 0}


ROUTES = {
    # keystone
    "/identity/v3/projects": {"projects": [{"id": TENANT, "name": "demo", "domain_id": "default"}], "links": {}},
    "/identity/v3/domains": {"domains": [{"id": "default", "name": "Default"}], "links": {}},
    "/identity/v3/users": {"users": [], "links": {}},
    "/identity/v3/groups": {"groups": [], "links": {}},
    "/identity/v3/regions": {"regions": [{"id": "RegionOne"}], "links": {}},
    # nova
    "/compute": {"versions": [{"id": "v2.1", "status": "CURRENT", "version": "2.87", "min_version": "2.1",
                               "links": [{"rel": "self", "href": BASE + "/compute/v2.1/"}]}]},
    "/compute/v2.1": {"version": {"id": "v2.1", "status": "CURRENT", "version": "2.87", "min_version": "2.1"}},
    "/compute/os-services": {"services": [
        {"id": 1, "binary": "nova-compute", "host": "compute1", "state": "up", "status": "enabled",
         "zone": "nova", "disabled_reason": None},
        {"id": 2, "binary": "nova-compute", "host": "compute2", "state": "down", "status": "enabled",
         "zone": "nova", "disabled_reason": None}]},
    "/compute/os-hypervisors/detail": {"hypervisors": [
        {"id": 1, "hypervisor_hostname": "compute1", "cpu_info": "{}", "hypervisor_version": 1000,
         "service": {"host": "compute1", "id": 1}, "vcpus": 16, "vcpus_used": 15, "memory_mb": 65536,
         "memory_mb_used": 61440, "local_gb": 1000, "local_gb_used": 950, "free_disk_gb": 50,
         "running_vms": 3, "current_workload": 0, "state": "up", "status": "enabled"}]},
    "/compute/os-aggregates": {"aggregates": [
        {"id": 1, "name": "ssd", "availability_zone": "nova", "hosts": ["compute1"], "metadata": {}}]},
    "/compute/flavors/detail": {"flavors": [
        {"id": "1", "name": "m1.small", "vcpus": 1, "ram": 2048, "disk": 20,
         "os-flavor-access:is_public": True}]},
    "/compute/os-availability-zone": {"availabilityZoneInfo": [{"zoneName": "nova", "zoneState": {"available": True}}]},
    "/compute/os-security-groups": {"security_groups": []},
    # two ERROR servers: their summed status value shows what sum() really counts
    "/compute/servers/detail": {"servers": [server("a", "ACTIVE"), server("b", "ERROR"), server("c", "ERROR")]},
    "/compute/limits": {"limits": {"absolute": {
        "maxTotalCores": 20, "totalCoresUsed": 19, "maxTotalRAMSize": 51200, "totalRAMUsed": 48000,
        "maxTotalInstances": 10, "totalInstancesUsed": 10}, "rate": []}},
    "/compute/os-simple-tenant-usage": {"tenant_usages": []},
    # neutron
    "/neutron": {"versions": [{"id": "v2.0", "status": "CURRENT",
                               "links": [{"rel": "self", "href": BASE + "/neutron/v2.0/"}]}]},
    "/neutron/v2.0/agents": {"agents": [
        {"id": "ag1", "host": "net1", "binary": "neutron-openvswitch-agent", "alive": True,
         "admin_state_up": True, "availability_zone": None},
        {"id": "ag2", "host": "net2", "binary": "neutron-l3-agent", "alive": False,
         "admin_state_up": True, "availability_zone": "nova"}]},
    "/neutron/v2.0/floatingips": {"floatingips": [
        {"id": "fip1", "floating_ip_address": "203.0.113.10", "fixed_ip_address": "10.0.0.3",
         "status": "DOWN", "project_id": TENANT, "floating_network_id": "n1", "router_id": "r1"}]},
    "/neutron/v2.0/networks": {"networks": []},
    "/neutron/v2.0/security-groups": {"security_groups": []},
    "/neutron/v2.0/subnets": {"subnets": []},
    "/neutron/v2.0/subnetpools": {"subnetpools": []},
    "/neutron/v2.0/ports": {"ports": [
        {"id": "p1", "status": "ACTIVE", "fixed_ips": [], "network_id": "n1", "admin_state_up": True}]},
    "/neutron/v2.0/network-ip-availabilities": {"network_ip_availabilities": [
        {"network_id": "n1", "network_name": "private", "project_id": TENANT, "total_ips": 253, "used_ips": 240,
         "subnet_ip_availability": [{"cidr": "10.0.0.0/24", "ip_version": 4, "subnet_id": "s1",
                                     "subnet_name": "private-subnet", "total_ips": 253, "used_ips": 240}]}]},
    "/neutron/v2.0/routers": {"routers": [
        {"id": "r1", "name": "router1", "status": "ERROR", "admin_state_up": True, "project_id": TENANT,
         "external_gateway_info": {"network_id": "n1"}}]},
    "/neutron/v2.0/routers/r1/l3-agents": {"agents": []},
    # cinder
    "/volumes": {"versions": [{"id": "v3.0", "status": "CURRENT", "version": "3.64", "min_version": "3.0",
                               "links": [{"rel": "self", "href": BASE + "/volumes/v3/"}]}]},
    "/volumes/os-services": {"services": [
        {"binary": "cinder-volume", "host": "storage1@lvm", "state": "down", "status": "enabled",
         "zone": "nova", "disabled_reason": None}]},
    "/volumes/volumes/detail": {"volumes": [volume("v1", "available"), volume("v2", "error"),
                                            volume("v3", "error_deleting")]},
    "/volumes/snapshots": {"snapshots": []},
    "/volumes/snapshots/detail": {"snapshots": []},
    "/volumes/scheduler-stats/get_pools": {"pools": [{"name": "storage1@lvm#pool", "capabilities": {
        "volume_backend_name": "lvm", "vendor_name": "Open Source",
        "free_capacity_gb": 50, "total_capacity_gb": 1000}}]},
    f"/volumes/os-quota-sets/{TENANT}": {"quota_set": {
        "id": TENANT, "gigabytes": {"in_use": 950, "limit": 1000, "reserved": 0},
        "backup_gigabytes": {"in_use": 0, "limit": 1000, "reserved": 0}}},
    # octavia: one DEGRADED and one ERROR load balancer
    "/loadbalancer": {"versions": [{"id": "v2.0", "status": "CURRENT",
                                    "links": [{"rel": "self", "href": BASE + "/loadbalancer/v2.0/"}]}]},
    "/loadbalancer/v2.0/lbaas/loadbalancers": {"loadbalancers": [
        {"id": f"lb-{s.lower()}", "name": f"lb-{s.lower()}", "project_id": TENANT, "operating_status": s,
         "provisioning_status": "ACTIVE", "provider": "amphora", "vip_address": "10.0.0.5"}
        for s in ("ONLINE", "DEGRADED", "ERROR")]},
    "/loadbalancer/v2.0/lbaas/pools": {"pools": []},
    "/loadbalancer/v2.0/octavia/amphorae": {"amphorae": []},
    # placement
    "/placement": {"versions": [{"id": "v1.0", "status": "CURRENT", "max_version": "1.39", "min_version": "1.0",
                                 "links": [{"rel": "self", "href": ""}]}]},
    "/placement/resource_providers": {"resource_providers": [{"uuid": "rp1", "name": "compute1"}]},
    "/placement/resource_providers/rp1/inventories": {"inventories": {
        "VCPU": inventory(16, 4.0), "MEMORY_MB": inventory(65536, 1.0), "DISK_GB": inventory(1000, 1.0)}},
    "/placement/resource_providers/rp1/usages": {"usages": {"VCPU": 60, "MEMORY_MB": 61440, "DISK_GB": 950}},
}


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, body, headers=()):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if self.path.endswith("/auth/tokens"):
            self.reply(201, TOKEN, [("X-Subject-Token", "fake-token")])
        else:
            self.reply(404, {})

    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path.rstrip("/")
        if path == f"/volumes/os-quota-sets/{TENANT}" and "usage=true" not in url.query:
            # without usage=true, Cinder returns the limits as plain integers
            usage = ROUTES[path]["quota_set"]
            self.reply(200, {"quota_set": {k: v["limit"] if isinstance(v, dict) else v for k, v in usage.items()}})
        elif path in ROUTES:
            self.reply(200, ROUTES[path])
        else:
            self.reply(404, {})


ThreadingHTTPServer(("", PORT), Handler).serve_forever()
