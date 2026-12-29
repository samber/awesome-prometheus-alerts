#!/bin/sh
# Fake smartctl: answers "--scan --json" and "--json ... <device>" like smartmontools 7.4.
for last in "$@"; do :; done
case "$*" in
  *--scan*)
    cat <<'JSON'
{"smartctl":{"version":[7,4],"exit_status":0},"devices":[
 {"name":"/dev/nvme0","info_name":"/dev/nvme0","type":"nvme","protocol":"NVMe"},
 {"name":"/dev/sda","info_name":"/dev/sda [SAT]","type":"sat","protocol":"ATA"}]}
JSON
    exit 0 ;;
esac
case "$last" in
  */nvme0*|nvme0*)
    cat <<'JSON'
{"json_format_version":[1,0],"smartctl":{"version":[7,4],"exit_status":0},
 "device":{"name":"/dev/nvme0","type":"nvme","protocol":"NVMe"},
 "model_name":"FAKE NVMe 1TB","serial_number":"FAKE0001","firmware_version":"1.0",
 "user_capacity":{"blocks":1953525168,"bytes":1000204886016},"logical_block_size":512,"physical_block_size":512,
 "smart_status":{"passed":true,"nvme":{"value":0}},
 "nvme_smart_health_information_log":{"critical_warning":0,"temperature":38,"available_spare":100,
  "available_spare_threshold":10,"percentage_used":1,"data_units_read":1000,"data_units_written":1000,
  "media_errors":0,"num_err_log_entries":0,"power_on_hours":100,"power_cycles":5},
 "temperature":{"current":38},"power_on_time":{"hours":100},"power_cycle_count":5,
 "nvme_composite_temperature_threshold":{"warning":80,"critical":85}}
JSON
    ;;
  *)
    cat <<'JSON'
{"json_format_version":[1,0],"smartctl":{"version":[7,4],"exit_status":0},
 "device":{"name":"/dev/sda","type":"sat","protocol":"ATA"},
 "model_name":"FAKE SATA SSD","model_family":"Fake","serial_number":"FAKE0002","firmware_version":"1.0",
 "user_capacity":{"blocks":1953525168,"bytes":1000204886016},"logical_block_size":512,"physical_block_size":4096,
 "rotation_rate":0,"form_factor":{"name":"2.5 inches"},
 "interface_speed":{"max":{"sata_value":14,"string":"6.0 Gb/s","units_per_second":60,"bits_per_unit":100000000},
  "current":{"sata_value":3,"string":"6.0 Gb/s","units_per_second":60,"bits_per_unit":100000000}},
 "smart_status":{"passed":true},
 "ata_smart_attributes":{"table":[{"id":194,"name":"Temperature_Celsius","value":65,"worst":50,"thresh":0,
  "flags":{"string":"-O---K "},"raw":{"value":35,"string":"35"}}]},
 "temperature":{"current":35,"drive_trip":70},"power_on_time":{"hours":100},"power_cycle_count":5}
JSON
    ;;
esac
