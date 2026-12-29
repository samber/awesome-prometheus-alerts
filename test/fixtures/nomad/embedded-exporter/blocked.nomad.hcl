job "blocked" {
  constraint {
    attribute = "${attr.kernel.name}"
    value     = "does-not-exist"
  }
  group "sleep" {
    task "sleep" {
      driver = "raw_exec"
      config {
        command = "/bin/sleep"
        args    = ["86400"]
      }
    }
  }
}
