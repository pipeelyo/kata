# Postgres 17 con pg_cron, solo para local y CI (en producción lo trae Supabase).
FROM postgres:17-bookworm
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-17-cron \
  && rm -rf /var/lib/apt/lists/*
# El entrypoint oficial admite arrancar ya como postgres: sin privilegios de root.
USER postgres
CMD ["postgres", "-c", "shared_preload_libraries=pg_cron", "-c", "cron.database_name=kata", "-c", "cron.use_background_workers=on"]
