#!/bin/sh
# Fake Junos CLI: only the interface command has data, every other command returns an empty reply.
case "$SSH_ORIGINAL_COMMAND" in
  "show interfaces extensive"*) cat /interfaces.xml ;;
  *) echo '<rpc-reply></rpc-reply>' ;;
esac
