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

# Keep legacy IDs valid without changing existing records or private imports.
SPORTS = (
    "basketball", "soccer", "baseball", "softball", "volleyball", "football",
    "mens-basketball", "womens-basketball", "mens-soccer", "womens-soccer",
    "mens-volleyball", "womens-volleyball",
)
LOGO_IDS = {
    "foxes", "comets", "summit", "tempest", "wings", "breakers", "royals",
    "pilots", "mustangs", "anchors", "guardians", "inferno",
}
CODE_PATTERN = re.compile(r"[\s\S]+\Z")
ADMIN_TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}\Z")
GAME_PATTERN = re.compile(r"league-[0-9]{3}\Z")
TRUSTED_HOSTS = {"script.google.com", "script.googleusercontent.com"}
MAX_RESPONSE_BYTES = 1024 * 1024
# Student projections may include the committed Week 7 event tape alongside
# the opening analyses, current-season box scores and five complete rosters.
MAX_STUDENT_RESPONSE_BYTES = 4 * 1024 * 1024
MAX_BACKUP_RESPONSE_BYTES = 8 * 1024 * 1024  # Bounded raw snapshots for up to 999 compact records.
FEATURES = ("teamStats", "advancedAnalytics", "gameLog", "recruiting")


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
        raise ConfigurationError(
            "Enter an access code."
        )
    return value


def validate_admin_token(value: str) -> str:
    if not isinstance(value, str) or not ADMIN_TOKEN_PATTERN.fullmatch(value):
        raise ConfigurationError("The instructor token must be a generated 43-character token.")
    return value


def validate_game_id(value: str) -> str:
    if not isinstance(value, str) or not GAME_PATTERN.fullmatch(value):
        raise ConfigurationError("Use a fictional game ID in the form league-001.")
    return value


def validate_record(value: Any) -> dict[str, Any]:
    legacy_fields = {"gameId", "sport", "version", "updatedAt"}
    onboarding_fields = legacy_fields | {"saveSchemaVersion", "stage", "teamDraft", "organization"}
    if not isinstance(value, dict) or not legacy_fields <= set(value):
        raise TransportError("The server returned an unexpected record shape.")
    # Instructor lists are a compact projection. League reports and arbitrary
    # private extras never enter terminal output, even from a malformed server.
    value = {key: value[key] for key in onboarding_fields | {"features"} if key in value}
    if set(value) - {"features"} not in (legacy_fields, onboarding_fields):
        raise TransportError("The server returned an incomplete onboarding record.")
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
    if onboarding_fields <= set(value):
        if value["saveSchemaVersion"] not in (1, 2, 3):
            raise TransportError("The server returned an unsupported save schema.")
        validate_team_details(value["teamDraft"], allow_empty=True)
        organization = value["organization"]
        if organization is None:
            expected_stage = "sport-selection" if value["sport"] is None else "team-creation"
        else:
            expected_stage = "team-home"
            organization_fields = {
                "organizationId", "sport", "homeCity", "nickname", "primaryColor",
                "secondaryColor", "logoId", "creationStatus", "createdAt",
            }
            if not isinstance(organization, dict) or set(organization) != organization_fields:
                raise TransportError("The server returned an invalid organization shape.")
            if (
                not isinstance(organization["organizationId"], str)
                or not re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", organization["organizationId"])
                or organization["sport"] not in SPORTS
                or organization["sport"] != value["sport"]
                or organization["creationStatus"] != "created"
                or not isinstance(organization["createdAt"], str)
                or not organization["createdAt"]
            ):
                raise TransportError("The server returned invalid organization metadata.")
            validate_team_details({key: organization[key] for key in TEAM_FIELDS}, allow_empty=False)
        if value["stage"] != expected_stage:
            raise TransportError("The server returned an inconsistent onboarding stage.")
    if "features" in value:
        value["features"] = validate_features({"features": value["features"], "featureVersion": 0})["features"]
    return value


def validate_features(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict) or type(value.get("featureVersion")) is not int or value["featureVersion"] < 0:
        raise TransportError("The server returned an invalid feature version.")
    flags = value.get("features")
    if not isinstance(flags, dict) or flags.get("traditionalScouting") is not True or any(
        type(flags.get(key, True if key == "recruiting" else None)) is not bool for key in FEATURES
    ):
        raise TransportError("The server returned invalid feature settings.")
    return {"featureVersion": value["featureVersion"], "features": {
        key: flags.get(key, True) for key in ("traditionalScouting", *FEATURES)
    }}


TEAM_FIELDS = {"homeCity", "nickname", "primaryColor", "secondaryColor", "logoId"}


def validate_team_details(value: Any, *, allow_empty: bool) -> None:
    if not isinstance(value, dict) or set(value) != TEAM_FIELDS:
        raise TransportError("The server returned an invalid team detail shape.")
    for field in ("homeCity", "nickname"):
        if not isinstance(value[field], str) or (not allow_empty and not value[field].strip()):
            raise TransportError("The server returned invalid team text.")
    if any(
        not isinstance(value[field], str) or not re.fullmatch(r"#[0-9A-Fa-f]{6}", value[field])
        for field in ("primaryColor", "secondaryColor")
    ) or not isinstance(value["logoId"], str) or value["logoId"] not in LOGO_IDS:
        raise TransportError("The server returned invalid team colors or logo.")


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
            action = request.get("action")
            response_limit = MAX_RESPONSE_BYTES
            if action == "admin.backup":
                response_limit = MAX_BACKUP_RESPONSE_BYTES
            elif isinstance(action, str) and action.startswith("student."):
                response_limit = MAX_STUDENT_RESPONSE_BYTES
            with self.opener.open(http_request, timeout=self.timeout) as response:
                raw = response.read(response_limit + 1)
        except TransportError:
            raise
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise TransportError(
                "The API response could not be confirmed. Check the deployment, "
                "network, and anonymous access settings."
            ) from error
        if len(raw) > response_limit:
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
