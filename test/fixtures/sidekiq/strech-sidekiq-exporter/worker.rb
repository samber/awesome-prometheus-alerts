require "sidekiq"

class SlowJob
  include Sidekiq::Job

  def perform
    sleep 5
  end
end

# A backlog on one slow thread keeps the queue size and latency above zero.
Sidekiq.configure_server do |config|
  config.on(:startup) { 500.times { SlowJob.perform_async } }
end
