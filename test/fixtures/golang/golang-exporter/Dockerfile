FROM golang:1.27
WORKDIR /app
COPY main.go .
RUN go mod init app && go get github.com/prometheus/client_golang@v1.25.0 && go mod tidy && go build -o /usr/local/bin/app .
CMD ["app"]
