FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .

RUN useradd --system --uid 1001 --create-home lti && chown -R lti:lti /app
USER lti
EXPOSE 4000
CMD ["npm", "run", "start"]
