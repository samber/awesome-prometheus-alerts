# Runs after "gitlab-ctl reconfigure": creates a repository, then clones it.
gitlab-rails runner /fixture/seed.rb
for i in $(seq 5); do
  git clone -q http://localhost/root/fixture.git /tmp/clone$i
done
