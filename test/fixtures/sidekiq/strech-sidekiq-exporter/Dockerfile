FROM ruby:3.4
RUN gem install sidekiq -v 8.1.8
COPY worker.rb /worker.rb
CMD ["sidekiq", "-r", "/worker.rb", "-c", "1"]
