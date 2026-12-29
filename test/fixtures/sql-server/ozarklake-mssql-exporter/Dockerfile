# The Ozarklake fork publishes no image and no release: build its last commit, as its own Dockerfile does.
FROM node:12.22-bullseye
WORKDIR /app
ADD https://github.com/Ozarklake/prometheus-mssql-exporter/archive/67336b2dd88f14cd41e02eaebddcc8793610d7e6.tar.gz /tmp/src.tar.gz
RUN tar -xzf /tmp/src.tar.gz --strip-components=1 -C /app \
  # The lockfile points to a mirror whose certificate expired: fetch the same tarballs, same hashes, from npm.
  && sed -i -E "s#registry.npm.taobao.org/(@[^/]+/)?([^/]+)/download/(@[^/]+/)?#registry.npmjs.org/\1\2/-/#" yarn.lock \
  && yarn install --production --frozen-lockfile
CMD ["node", "index.js"]
