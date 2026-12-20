#!/usr/bin/env python3
"""Manage fictional league records without external Python dependencies.

Run ``python3 tools/instructor.py --help`` for commands. Never put access codes
or the instructor token on the command line, in a URL, or in a public file.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import datetime, timezone
import getpass
import hashlib
import io
import json
import os
import secrets
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from storage_client import (
    ApiClient,
    ApiError,
    ConfigurationError,
    FEATURES,
    SPORTS,
    TransportError,
    new_request,
    validate_api_url,
    validate_code,
    validate_game_id,
    validate_record,
    validate_features,
)

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_LOCAL = PROJECT_ROOT / ".local"
LIVE_GAME_URL = "https://robertvandermolen.github.io/game/"
LEGACY_CODE_FIELDS = ["gameId", "accessCode"]
UNIFIED_CODE_FIELDS = ["gameId", "accessCode", "environment", "gameUrl", "sportVariant"]


def ensure_private_directory(directory: Path) -> None:
    if directory.is_symlink():
        raise ConfigurationError("The private local directory must not be a symbolic link.")
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(directory, 0o700)


def write_private(path: Path, value: str, *, exclusive: bool = False) -> None:
    ensure_private_directory(path.parent)
    if path.is_symlink():
        raise ConfigurationError("Private credential files must not be symbolic links.")
    if exclusive:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="") as stream:
            stream.write(value)
        return
    temporary = path.with_name(path.name + "." + secrets.token_hex(8) + ".tmp")
    try:
        descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="") as stream:
            stream.write(value)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def write_json(path: Path, value: Any, *, exclusive: bool = False) -> None:
    write_private(path, json.dumps(value, indent=2) + "\n", exclusive=exclusive)


def read_private_json(path: Path) -> Any:
    if path.is_symlink():
        raise ConfigurationError("Private credential files must not be symbolic links.")
    try:
        result = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise ConfigurationError("Run the setup command before using local management.") from error
    except (ValueError, UnicodeError) as error:
        raise ConfigurationError("A private local JSON file is invalid.") from error
    os.chmod(path, 0o600)
    return result


def setup_files(directory: Path, count: int) -> dict[str, Any]:
    if not 1 <= count <= 50:
        raise ConfigurationError("Generate between 1 and 50 fictional records.")
    ensure_private_directory(directory)
    targets = [directory / name for name in ("config.json", "access-codes.csv", "initial-records.json")]
    if any(path.exists() or path.is_symlink() for path in targets):
        raise ConfigurationError("Setup files already exist; refusing to replace any credentials.")
    token = secrets.token_urlsafe(32)
    codes = [secrets.token_urlsafe(32) for _ in range(count)]
    # Check collisions without replacing previously issued credentials.
    if len(set([token, *codes])) != count + 1:
        raise ConfigurationError("Random generation produced duplicate credentials; run setup again.")
    records = [
        {"gameId": f"league-{index:03d}", "codeHash": hashlib.sha256(code.encode()).hexdigest(), "sport": None}
        for index, code in enumerate(codes, 1)
    ]
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(["gameId", "accessCode"])
    writer.writerows((record["gameId"], code) for record, code in zip(records, codes))
    write_json(targets[0], {"apiUrl": "", "adminToken": token}, exclusive=True)
    write_private(targets[1], stream.getvalue(), exclusive=True)
    write_json(targets[2], records, exclusive=True)
    return {
        "adminTokenHash": hashlib.sha256(token.encode()).hexdigest(),
        "count": count,
        "directory": str(directory),
    }


def load_config(directory: Path) -> dict[str, str]:
    config = read_private_json(directory / "config.json")
    if not isinstance(config, dict) or set(config) != {"apiUrl", "adminToken"}:
        raise ConfigurationError("The private config must contain only apiUrl and adminToken.")
    validate_code(config["adminToken"])
    if not isinstance(config["apiUrl"], str):
        raise ConfigurationError("The API URL must be a string.")
    return config


def configure_files(directory: Path, api_url: str, publish_path: Path | None = None) -> None:
    api_url = validate_api_url(api_url)
    config = load_config(directory)
    config["apiUrl"] = api_url
    write_json(directory / "config.json", config)
    if publish_path is not None:
        # Deliberately construct a new public object. Never serialize config.
        publish_path.parent.mkdir(parents=True, exist_ok=True)
        publish_path.write_text(json.dumps({"apiUrl": api_url}, indent=2) + "\n", encoding="utf-8")


def client_and_config(directory: Path) -> tuple[ApiClient, dict[str, str]]:
    config = load_config(directory)
    if not config["apiUrl"]:
        raise ConfigurationError("Configure the deployed /exec API URL first.")
    return ApiClient(config["apiUrl"]), config


def access_code_rows(directory: Path) -> list[dict[str, str]]:
    """Read either issued-code format, retaining explicit environment boundaries."""
    path = directory / "access-codes.csv"
    if path.is_symlink():
        raise ConfigurationError("The access-code file must not be a symbolic link.")
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames not in (LEGACY_CODE_FIELDS, UNIFIED_CODE_FIELDS):
            raise ConfigurationError("The private access-code file has invalid columns.")
        legacy = reader.fieldnames == LEGACY_CODE_FIELDS
        rows = []
        identities: set[tuple[str, str]] = set()
        codes: set[str] = set()
        for raw in reader:
            if set(raw) != set(reader.fieldnames) or any(not isinstance(value, str) for value in raw.values()):
                raise ConfigurationError("The private access-code file contains an incomplete row.")
            validate_game_id(raw["gameId"])
            validate_code(raw["accessCode"])
            row = {**raw, "environment": "live", "gameUrl": LIVE_GAME_URL, "sportVariant": ""} if legacy else dict(raw)
            environment = row["environment"]
            if environment not in {"live", "local-review"}:
                raise ConfigurationError("Access-code environments must be live or local-review.")
            valid_url = row["gameUrl"] == LIVE_GAME_URL if environment == "live" else False
            if environment == "local-review":
                try:
                    parsed = urlsplit(row["gameUrl"])
                    port = parsed.port
                    valid_url = (parsed.scheme == "http" and port is not None and 1 <= port <= 65535
                        and parsed.netloc == f"127.0.0.1:{port}" and parsed.path == "/game/"
                        and not parsed.query and not parsed.fragment)
                except ValueError:
                    valid_url = False
            if not valid_url:
                raise ConfigurationError("An access-code game URL does not match its environment.")
            if len(row["sportVariant"]) > 64 or any(ord(character) < 32 or ord(character) == 127 for character in row["sportVariant"]):
                raise ConfigurationError("An access-code sport variant is invalid.")
            identity = (environment, row["gameId"])
            if identity in identities or row["accessCode"] in codes:
                raise ConfigurationError("The private access-code file contains duplicate games or codes.")
            identities.add(identity)
            codes.add(row["accessCode"])
            rows.append(row)
    return rows


def live_code_rows(directory: Path) -> list[dict[str, str]]:
    return [row for row in access_code_rows(directory) if row["environment"] == "live"]


def live_row_for_code(directory: Path, code: str, *, allow_unknown: bool = False) -> dict[str, str] | None:
    validate_code(code)
    path = directory / "access-codes.csv"
    if allow_unknown and not path.exists() and not path.is_symlink():
        return None
    matches = [row for row in access_code_rows(directory) if secrets.compare_digest(code, row["accessCode"])]
    if matches and matches[0]["environment"] == "local-review":
        raise ConfigurationError("This is a local-review code. Open " + matches[0]["gameUrl"] + "; no live API request was sent.")
    if len(matches) != 1:
        if allow_unknown:
            return None
        raise ConfigurationError("No unique live game matches that code in the private access-code file.")
    return matches[0]


def require_live_game(directory: Path, game_id: str) -> None:
    validate_game_id(game_id)
    path = directory / "access-codes.csv"
    if not path.exists() and not path.is_symlink():
        return
    rows = access_code_rows(directory)
    if any(row["gameId"] == game_id and row["environment"] == "live" for row in rows):
        return
    if any(row["gameId"] == game_id and row["environment"] == "local-review" for row in rows):
        raise ConfigurationError("This game belongs to local review. Use its local game URL; no live API request was sent.")
    # Manual game-ID operations historically allowed IDs absent from the local
    # mapping. Preserve that behavior; only known local-review targets are blocked.


def require_live_mutation(directory: Path, request: dict[str, Any]) -> None:
    """Guard new writes and durable retries before they can reach the live API."""
    if request.get("action") in {"admin.save", "admin.resetTeam"}:
        require_live_game(directory, request.get("gameId"))
    elif request.get("action") == "student.save":
        live_row_for_code(directory, request.get("accessCode"), allow_unknown=True)
    elif request.get("action") == "admin.initialize":
        for record in request.get("records", []):
            if isinstance(record, dict):
                require_live_game(directory, record.get("gameId"))


def mutation(client: ApiClient, directory: Path, request: dict[str, Any]) -> dict[str, Any]:
    pending = directory / "pending-request.json"
    if pending_paths(directory):
        raise ConfigurationError(
            "An earlier save is unconfirmed. Use retry to resend that exact request first."
        )
    require_live_mutation(directory, request)
    write_json(pending, request, exclusive=True)
    return send_pending(client, pending, request)


def pending_paths(directory: Path) -> list[Path]:
    return [
        directory / name
        for name in ("pending-request.json", "pending-race-a.json", "pending-race-b.json")
        if (directory / name).exists() or (directory / name).is_symlink()
    ]


def send_pending(client: ApiClient, pending: Path, request: dict[str, Any]) -> dict[str, Any]:
    require_live_mutation(pending.parent, request)
    try:
        result = client.send(request)
    except ApiError as error:
        # A definite rejection did not change the record. A retryable/server
        # failure remains pending because its outcome may be ambiguous.
        if not error.retryable and error.code in {"AUTH", "VALIDATION", "CONFLICT", "NOT_FOUND", "FINALIZED"}:
            pending.unlink(missing_ok=True)
        raise
    # Validate the confirmation before discarding the durable retry request.
    if request["action"] in {"admin.save", "student.save", "admin.resetTeam"}:
        record = validate_record(result.get("record"))
        if request["action"] in {"admin.save", "admin.resetTeam"} and record["gameId"] != request["gameId"]:
            raise TransportError("The save confirmation refers to a different game. The request remains pending.")
        result = {"record": record, "replayed": result.get("replayed") is True}
    elif request["action"] == "admin.initialize":
        if any(type(result.get(key)) is not int for key in ("created", "existing")):
            raise TransportError("The initialization confirmation is invalid.")
    elif request["action"] == "admin.features.set":
        result = validate_features(result)
    pending.unlink(missing_ok=True)
    return result


def initialize(client: ApiClient, config: dict[str, str], directory: Path) -> dict[str, Any]:
    records = read_private_json(directory / "initial-records.json")
    if not isinstance(records, list) or not 1 <= len(records) <= 50:
        raise ConfigurationError("The initialization file must contain 1–50 fictional records.")
    for record in records:
        if not isinstance(record, dict) or set(record) != {"gameId", "codeHash", "sport"}:
            raise ConfigurationError("An initialization record has invalid fields.")
        validate_game_id(record["gameId"])
        if (
            not isinstance(record["codeHash"], str)
            or len(record["codeHash"]) != 64
            or any(character not in "0123456789abcdef" for character in record["codeHash"])
            or (record["sport"] is not None and record["sport"] not in SPORTS)
        ):
            raise ConfigurationError("An initialization record has invalid values.")
    return mutation(
        client, directory,
        new_request("admin.initialize", adminToken=config["adminToken"], records=records),
    )


def list_records(client: ApiClient, token: str) -> list[dict[str, Any]]:
    result = client.send(new_request("admin.list", adminToken=token))
    records = result.get("records")
    if not isinstance(records, list):
        raise TransportError("The server returned an invalid record list.")
    return [validate_record(record) for record in records]


def student_record(client: ApiClient, code: str, directory: Path | None = None) -> dict[str, Any]:
    if directory is not None:
        live_row_for_code(directory, code, allow_unknown=True)
    return validate_record(client.send(new_request("student.get", accessCode=validate_code(code))).get("record"))


def feature_settings(client: ApiClient, token: str) -> dict[str, Any]:
    return validate_features(client.send(new_request("admin.features.get", adminToken=token)))


def set_feature(client: ApiClient, config: dict[str, str], directory: Path, feature: str,
                enabled: bool, expected_version: int) -> dict[str, Any]:
    if feature not in FEATURES or type(enabled) is not bool or type(expected_version) is not int or expected_version < 0:
        raise ConfigurationError("Choose a supported feature and a nonnegative feature version.")
    result = mutation(client, directory, new_request("admin.features.set", adminToken=config["adminToken"],
        feature=feature, enabled=enabled, expectedFeatureVersion=expected_version))
    return validate_features(result)


def game_id_for_code(directory: Path, code: str) -> str:
    """Resolve an instructor-supplied code using only the private local mapping."""
    return live_row_for_code(directory, code)["gameId"]


def reset_team(
    client: ApiClient, config: dict[str, str], directory: Path,
    game_id: str, expected_version: int,
) -> dict[str, Any]:
    validate_game_id(game_id)
    if type(expected_version) is not int or expected_version < 0:
        raise ConfigurationError("The expected version must be nonnegative.")
    return mutation(client, directory, new_request(
        "admin.resetTeam", adminToken=config["adminToken"], gameId=game_id,
        expectedVersion=expected_version,
    ))


def backup_records(client: ApiClient, config: dict[str, str], directory: Path) -> Path:
    """Write a raw instructor-only snapshot privately; never return it for printing."""
    result = client.send(new_request("admin.backup", adminToken=config["adminToken"]))
    snapshot = result.get("snapshot")
    if (
        not isinstance(snapshot, dict)
        or set(snapshot) != {"saveSchemaVersion", "exportedAt", "rows"}
        or snapshot["saveSchemaVersion"] not in (2, 3)
        or not isinstance(snapshot["exportedAt"], str)
        or not snapshot["exportedAt"]
        or not isinstance(snapshot["rows"], list)
        or len(snapshot["rows"]) > 50
    ):
        raise TransportError("The private backup response has an invalid shape.")
    for row in snapshot["rows"]:
        if not isinstance(row, dict) or set(row) != {"gameId", "codeHash", "enabled", "state"}:
            raise TransportError("The private backup contains an invalid row shape.")
        validate_game_id(row["gameId"])
        if (
            not isinstance(row["codeHash"], str)
            or len(row["codeHash"]) != 64
            or any(character not in "0123456789abcdef" for character in row["codeHash"])
            or type(row["enabled"]) is not bool
            or not isinstance(row["state"], dict)
        ):
            raise TransportError("The private backup contains an invalid row.")
    ensure_private_directory(directory)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    path = directory / "backups" / f"snapshot-{timestamp}.json"
    write_json(path, snapshot, exclusive=True)
    return path


def verify_concurrency(client: ApiClient, directory: Path, code: str) -> str:
    """Journal two real concurrent test writes before sending either one."""
    if pending_paths(directory):
        raise ConfigurationError("Resolve pending mutations with retry before the concurrency check.")
    live_row_for_code(directory, code, allow_unknown=True)
    before = student_record(client, code)
    requests = [
        new_request("student.save", accessCode=code, sport=sport, expectedVersion=before["version"])
        for sport in ("basketball", "softball")
    ]
    journals = [directory / name for name in ("pending-race-a.json", "pending-race-b.json")]
    for path, request in zip(journals, requests):
        write_json(path, request, exclusive=True)
    successes = []
    conflicts = 0
    inconclusive = False
    with ThreadPoolExecutor(max_workers=2) as executor:
        tasks = [executor.submit(send_pending, client, path, request) for path, request in zip(journals, requests)]
        for task in tasks:
            try:
                successes.append(validate_record(task.result().get("record")))
            except ApiError as error:
                if error.code == "CONFLICT":
                    conflicts += 1
                else:
                    inconclusive = True
            except TransportError:
                inconclusive = True
    if inconclusive:
        raise TransportError("The concurrent-save check is inconclusive (busy or unreadable response). Resolve pending requests with retry.")
    if len(successes) != 1 or conflicts != 1:
        raise TransportError("Concurrent writes did not produce exactly one success and one version conflict.")
    after = student_record(client, code)
    if after != successes[0] or after["version"] != before["version"] + 1:
        raise TransportError("Concurrent-save readback did not match the single committed update.")
    return "Two simultaneous saves produce one success and one conflict, with one version increment."


def verify_integration(client: ApiClient, config: dict[str, str], directory: Path) -> list[str]:
    """Run only when authorized: changes the first nonfinalized fictional fixture."""
    messages = []
    codes = live_code_rows(directory)
    if len(codes) < 2:
        raise ConfigurationError("The integration check needs at least two live fictional setup records.")
    health = client.send(new_request("health"))
    if health.get("service") != "sports-storage" or health.get("storageReady") is not True:
        raise TransportError("The storage health check did not pass.")
    messages.append("Anonymous health response is readable from Python (not a browser CORS test).")
    initialize(client, config, directory)
    messages.append("Fictional initialization is accepted and can be repeated without overwriting records.")
    first, second = codes[:2]
    left = student_record(client, first["accessCode"])
    right = student_record(client, second["accessCode"])
    if left["gameId"] != first["gameId"] or right["gameId"] != second["gameId"] or left["gameId"] == right["gameId"]:
        raise TransportError("Student record isolation did not pass.")
    if left.get("organization") is not None:
        raise ConfigurationError(
            "The first fixture already has a created team. This sport-only verification "
            "will not reset it; use separate nonfinalized fictional test records."
        )
    messages.append("Two access codes retrieve their separate, explicitly projected records.")
    try:
        student_record(client, secrets.token_urlsafe(32))
    except ApiError as error:
        if error.code != "AUTH":
            raise
    else:
        raise TransportError("An invalid access code was accepted.")
    try:
        client.send(new_request("admin.list", adminToken=first["accessCode"]))
    except ApiError as error:
        if error.code != "AUTH":
            raise
    else:
        raise TransportError("A student code was accepted as an instructor credential.")
    messages.append("Invalid codes and student attempts to use instructor permissions are rejected.")
    save = new_request(
        "student.save", accessCode=first["accessCode"],
        sport="soccer", expectedVersion=left["version"],
    )
    saved = validate_record(mutation(client, directory, save).get("record"))
    replay = client.send(save)
    replay_record = validate_record(replay.get("record"))
    if replay.get("replayed") is not True or replay_record["version"] != saved["version"]:
        raise TransportError("Idempotent retry did not pass.")
    try:
        client.send(new_request(
            "student.save", accessCode=first["accessCode"],
            sport="baseball", expectedVersion=left["version"],
        ))
    except ApiError as error:
        if error.code != "CONFLICT":
            raise
    else:
        raise TransportError("A stale save was accepted.")
    messages.append("Student save, identical retry, and stale-version rejection pass.")
    messages.append(verify_concurrency(client, directory, first["accessCode"]))
    current = student_record(client, first["accessCode"])
    updated = validate_record(mutation(client, directory, new_request(
        "admin.save", adminToken=config["adminToken"], gameId=first["gameId"],
        sport="volleyball", expectedVersion=current["version"],
    )).get("record"))
    reloaded = student_record(client, first["accessCode"])
    if reloaded != updated or reloaded["sport"] != "volleyball":
        raise TransportError("The instructor update did not appear on student readback.")
    records = list_records(client, config["adminToken"])
    if not any(record["gameId"] == first["gameId"] and record["version"] == updated["version"] for record in records):
        raise TransportError("The instructor list does not include the updated record.")
    if student_record(client, second["accessCode"]) != right:
        raise TransportError("Updating the first game unexpectedly changed the second game.")
    messages.append("Instructor listing/update and student readback pass; the second game is unchanged.")
    messages.append("Still required: deployed Pages browser transport, logout, and cross-device readback.")
    return messages


def parser() -> argparse.ArgumentParser:
    result = argparse.ArgumentParser(description=__doc__)
    result.add_argument("--local-dir", type=Path, default=DEFAULT_LOCAL, help="Private files directory (default: .local)")
    commands = result.add_subparsers(dest="command", required=True)
    setup = commands.add_parser("setup", help="Generate private instructor token, student codes, and hash-only fixtures")
    setup.add_argument("--count", type=int, default=3, help="Fictional leagues to generate (1–50; default: 3)")
    configure = commands.add_parser("configure", help="Set the stable deployed Apps Script /exec URL")
    configure.add_argument("--api-url", required=True)
    configure.add_argument("--publish-frontend", action="store_true", help="Write only the public API URL into site/assets/config.json")
    commands.add_parser("health", help="Check the anonymous API and storage setup")
    commands.add_parser("init", help="Initialize generated hash-only fictional records; existing games are preserved")
    commands.add_parser("list", help="Retrieve all fictional records with instructor permissions")
    features = commands.add_parser("features", help="List or change instructor-only feature locks")
    feature_commands = features.add_subparsers(dest="feature_command", required=True)
    feature_commands.add_parser("list", help="Show current feature settings and their separate version")
    for verb in ("enable", "disable"):
        feature = feature_commands.add_parser(verb, help=f"{verb.title()} a feature for all teams")
        feature.add_argument("--feature", choices=FEATURES, required=True)
        feature.add_argument("--expected-feature-version", type=int, required=True)
    update = commands.add_parser("update", help="Update one fictional game's sport through the versioned instructor API")
    update.add_argument("--game-id", required=True)
    update.add_argument("--sport", choices=SPORTS, required=True)
    update.add_argument("--expected-version", type=int, required=True, help="Current version from list; stale versions are rejected")
    reset = commands.add_parser("reset-team", help="Reset one game's sport, draft, and created team using instructor permissions")
    target = reset.add_mutually_exclusive_group(required=True)
    target.add_argument("--game-id", help="Fictional game ID such as league-001")
    target.add_argument("--prompt-code", action="store_true", help="Prompt privately for an access code and resolve its game from the local CSV")
    reset.add_argument("--expected-version", type=int, required=True, help="Current version from list; stale resets are rejected")
    commands.add_parser("backup", help="Write a raw instructor-only snapshot to a new private .local/backups file")
    commands.add_parser("retry", help="Retry the exact previously unconfirmed mutation")
    commands.add_parser("student-get", help="Prompt privately for an access code and read only its game")
    verify = commands.add_parser("verify", help="Run sport-only checks on the FIRST generated fictional league; refuses created teams")
    verify.add_argument("--confirm-fictional", action="store_true", required=True, help="Confirm generated records are fictional and may be changed")
    return result


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    try:
        if args.command == "setup":
            created = setup_files(args.local_dir, args.count)
            print(f"Generated {created['count']} fictional access codes in {created['directory']}.")
            print("Plaintext codes and instructor token remain in private local files; no secrets were printed.")
            print(f"ADMIN_TOKEN_HASH={created['adminTokenHash']}")
            return 0
        if args.command == "configure":
            configure_files(
                args.local_dir, args.api_url,
                PROJECT_ROOT / "site/assets/config.json" if args.publish_frontend else None,
            )
            print("Private API configuration updated.")
            if args.publish_frontend:
                print("Published only the API URL to site/assets/config.json; commit and push that public configuration.")
            return 0
        client, config = client_and_config(args.local_dir)
        if args.command == "health":
            result = client.send(new_request("health"))
            if result.get("service") != "sports-storage" or result.get("storageReady") is not True:
                raise TransportError("The storage health check did not pass.")
        elif args.command == "init":
            result = initialize(client, config, args.local_dir)
        elif args.command == "list":
            result = {"records": list_records(client, config["adminToken"])}
        elif args.command == "features":
            if args.feature_command == "list":
                result = feature_settings(client, config["adminToken"])
            else:
                result = set_feature(client, config, args.local_dir, args.feature,
                    args.feature_command == "enable", args.expected_feature_version)
        elif args.command == "update":
            validate_game_id(args.game_id)
            if args.expected_version < 0:
                raise ConfigurationError("The expected version must be nonnegative.")
            result = mutation(client, args.local_dir, new_request(
                "admin.save", adminToken=config["adminToken"], gameId=args.game_id,
                sport=args.sport, expectedVersion=args.expected_version,
            ))
        elif args.command == "reset-team":
            game_id = game_id_for_code(
                args.local_dir, getpass.getpass("Access code to reset (hidden): ").strip(),
            ) if args.prompt_code else args.game_id
            result = reset_team(client, config, args.local_dir, game_id, args.expected_version)
        elif args.command == "backup":
            path = backup_records(client, config, args.local_dir)
            print(f"Private backup saved to {path}")
            return 0
        elif args.command == "retry":
            journals = pending_paths(args.local_dir)
            if not journals:
                raise ConfigurationError("No pending mutation needs retrying.")
            confirmations = []
            for pending in journals:
                request = read_private_json(pending)
                if not isinstance(request, dict) or request.get("action") not in {"admin.initialize", "admin.save", "student.save", "admin.resetTeam", "admin.features.set"}:
                    raise ConfigurationError("The pending mutation file is invalid.")
                confirmations.append(send_pending(client, pending, request))
            result = {"confirmations": confirmations}
        elif args.command == "student-get":
            result = {"record": student_record(client, getpass.getpass("Access code (hidden): ").strip(), args.local_dir)}
        elif args.command == "verify":
            for message in verify_integration(client, config, args.local_dir):
                print("PASS: " + message)
            return 0
        else:
            raise ConfigurationError("Unknown command.")
        print(json.dumps(result, indent=2))
        return 0
    except (ConfigurationError, ApiError, TransportError, OSError) as error:
        print(str(error), file=sys.stderr)
        if pending_paths(args.local_dir):
            print("A mutation remains unconfirmed. Use retry; do not generate a fresh request ID.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
