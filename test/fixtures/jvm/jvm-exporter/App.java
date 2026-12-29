import io.prometheus.metrics.exporter.httpserver.HTTPServer;
import io.prometheus.metrics.instrumentation.jvm.JvmMetrics;
import java.nio.ByteBuffer;

public class App {
  public static void main(String[] args) throws Exception {
    JvmMetrics.builder().register();
    HTTPServer.builder().port(9400).buildAndStart();
    ByteBuffer direct = ByteBuffer.allocateDirect(1 << 20); // fills the "direct" buffer pool
    while (true) {
      byte[] garbage = new byte[1 << 20]; // allocations for the GC
      Thread.sleep(10);
    }
  }
}
