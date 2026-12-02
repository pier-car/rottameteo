"""Verifica della firma dei cookie di sessione di Better Auth (app/auth.py).

L'algoritmo è stato letto dal pacchetto `better-call` installato in apps/web
(node_modules/better-call/dist/crypto.mjs), non ricostruito a memoria — questi
test fissano quella lettura con un vettore indipendente e con i casi di
manomissione che contano per la sicurezza.
"""

import base64
import hashlib
import hmac
from urllib.parse import quote

from app.auth import _verify_and_extract_token

SECRET = "test-secret-do-not-use-in-prod"


def _sign(token: str, secret: str = SECRET) -> str:
    """Stesso algoritmo di better-call/crypto.mjs: HMAC-SHA256, base64 standard."""
    signature = hmac.new(secret.encode(), token.encode(), hashlib.sha256).digest()
    return base64.b64encode(signature).decode()


def _cookie_value(token: str, secret: str = SECRET) -> str:
    return quote(f"{token}.{_sign(token, secret)}")


def test_valid_signature_returns_token():
    cookie = _cookie_value("session-token-abc123")
    assert _verify_and_extract_token(cookie, SECRET) == "session-token-abc123"


def test_wrong_secret_is_rejected():
    cookie = _cookie_value("session-token-abc123", secret="right-secret")
    assert _verify_and_extract_token(cookie, "wrong-secret") is None


def test_tampered_token_is_rejected():
    valid = _cookie_value("session-token-abc123")
    # Si prende una firma valida e si cambia il token senza rifirmare.
    _, signature = valid.rsplit(".", 1)
    tampered = f"{quote('attacker-controlled-token')}.{signature}"
    assert _verify_and_extract_token(tampered, SECRET) is None


def test_malformed_cookie_without_separator_is_rejected():
    assert _verify_and_extract_token("nosignaturehere", SECRET) is None


def test_malformed_base64_signature_does_not_raise():
    assert _verify_and_extract_token("token.not-valid-base64!!!", SECRET) is None


def test_token_with_dots_uses_last_separator():
    """Un token che contiene punti non deve confondere il parsing: si taglia
    sull'ultimo '.', esattamente come fa better-call lato Node."""
    token = "a.b.c"
    cookie = _cookie_value(token)
    assert _verify_and_extract_token(cookie, SECRET) == token
