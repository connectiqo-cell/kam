# ---- Build stage ----
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Vite inlines VITE_* variables into the JS bundle at build time, so they
# must be passed as build args (not runtime env). The anon key is public by
# design (it ends up in the browser); access control is enforced by RLS.
ARG VITE_SUPABASE_URL_PRODUCTION
ARG VITE_SUPABASE_ANON_KEY_PRODUCTION
RUN test -n "$VITE_SUPABASE_URL_PRODUCTION" && test -n "$VITE_SUPABASE_ANON_KEY_PRODUCTION" \
  || (echo "Missing VITE_SUPABASE_URL_PRODUCTION / VITE_SUPABASE_ANON_KEY_PRODUCTION build args" && exit 1)
ENV VITE_SUPABASE_URL_PRODUCTION=$VITE_SUPABASE_URL_PRODUCTION \
    VITE_SUPABASE_ANON_KEY_PRODUCTION=$VITE_SUPABASE_ANON_KEY_PRODUCTION

RUN npm run build

# ---- Serve stage ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
