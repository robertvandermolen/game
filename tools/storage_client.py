"""Small, dependency-free client for the Apps Script storage API.

Secrets go only in HTTPS request bodies. This module never logs requests.
"""

from __future__ import annotations

import json
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

SPORTS = ("basketball", "soccer", "baseball", "softball", "volleyball")
CODE_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}\Z")
GAME_PATTERN = re.compile(r"league-[0-9]{3}\Z")
TRUSTED_HOSTS = {"script.google.com", "script.googleusercontent.com"}
MAX_RESPONSE_BYTES = 128 * 1024


class ConfigurationError(ValueError):
    """A local setting needs attention."""


class TransportError(RuntimeError):
    """The response, and therefore a mutation's outcome, is not confirmed."""


class ApiError(RuntimeError):
    def __init__(self, code: str, message: str, retryable: bool = False):
        super().__init__(f"{code}: {message}")
        self.code = code
        self.message = message
        self.retryable = retryable


def validate_api_url(value: str) -> str:
    """Accept only a stable, anonymous Apps Script /exec deployment URL."""
    parsed = urllib.parse.urlsplit(value)
    if (
        parsed.scheme != "https"
        or parsed.netloc != "script.google.com"
        or not re.fullmatch(r"/macros/s/[A-Za-z0-9_-]+/exec", parsed.path)
        or parsed.query
        or parsed.fragment
    ):
        raise ConfigurationError(
            "Use the HTTPS https://script.google.com/macros/s/DEPLOYMENT_ID/exec "
            "URL, without query parameters or a fragment."
        )
    return value


def validate_code(value: str) -> str:
    if not isinstance(value, str) or not CODE_PATTERN.fullmatch(value):
        raise ConfigurationError("An access code must be a generated 43-character code.")
    return value


def validate_game_id(value: str) -> str:
    if not isinstance(value, str) or not GAME_PATTERN.fullmatch(value):
        raise ConfigurationError("Use a fictional game ID in the form league-001.")
    return value


def validate_record(value: Any) -> dict[str, Any]:
    expected = {"gameId", "sport", "version", "updatedAt"}
    if not isinstance(value, dict) or set(value) != expected:
        raise TransportError("The server returned an unexpected record shape.")
    try:
        validate_game_id(value["gameId"])
    except ConfigurationError as error:
        raise TransportError("The server returned an invalid game ID.") from error
    if value["sport"] is not None and value["sport"] not in SPORTS:
        raise TransportError("The server returned an invalid sport.")
    if type(value["version"]) is not int or value["version"] < 0:
        raise TransportError("The server returned an invalid record version.")
    if not isinstance(value["updatedAt"], str) or not value["updatedAt"]:
        raise TransportError("The server returned an invalid update time.")
    return value


def new_request(action: str, **fields: Any) -> dict[str, Any]:
    return {"apiVersion": 1, "action": action, "requestId": str(uuid.uuid4()), **fields}


class GoogleRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Follow ContentService redirects, while refusing login/unrelated hosts."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urllib.parse.urlsplit(newurl)
        if (
            parsed.scheme != "https"
            or parsed.netloc not in TRUSTED_HOSTS
            or parsed.username
            or parsed.password
        ):
            raise TransportError(
                "Google redirected outside the API hosts. Confirm the web app "
                "executes as you and allows Anyone (anonymous access)."
            )
        # POST 301/302/303 becomes GET, as required for ContentService's
        # one-time response URL. A redirected POST body is never resent.
        if req.get_method() == "POST" and code in (307, 308):
            raise TransportError("Refused a redirect that would resend a credential body.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def tls_context() -> ssl.SSLContext:
    # Python.org macOS installations may not have run Install Certificates.
    # Use the OS trust bundle where available; never disable verification.
    system_bundle = Path("/etc/ssl/cert.pem")
    if sys.platform == "darwin" and system_bundle.is_file():
        return ssl.create_default_context(cafile=str(system_bundle))
    return ssl.create_default_context()


class ApiClient:
    def __init__(self, api_url: str, opener=None, timeout: float = 45):
        self.api_url = validate_api_url(api_url)
        self.timeout = timeout
        self.opener = opener or urllib.request.build_opener(
            GoogleRedirectHandler(), urllib.request.HTTPSHandler(context=tls_context())
        )

    def send(self, request: dict[str, Any]) -> dict[str, Any]:
        body = json.dumps(request, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
        if len(body) > 16 * 1024:
            raise ConfigurationError("The request exceeds the 16 KiB API limit.")
        http_request = urllib.request.Request(
            self.api_url,
            data=body,
            method="POST",
            headers={"Content-Type": "text/plain;charset=UTF-8", "Accept": "application/json"},
        )
        try:
            with self.opener.open(http_request, timeout=self.timeout) as response:
                raw = response.read(MAX_RESPONSE_BYTES + 1)
        except TransportError:
            raise
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise TransportError(
                "The API response could not be confirmed. Check the deployment, "
                "network, and anonymous access settings."
            ) from error
        if len(raw) > MAX_RESPONSE_BYTES:
            raise TransportError("The API response exceeded the size limit.")
        try:
            envelope = json.loads(raw)
        except (ValueError, UnicodeError) as error:
            raise TransportError(
                "The API returned unreadable JSON. Check anonymous deployment access."
            ) from error
        if (
            not isinstance(envelope, dict)
            or envelope.get("apiVersion") != 1
            or envelope.get("requestId") != request["requestId"]
            or type(envelope.get("ok")) is not bool
        ):
            raise TransportError("The API response could not be matched to this request.")
        if not envelope["ok"]:
            error = envelope.get("error")
            if (
                not isinstance(error, dict)
                or not re.fullmatch(r"[A-Z_]{1,40}", str(error.get("code", "")))
                or not isinstance(error.get("message"), str)
                or type(error.get("retryable")) is not bool
            ):
                raise TransportError("The API returned an invalid error response.")
            raise ApiError(error["code"], error["message"], error["retryable"])
        data = envelope.get("data")
        if not isinstance(data, dict):
            raise TransportError("The API returned an invalid data response.")
        return data
