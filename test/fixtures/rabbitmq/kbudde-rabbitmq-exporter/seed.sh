#!/bin/bash
set -e
admin() { rabbitmqadmin --host rabbit-1 --username admin --password fake-password "$@"; }

admin declare exchange --name my-exchange --type direct
for q in my-queue my-dead-letter-queue; do
  admin declare queue --name "$q"
  admin declare binding --source my-exchange --destination-type queue --destination "$q" --routing-key "$q"
  # The head message timestamp only exists when the publisher sets the timestamp property.
  admin publish message --exchange my-exchange --routing-key "$q" --payload fixture \
    --properties "{\"timestamp\":$(date +%s)}"
done
