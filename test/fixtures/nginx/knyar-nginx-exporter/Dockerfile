# No public image ships OpenResty with nginx-lua-prometheus.
FROM openresty/openresty:1.31.9.1-2-bookworm-fat

ARG LIB=https://raw.githubusercontent.com/knyar/nginx-lua-prometheus/0.20260912
ADD --chmod=644 $LIB/prometheus.lua $LIB/prometheus_keys.lua $LIB/prometheus_resty_counter.lua /usr/local/openresty/site/lualib/
