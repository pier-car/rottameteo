"""Configurazione da variabili d'ambiente — vedi ARCHITECTURE.md §11."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = ""
    copernicusmarine_service_username: str = ""
    copernicusmarine_service_password: str = ""
    open_meteo_api_key: str = ""
    upstash_redis_rest_url: str = ""
    upstash_redis_rest_token: str = ""
    healthchecks_ping_url: str = ""
    sentry_dsn: str = ""
    site_url: str = "http://localhost:3000"
    api_base_url: str = "http://localhost:8000"
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_pro: str = ""
    refresh_cron_utc: str = "07:30,13:30,21:30,01:30"


@lru_cache
def get_settings() -> Settings:
    return Settings()
