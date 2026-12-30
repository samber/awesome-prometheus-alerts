# No public image ships OpenResty with nginx-lua-prometheus.
FROM openresty/openresty:bookworm-fat

ARG LIB=https://raw.githubusercontent.com/knyar/nginx-lua-prometheus/main
ADD --chmod=644 $LIB/prometheus.lua $LIB/prometheus_keys.lua $LIB/prometheus_resty_counter.lua /usr/local/openresty/site/lualib/
