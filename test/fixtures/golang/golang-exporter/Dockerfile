FROM golang:latest
WORKDIR /app
COPY main.go .
RUN go mod init app && go get github.com/prometheus/client_golang@latest && go mod tidy && go build -o /usr/local/bin/app .
CMD ["app"]
