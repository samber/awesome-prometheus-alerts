FROM nginx:latest AS certs
WORKDIR /certs
# A throwaway CA, one server certificate, and a "good" OCSP response to staple: without it
# ssl_exporter emits no ssl_ocsp_response_status.
RUN openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=Fixture CA" -keyout ca.key -out ca.crt \
 && openssl req -newkey rsa:2048 -nodes -subj "/CN=nginx" -keyout tls.key -out tls.csr \
 && printf 'subjectAltName=DNS:nginx\n' > ext.cnf \
 && openssl x509 -req -in tls.csr -CA ca.crt -CAkey ca.key -set_serial 0x1000 -days 365 -extfile ext.cnf -out tls.crt \
 && printf 'V\t491231235959Z\t\t1000\tunknown\t/CN=nginx\n' > index.txt \
 && openssl ocsp -issuer ca.crt -cert tls.crt -reqout ocsp.req \
 && openssl ocsp -index index.txt -CA ca.crt -rsigner ca.crt -rkey ca.key -reqin ocsp.req -respout ocsp.der -ndays 3650

FROM nginx:latest AS nginx
COPY --from=certs /certs/tls.crt /certs/tls.key /certs/ocsp.der /etc/nginx/
COPY nginx.conf /etc/nginx/conf.d/default.conf

FROM ribbybibby/ssl-exporter:latest AS exporter
COPY --from=certs /certs/ca.crt /etc/fixture-ca.crt
