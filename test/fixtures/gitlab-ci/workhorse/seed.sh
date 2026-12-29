# Runs after "gitlab-ctl reconfigure": sends requests through Workhorse.
for _ in $(seq 60); do
  curl -s -o /dev/null http://localhost/users/sign_in
  curl -s -o /dev/null http://localhost/api/v4/version
  sleep 2
done
