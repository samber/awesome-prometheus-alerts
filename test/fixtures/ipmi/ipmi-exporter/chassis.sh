#!/bin/sh
# ipmi_sim calls "<script> 0x20 get <item>..." to read the chassis state.
for item in "$@"; do
  case $item in
    power) echo "power:1" ;;
    boot) echo "boot:none" ;;
  esac
done
