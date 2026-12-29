# Runs after "gitlab-ctl reconfigure": seeds data, then sends a few requests.
gitlab-rails runner /fixture/seed.rb
for _ in $(seq 20); do
  curl -s -o /dev/null http://localhost/users/sign_in
  # a bad runner token counts as a runner authentication failure
  curl -s -o /dev/null -X POST -d token=fixture-bad-token http://localhost/api/v4/jobs/request
  sleep 3
done
