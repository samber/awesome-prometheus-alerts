FROM ruby:latest
RUN gem install sidekiq
COPY worker.rb /worker.rb
CMD ["sidekiq", "-r", "/worker.rb", "-c", "1"]
