FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/visual
COPY agent/visual/package.json agent/visual/package-lock.json ./
RUN npm ci --no-audit --no-fund && npx playwright install --with-deps chromium && rm -rf /var/lib/apt/lists/* /root/.npm
COPY agent/visual/playwright.config.mjs agent/visual/check.mjs agent/visual/serve.mjs agent/visual/form.spec.mjs ./
COPY agent/visual/baselines ./baselines
COPY agent/cloud/operation.mjs /opt/minion/operation.mjs
WORKDIR /tmp
USER 1000:1000
ENTRYPOINT ["sleep", "infinity"]
