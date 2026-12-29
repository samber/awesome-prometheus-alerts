package main

import (
	"log"
	"net/http"
	"time"

	"github.com/prometheus/client_golang/prometheus/promhttp"
)

var sink []byte

func main() {
	go func() {
		for range time.Tick(10 * time.Millisecond) {
			sink = make([]byte, 1<<20) // allocate 1 MiB to trigger GC cycles
		}
	}()
	http.Handle("/metrics", promhttp.Handler())
	log.Fatal(http.ListenAndServe(":8080", nil))
}
