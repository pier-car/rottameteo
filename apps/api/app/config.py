"""Configurazione da variabili d'ambiente — vedi ARCHITECTURE.md §11."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = ""
    copernicusmarine_service_username: str = ""
    copernicusmarine_service_password: str = ""
    open_meteo_api_key: str = ""

    # Stessa chiave di apps/web (BETTER_AUTH_SECRET): firma/verifica i cookie di sessione.
    # Il prefisso del cookie ("bdr") è fissato nel codice sia qui (app/auth.py) sia in
    # apps/web/lib/auth.ts: non è pensato per variare per ambiente, quindi non è qui.
    better_auth_secret: str = ""

    upstash_redis_rest_url: str = ""
    upstash_redis_rest_token: str = ""
    healthchecks_ping_url: str = ""
    sentry_dsn: str = ""
    site_url: str = "http://localhost:3000"

    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_pro: str = ""

    refresh_cron_utc: str = "07:30,13:30,21:30,01:30"

    # Routes shown on the public site and served by the API. The database holds more
    # corridors (seeded in Phase 0); only these are exposed until they are verified end
    # to end. Comma-separated route slugs; an empty value exposes every active route.
    public_route_slugs: str = "porto-torres-genova,genova-porto-torres"

    @property
    def public_route_slug_list(self) -> list[str]:
        return [s.strip() for s in self.public_route_slugs.split(",") if s.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
