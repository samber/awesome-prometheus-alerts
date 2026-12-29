# Speaks the text protocol over bash /dev/tcp: one item stored, one hit and one miss.
set -e
exec 3<>/dev/tcp/memcached/11211
printf 'set key 0 0 5\r\nvalue\r\nget key\r\nget missing\r\nquit\r\n' >&3
cat <&3
