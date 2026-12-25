"""Offline tests; generated credentials remain in temporary directories."""

from __future__ import annotations

import csv
from copy import deepcopy
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import instructor
import storage_client


API_URL = "https://script.google.com/macros/s/TEST_DEPLOYMENT/exec"
RECORD = {"gameId": "league-001", "sport": "soccer", "version": 1, "updatedAt": "2026-12-19T00:00:00.000Z"}
TEAM_DRAFT = {
    "homeCity": "", "nickname": "", "primaryColor": "#0D2C6C",
    "secondaryColor": "#61AEE1", "logoId": "mustangs",
}
ONBOARDING_RECORD = {
    **RECORD, "saveSchemaVersion": 2, "stage": "team-creation",
    "teamDraft": TEAM_DRAFT, "organization": None,
}


class Response:
    def __init__(self, raw):
        self.raw = raw

    def read(self, limit):
        return self.raw[:limit]

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class EchoOpener:
    def __init__(self, *, error=None, wrong_id=False, raw=None):
        self.error = error
        self.wrong_id = wrong_id
        self.raw = raw
        self.requests = []

    def open(self, request, timeout):
        self.requests.append(request)
        if isinstance(self.error, Exception):
            raise self.error
        if self.raw is not None:
            return Response(self.raw)
        body = json.loads(request.data)
        envelope = {
            "apiVersion": 1, "requestId": "wrong" if self.wrong_id else body["requestId"],
            "ok": not bool(self.error),
        }
        if self.error:
            envelope["error"] = self.error
        else:
            envelope["data"] = {"record": RECORD}
        return Response(json.dumps(envelope).encode())


class ScriptedClient:
    def __init__(self, results):
        self.results = list(results)
        self.requests = []

    def send(self, request):
        self.requests.append(request)
        result = self.results.pop(0)
        if isinstance(result, Exception):
            raise result
        return result


class LocalFilesTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name) / "private"

    def test_setup_generates_independent_private_credentials_and_hashes_only_fixtures(self):
        result = instructor.setup_files(self.directory, 3)
        config = instructor.load_config(self.directory)
        with (self.directory / "access-codes.csv").open(newline="") as stream:
            codes = list(csv.DictReader(stream))
        records = json.loads((self.directory / "initial-records.json").read_text())
        secrets = [config["adminToken"], *[row["accessCode"] for row in codes]]
        self.assertEqual(len(set(secrets)), 4)
        self.assertTrue(all(storage_client.CODE_PATTERN.fullmatch(secret) for secret in secrets))
        self.assertTrue(storage_client.ADMIN_TOKEN_PATTERN.fullmatch(config["adminToken"]))
        self.assertEqual(result["adminTokenHash"], hashlib.sha256(config["adminToken"].encode()).hexdigest())
        self.assertNotIn(config["adminToken"], json.dumps(result))
        for code, record in zip(codes, records):
            self.assertEqual(record["codeHash"], hashlib.sha256(code["accessCode"].encode()).hexdigest())
            self.assertNotIn(code["accessCode"], json.dumps(records))
        self.assertEqual(stat.S_IMODE(self.directory.stat().st_mode), 0o700)
        for path in self.directory.iterdir():
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)

    def test_setup_does_not_overwrite_existing_credentials(self):
        instructor.setup_files(self.directory, 2)
        original = (self.directory / "config.json").read_bytes()
        with self.assertRaises(storage_client.ConfigurationError):
            instructor.setup_files(self.directory, 2)
        self.assertEqual((self.directory / "config.json").read_bytes(), original)

    def test_setup_rejects_zero_or_oversized_cohort(self):
        for count in (0, 51):
            with self.subTest(count=count), self.assertRaises(storage_client.ConfigurationError):
                instructor.setup_files(self.directory, count)

    def test_public_frontend_config_contains_only_url(self):
        instructor.setup_files(self.directory, 2)
        original = instructor.load_config(self.directory)
        public = Path(self.temporary.name) / "public/config.json"
        instructor.configure_files(self.directory, API_URL, public)
        self.assertEqual(json.loads(public.read_text()), {"apiUrl": API_URL})
        self.assertNotIn(original["adminToken"], public.read_text())
        self.assertEqual(instructor.load_config(self.directory)["adminToken"], original["adminToken"])

    def test_configure_rejects_unsafe_url_before_modifying_files(self):
        instructor.setup_files(self.directory, 2)
        original = (self.directory / "config.json").read_bytes()
        with self.assertRaises(storage_client.ConfigurationError):
            instructor.configure_files(self.directory, API_URL + "?secret=no")
        self.assertEqual((self.directory / "config.json").read_bytes(), original)

    def test_instructor_config_keeps_generated_token_validation_independent_of_custom_student_codes(self):
        instructor.setup_files(self.directory, 2)
        config = instructor.load_config(self.directory)
        for token in ("1", " Space !?É ", "A" * 80, "AbCd_1234-xY", "Z" + "aB0_-" * 12 + "9xY"):
            self.assertEqual(storage_client.validate_code(token), token)
            instructor.write_json(self.directory / "config.json", {**config, "adminToken": token})
            with self.subTest(length=len(token)), self.assertRaises(storage_client.ConfigurationError) as raised:
                instructor.load_config(self.directory)
            self.assertNotIn(token, str(raised.exception))
        for token in ("-" + "7" * 42, "_" + "a" * 42, "7" * 43):
            instructor.write_json(self.directory / "config.json", {**config, "adminToken": token})
            self.assertEqual(instructor.load_config(self.directory)["adminToken"], token)

    def test_symlink_directory_is_rejected(self):
        target = Path(self.temporary.name) / "target"
        target.mkdir()
        self.directory.symlink_to(target, target_is_directory=True)
        with self.assertRaises(storage_client.ConfigurationError):
            instructor.setup_files(self.directory, 2)

    def test_setup_cli_prints_hash_but_never_plaintext_credentials(self):
        output = io.StringIO()
        with patch("sys.stdout", output):
            result = instructor.main(["--local-dir", str(self.directory), "setup", "--count", "2"])
        self.assertEqual(result, 0)
        token = instructor.load_config(self.directory)["adminToken"]
        self.assertNotIn(token, output.getvalue())
        self.assertIn("ADMIN_TOKEN_HASH=", output.getvalue())


class AccessCodeCsvTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name) / "private"
        instructor.setup_files(self.directory, 2)
        self.config = instructor.load_config(self.directory)
        self.path = self.directory / "access-codes.csv"
        with self.path.open(newline="") as stream:
            self.rows = list(csv.DictReader(stream))

    def write_rows(self, rows):
        with self.path.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=instructor.CODE_FIELDS)
            writer.writeheader()
            writer.writerows(rows)

    def test_two_column_codes_preserve_exact_values_and_support_prompt_lookup(self):
        self.assertEqual(instructor.access_code_rows(self.directory), self.rows)
        self.assertEqual(instructor.game_id_for_code(self.directory, self.rows[0]["accessCode"]), self.rows[0]["gameId"])

    def test_custom_codes_preserve_literal_values_in_private_mapping_and_student_requests(self):
        codes = ("1", " Space !?É ")
        rows = [{**row, "accessCode": code} for row, code in zip(self.rows, codes)]
        self.write_rows(rows)
        self.assertEqual(instructor.access_code_rows(self.directory), rows)
        client = ScriptedClient([{"record": RECORD} for _ in codes])
        for row in rows:
            self.assertEqual(instructor.game_id_for_code(self.directory, row["accessCode"]), row["gameId"])
            instructor.student_record(client, row["accessCode"])
            if row["accessCode"].lower() != row["accessCode"]:
                with self.assertRaises(storage_client.ConfigurationError):
                    instructor.game_id_for_code(self.directory, row["accessCode"].lower())
        self.assertEqual([request["accessCode"] for request in client.requests], list(codes))

    def test_duplicate_game_ids_or_codes_fail_closed(self):
        for rows in ([self.rows[0], self.rows[0]], [self.rows[0], {**self.rows[1], "accessCode": self.rows[0]["accessCode"]}]):
            with self.subTest(rows=rows):
                self.write_rows(rows)
                with self.assertRaisesRegex(storage_client.ConfigurationError, "duplicate"):
                    instructor.access_code_rows(self.directory)

    def test_invalid_headers_incomplete_rows_and_malformed_values_fail_closed(self):
        invalid = [
            "accessCode,gameId\n",
            "gameId,accessCode,unexpectedColumn\n",
            "gameId,accessCode\nleague-001\n",
            "gameId,accessCode\nleague-001," + "A" * 43 + ",unexpected\n",
            "gameId,accessCode\nunknown," + "A" * 43 + "\n",
            "gameId,accessCode\nleague-001,\n",
        ]
        for contents in invalid:
            with self.subTest(contents=contents):
                self.path.write_text(contents, encoding="utf-8")
                with self.assertRaises(storage_client.ConfigurationError):
                    instructor.access_code_rows(self.directory)

    def test_access_code_mapping_refuses_symlinks_without_touching_the_target(self):
        target = Path(self.temporary.name) / "protected-codes.csv"
        target.write_bytes(self.path.read_bytes())
        before = target.read_bytes()
        self.path.unlink()
        self.path.symlink_to(target)
        with self.assertRaisesRegex(storage_client.ConfigurationError, "symbolic link"):
            instructor.access_code_rows(self.directory)
        self.assertEqual(target.read_bytes(), before)

    def test_unknown_prompted_code_has_a_clear_error_without_printing_the_code(self):
        code = "U" * 43
        with self.assertRaises(storage_client.ConfigurationError) as raised:
            instructor.game_id_for_code(self.directory, code)
        self.assertNotIn(code, str(raised.exception))
        self.assertIn("No unique fictional game", str(raised.exception))

    def test_unknown_manual_ids_keep_existing_backend_validation_behavior(self):
        client = ScriptedClient([{"record": {**RECORD, "gameId": "league-999"}}])
        result = instructor.reset_team(client, self.config, self.directory, "league-999", 0)
        self.assertEqual(result["record"]["gameId"], "league-999")
        self.assertEqual(len(client.requests), 1)

    def test_verification_requires_two_issued_records_before_any_api_call(self):
        self.write_rows(self.rows[:1])
        client = ScriptedClient([])
        with self.assertRaisesRegex(storage_client.ConfigurationError, "two fictional"):
            instructor.verify_integration(client, self.config, self.directory)
        self.assertEqual(client.requests, [])


class TransportTests(unittest.TestCase):
    def test_student_code_validator_accepts_nonempty_literal_strings_and_legacy_generated_prefixes(self):
        for code in (
            "1", " ", " Space !?É ", "A" * 80, "Line\nbreak",
            "AbCd_1234-xY", "Z" + "aB0_-" * 12 + "9xY", "A" * 43,
            "7" * 43, "-" + "a" * 42, "_" + "a" * 42,
        ):
            with self.subTest(length=len(code), prefix=code[0]):
                self.assertEqual(storage_client.validate_code(code), code)

    def test_student_code_validator_rejects_malformed_input_without_disclosing_it(self):
        for code in (
            "", None, 123456789012, ["A" * 43],
        ):
            with self.subTest(code=code), self.assertRaises(storage_client.ConfigurationError) as raised:
                storage_client.validate_code(code)
            if isinstance(code, str) and code:
                self.assertNotIn(code, str(raised.exception))

    def test_only_exact_https_exec_url_is_accepted(self):
        self.assertEqual(storage_client.validate_api_url(API_URL), API_URL)
        for url in (
            API_URL.replace("https:", "http:"), API_URL + "?key=secret", API_URL + "#secret",
            API_URL.replace("/exec", "/dev"), API_URL.replace("script.google.com", "evil.example"),
            API_URL.replace("script.google.com", "script.google.com.evil.example"),
            API_URL.replace("script.google.com", "user@script.google.com"),
            API_URL.replace("script.google.com", "script.google.com:443"),
        ):
            with self.subTest(url=url), self.assertRaises(storage_client.ConfigurationError):
                storage_client.validate_api_url(url)

    def test_credentials_appear_only_in_plaintext_body_not_url_or_headers(self):
        opener = EchoOpener()
        client = storage_client.ApiClient(API_URL, opener=opener)
        secret = "a" * 43
        payload = storage_client.new_request("student.get", accessCode=secret)
        client.send(payload)
        request = opener.requests[0]
        self.assertEqual(request.method, "POST")
        self.assertEqual(request.get_header("Content-type"), "text/plain;charset=UTF-8")
        self.assertEqual(json.loads(request.data), payload)
        self.assertNotIn(secret, request.full_url)
        self.assertNotIn(secret, str(request.header_items()))

    def test_full_season_response_limit_is_bounded_and_student_only(self):
        for action in ("student.get", "student.league.coach", "health"):
            request = storage_client.new_request(action)
            raw = json.dumps({"apiVersion": 1, "ok": True, "requestId": request["requestId"],
                              "data": {"record": {"league": {"coach": {"events": []}}}}}).encode()
            client = storage_client.ApiClient(API_URL, opener=EchoOpener(raw=raw + b" " * 1024**2))
            if action == "health":
                with self.assertRaisesRegex(storage_client.TransportError, "exceeded the size limit"):
                    client.send(request)
            else:
                self.assertIn("record", client.send(request))
        oversized = EchoOpener(raw=b"x" * (storage_client.MAX_STUDENT_RESPONSE_BYTES + 1))
        with self.assertRaisesRegex(storage_client.TransportError, "exceeded the size limit"):
            storage_client.ApiClient(API_URL, opener=oversized).send(storage_client.new_request("student.get"))

    def test_unreadable_response_or_wrong_request_id_is_not_success(self):
        for opener in (EchoOpener(raw=b"<html>sign in</html>"), EchoOpener(wrong_id=True)):
            with self.subTest(opener=opener), self.assertRaises(storage_client.TransportError):
                storage_client.ApiClient(API_URL, opener=opener).send(storage_client.new_request("health"))

    def test_timeout_is_sanitized_and_never_retried_automatically(self):
        secret = "a" * 43
        opener = EchoOpener(error=urllib.error.URLError("timeout " + secret))
        with self.assertRaises(storage_client.TransportError) as raised:
            storage_client.ApiClient(API_URL, opener=opener).send(storage_client.new_request("student.get", accessCode=secret))
        self.assertNotIn(secret, str(raised.exception))
        self.assertEqual(len(opener.requests), 1)

    def test_json_api_errors_are_distinct_from_transport_failures(self):
        opener = EchoOpener(error={"code": "AUTH", "message": "Invalid access code.", "retryable": False})
        with self.assertRaises(storage_client.ApiError) as raised:
            storage_client.ApiClient(API_URL, opener=opener).send(storage_client.new_request("student.get", accessCode="a" * 43))
        self.assertEqual(raised.exception.code, "AUTH")
        self.assertFalse(raised.exception.retryable)

    def test_redirects_only_follow_trusted_https_hosts(self):
        handler = storage_client.GoogleRedirectHandler()
        req = urllib.request.Request(API_URL, data=b"secret", headers={"Content-type": "text/plain"})
        redirected = handler.redirect_request(req, None, 302, "", {}, "https://script.googleusercontent.com/macros/echo?token=response")
        self.assertEqual(redirected.get_method(), "GET")
        self.assertIsNone(redirected.data)
        for destination in ("https://accounts.google.com/login", "http://script.googleusercontent.com/", "https://evil.example/"):
            with self.subTest(destination=destination), self.assertRaises(storage_client.TransportError):
                handler.redirect_request(req, None, 302, "", {}, destination)

    def test_redirect_never_resends_post_credentials(self):
        handler = storage_client.GoogleRedirectHandler()
        req = urllib.request.Request(API_URL, data=b"secret")
        for status in (307, 308):
            with self.subTest(status=status), self.assertRaises(storage_client.TransportError):
                handler.redirect_request(req, None, status, "", {}, "https://script.googleusercontent.com/macros/echo")

    def test_record_projection_strips_extra_private_fields(self):
        self.assertEqual(storage_client.validate_record({**RECORD, "codeHash": "must-not-be-returned", "league": {"seed": "private"}}), RECORD)

    def test_legacy_and_onboarding_projections_are_both_supported(self):
        self.assertEqual(storage_client.validate_record(RECORD), RECORD)
        self.assertEqual(storage_client.validate_record(ONBOARDING_RECORD), ONBOARDING_RECORD)
        selection = {**ONBOARDING_RECORD, "sport": None, "stage": "sport-selection"}
        self.assertEqual(storage_client.validate_record(selection), selection)

    def test_created_organization_and_football_are_supported(self):
        organization = {
            **TEAM_DRAFT, "homeCity": "Fictional City", "nickname": "Mustangs",
            "organizationId": "7a35f5d6-1018-4ea2-9657-25775c9d937c",
            "sport": "football", "creationStatus": "created", "createdAt": RECORD["updatedAt"],
        }
        record = {**ONBOARDING_RECORD, "sport": "football", "stage": "team-home", "organization": organization}
        self.assertEqual(storage_client.validate_record(record), record)

    def test_onboarding_projection_rejects_inconsistent_or_private_data(self):
        invalid = []
        extra = deepcopy(ONBOARDING_RECORD)
        extra["teamDraft"]["privateField"] = "not-public"
        invalid.append(extra)
        wrong_logo = deepcopy(ONBOARDING_RECORD)
        wrong_logo["teamDraft"]["logoId"] = ["mustangs"]
        invalid.append(wrong_logo)
        wrong_color = deepcopy(ONBOARDING_RECORD)
        wrong_color["teamDraft"]["primaryColor"] = "not-a-color"
        invalid.append(wrong_color)
        invalid.extend([
            {**ONBOARDING_RECORD, "stage": "team-home"},
            {**ONBOARDING_RECORD, "saveSchemaVersion": 99},
            {**ONBOARDING_RECORD, "organization": {"organizationId": "untrusted"}},
        ])
        for record in invalid:
            with self.subTest(record=record), self.assertRaises(storage_client.TransportError):
                storage_client.validate_record(record)


class DurableRetryTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name) / "private"
        self.payload = storage_client.new_request(
            "admin.save", adminToken="a" * 43, gameId="league-001", sport="soccer", expectedVersion=0,
        )

    def test_unknown_outcome_preserves_exact_request_then_retry_clears_on_confirmation(self):
        client = ScriptedClient([storage_client.TransportError("uncertain"), {"record": RECORD}])
        with self.assertRaises(storage_client.TransportError):
            instructor.mutation(client, self.directory, self.payload)
        pending = self.directory / "pending-request.json"
        stored = json.loads(pending.read_text())
        self.assertEqual(stored, self.payload)
        self.assertEqual(stat.S_IMODE(pending.stat().st_mode), 0o600)
        with self.assertRaises(storage_client.ConfigurationError):
            instructor.mutation(client, self.directory, storage_client.new_request("admin.save"))
        instructor.send_pending(client, pending, stored)
        self.assertEqual(client.requests, [self.payload, self.payload])
        self.assertFalse(pending.exists())

    def test_definite_conflict_clears_pending_without_resubmitting(self):
        client = ScriptedClient([storage_client.ApiError("CONFLICT", "Changed elsewhere", False)])
        with self.assertRaises(storage_client.ApiError):
            instructor.mutation(client, self.directory, self.payload)
        self.assertEqual(len(client.requests), 1)
        self.assertFalse((self.directory / "pending-request.json").exists())

    def test_busy_or_invalid_confirmation_keeps_pending(self):
        for response in (storage_client.ApiError("BUSY", "Try again", True), {"record": {"not": "valid"}}):
            with self.subTest(response=response):
                client = ScriptedClient([response])
                with self.assertRaises((storage_client.ApiError, storage_client.TransportError)):
                    instructor.mutation(client, self.directory, self.payload)
                pending = self.directory / "pending-request.json"
                self.assertTrue(pending.exists())
                pending.unlink()

    def test_admin_confirmation_for_different_game_keeps_exact_pending_request(self):
        client = ScriptedClient([{"record": {**RECORD, "gameId": "league-002"}}])
        with self.assertRaisesRegex(storage_client.TransportError, "different game"):
            instructor.mutation(client, self.directory, self.payload)
        pending = self.directory / "pending-request.json"
        self.assertTrue(pending.exists())
        self.assertEqual(json.loads(pending.read_text()), self.payload)
        self.assertEqual(len(client.requests), 1)

    def test_reset_uses_same_durable_request_and_checks_target(self):
        config = {"adminToken": "a" * 43}
        reset_record = {**ONBOARDING_RECORD, "sport": None, "stage": "sport-selection", "version": 8}
        client = ScriptedClient([storage_client.TransportError("uncertain"), {"record": reset_record, "replayed": True}])
        with self.assertRaises(storage_client.TransportError):
            instructor.reset_team(client, config, self.directory, "league-001", 7)
        pending = self.directory / "pending-request.json"
        stored = json.loads(pending.read_text())
        self.assertEqual(stored["action"], "admin.resetTeam")
        self.assertEqual(stored["gameId"], "league-001")
        self.assertEqual(stored["expectedVersion"], 7)
        self.assertNotIn("accessCode", stored)
        instructor.send_pending(client, pending, stored)
        self.assertEqual(client.requests[0], client.requests[1])
        self.assertFalse(pending.exists())
        wrong = ScriptedClient([{"record": {**reset_record, "gameId": "league-002"}}])
        with self.assertRaisesRegex(storage_client.TransportError, "different game"):
            instructor.reset_team(wrong, config, self.directory, "league-001", 7)
        self.assertTrue(pending.exists())

    def test_finalized_sport_save_is_definite_rejection(self):
        client = ScriptedClient([storage_client.ApiError("FINALIZED", "Created teams cannot change sport.", False)])
        with self.assertRaises(storage_client.ApiError):
            instructor.mutation(client, self.directory, self.payload)
        self.assertFalse(instructor.pending_paths(self.directory))


class InstructorOnboardingTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name) / "private"
        instructor.setup_files(self.directory, 2)
        self.config = instructor.load_config(self.directory)
        with (self.directory / "access-codes.csv").open(newline="") as stream:
            self.codes = list(csv.DictReader(stream))
        self.snapshot = {
            "saveSchemaVersion": 2, "exportedAt": RECORD["updatedAt"],
            "rows": [{"gameId": "league-001", "codeHash": "0" * 64, "enabled": True, "state": {"version": 0, "sport": None}}],
        }

    def test_feature_cli_changes_use_separate_revision_and_do_not_print_credentials(self):
        flags = {"traditionalScouting": True, "teamStats": False, "advancedAnalytics": False, "gameLog": False}
        client = ScriptedClient([
            {"features": flags, "featureVersion": 0},
            {"features": {**flags, "teamStats": True}, "featureVersion": 1, "seed": "private"},
            {"features": flags, "featureVersion": 2},
        ])
        with patch.object(instructor, "client_and_config", return_value=(client, self.config)), patch("sys.stdout", io.StringIO()) as output:
            prefix = ["--local-dir", str(self.directory), "features"]
            self.assertEqual(instructor.main([*prefix, "list"]), 0)
            self.assertEqual(instructor.main([*prefix, "enable", "--feature", "teamStats", "--expected-feature-version", "0"]), 0)
            self.assertEqual(instructor.main([*prefix, "disable", "--feature", "teamStats", "--expected-feature-version", "1"]), 0)
        self.assertNotIn(self.config["adminToken"], output.getvalue())
        self.assertNotIn('"private"', output.getvalue())
        self.assertEqual(client.requests[1]["expectedFeatureVersion"], 0)
        self.assertNotIn("expectedVersion", client.requests[1])
        self.assertTrue(client.requests[1]["enabled"])
        self.assertFalse(client.requests[2]["enabled"])
        self.assertFalse(instructor.pending_paths(self.directory))

    def test_feature_uncertain_change_retries_exact_payload_and_stale_change_is_definite(self):
        flags = {"traditionalScouting": True, "teamStats": True, "advancedAnalytics": False, "gameLog": False}
        client = ScriptedClient([storage_client.TransportError("uncertain"), {"features": flags, "featureVersion": 1}])
        with self.assertRaises(storage_client.TransportError):
            instructor.set_feature(client, self.config, self.directory, "teamStats", True, 0)
        pending = self.directory / "pending-request.json"
        stored = json.loads(pending.read_text())
        instructor.send_pending(client, pending, stored)
        self.assertEqual(client.requests[0], client.requests[1])
        self.assertFalse(pending.exists())
        stale = ScriptedClient([storage_client.ApiError("CONFLICT", "Changed settings", False)])
        with self.assertRaises(storage_client.ApiError):
            instructor.set_feature(stale, self.config, self.directory, "teamStats", False, 0)
        self.assertFalse(instructor.pending_paths(self.directory))

    def test_recruiting_feature_keeps_legacy_defaults_and_accepts_explicit_locked_state(self):
        legacy = {"traditionalScouting": True, "teamStats": False, "advancedAnalytics": False, "gameLog": False}
        self.assertTrue(storage_client.validate_features({"features": legacy, "featureVersion": 0})["features"]["recruiting"])
        locked = storage_client.validate_features({"features": {**legacy, "recruiting": False}, "featureVersion": 1})
        self.assertFalse(locked["features"]["recruiting"])
        self.assertFalse(storage_client.validate_record({**ONBOARDING_RECORD, "features": locked["features"]})["features"]["recruiting"])
        for invalid in (None, "false", 0):
            with self.subTest(invalid=invalid), self.assertRaises(storage_client.TransportError):
                storage_client.validate_features({"features": {**legacy, "recruiting": invalid}, "featureVersion": 0})

    def test_feature_cli_supports_recruiting_without_exposing_credentials(self):
        flags = {"traditionalScouting": True, "teamStats": False, "advancedAnalytics": False, "gameLog": False, "recruiting": False}
        client = ScriptedClient([{"features": flags, "featureVersion": 1}])
        with patch.object(instructor, "client_and_config", return_value=(client, self.config)), patch("sys.stdout", io.StringIO()) as output:
            status = instructor.main(["--local-dir", str(self.directory), "features", "disable", "--feature", "recruiting", "--expected-feature-version", "0"])
        self.assertEqual(status, 0)
        self.assertEqual(client.requests[0]["feature"], "recruiting")
        self.assertFalse(client.requests[0]["enabled"])
        self.assertNotIn(self.config["adminToken"], output.getvalue())
        self.assertFalse(instructor.pending_paths(self.directory))

    def test_recruiting_schema_is_accepted_but_private_or_large_league_fields_are_not_printed(self):
        record = {**ONBOARDING_RECORD, "saveSchemaVersion": 3, "league": {"seed": "private"}, "serverOnly": "private"}
        self.assertEqual(storage_client.validate_record(record), {**ONBOARDING_RECORD, "saveSchemaVersion": 3})

    def test_prompted_code_is_resolved_only_through_local_mapping(self):
        code = self.codes[1]["accessCode"]
        self.assertEqual(instructor.game_id_for_code(self.directory, code), "league-002")
        with self.assertRaises(storage_client.ConfigurationError) as raised:
            instructor.game_id_for_code(self.directory, "x" * 43)
        self.assertNotIn("x" * 43, str(raised.exception))

    def test_reset_cli_prompts_secretly_and_never_prints_code(self):
        code = self.codes[0]["accessCode"]
        record = {**ONBOARDING_RECORD, "sport": None, "stage": "sport-selection", "version": 2}
        client = ScriptedClient([{"record": record, "replayed": False}])
        output = io.StringIO()
        with patch.object(instructor, "client_and_config", return_value=(client, self.config)), patch.object(instructor.getpass, "getpass", return_value=code), patch("sys.stdout", output):
            status = instructor.main(["--local-dir", str(self.directory), "reset-team", "--prompt-code", "--expected-version", "1"])
        self.assertEqual(status, 0)
        self.assertNotIn(code, output.getvalue())
        self.assertNotIn(self.config["adminToken"], output.getvalue())
        self.assertEqual(client.requests[0]["gameId"], "league-001")
        self.assertNotIn("accessCode", client.requests[0])

    def test_reset_cli_requires_one_target_and_current_version(self):
        with patch("sys.stderr", io.StringIO()):
            for arguments in (
                ["reset-team", "--game-id", "league-001"],
                ["reset-team", "--prompt-code", "--game-id", "league-001", "--expected-version", "0"],
                ["reset-team", "--expected-version", "0"],
            ):
                with self.subTest(arguments=arguments), self.assertRaises(SystemExit):
                    instructor.parser().parse_args(arguments)

    def test_reset_retry_command_reuses_existing_request_id(self):
        stored = storage_client.new_request("admin.resetTeam", adminToken=self.config["adminToken"], gameId="league-001", expectedVersion=1)
        instructor.write_json(self.directory / "pending-request.json", stored, exclusive=True)
        record = {**ONBOARDING_RECORD, "sport": None, "stage": "sport-selection", "version": 2}
        client = ScriptedClient([{"record": record, "replayed": True}])
        with patch.object(instructor, "client_and_config", return_value=(client, self.config)), patch("sys.stdout", io.StringIO()):
            status = instructor.main(["--local-dir", str(self.directory), "retry"])
        self.assertEqual(status, 0)
        self.assertEqual(client.requests, [stored])

    def test_backup_is_private_exclusive_and_preserves_raw_snapshot(self):
        client = ScriptedClient([{"snapshot": self.snapshot}, {"snapshot": self.snapshot}])
        with patch.object(instructor, "datetime") as clock:
            clock.now.return_value.strftime.return_value = "FIXED_UTC_TIME"
            path = instructor.backup_records(client, self.config, self.directory)
            with self.assertRaises(FileExistsError):
                instructor.backup_records(client, self.config, self.directory)
        self.assertEqual(json.loads(path.read_text()), self.snapshot)
        self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(path.parent.stat().st_mode), 0o700)
        self.assertEqual(client.requests[0]["action"], "admin.backup")

    def test_backup_cli_prints_only_destination_not_snapshot_or_credentials(self):
        client = ScriptedClient([{"snapshot": self.snapshot}])
        output = io.StringIO()
        with patch.object(instructor, "client_and_config", return_value=(client, self.config)), patch("sys.stdout", output):
            status = instructor.main(["--local-dir", str(self.directory), "backup"])
        self.assertEqual(status, 0)
        self.assertIn("Private backup saved to", output.getvalue())
        self.assertNotIn("codeHash", output.getvalue())
        self.assertNotIn("0" * 64, output.getvalue())
        self.assertNotIn(self.config["adminToken"], output.getvalue())

    def test_backup_invalid_response_does_not_write_snapshot(self):
        client = ScriptedClient([{"snapshot": {**self.snapshot, "rows": [{"unexpected": "shape"}]}}])
        with self.assertRaises(storage_client.TransportError):
            instructor.backup_records(client, self.config, self.directory)
        self.assertFalse((self.directory / "backups").exists())

    def test_legacy_backup_preserves_sixty_records_beyond_the_previous_capacity(self):
        snapshot = {**self.snapshot, "saveSchemaVersion": 3, "rows": [
            {"gameId": f"league-{index:03d}", "codeHash": hashlib.sha256(f"fixture-{index}".encode()).hexdigest(),
             "enabled": index % 2 == 1, "state": {"sport": None, "version": index, "privateField": {"preserved": index}}}
            for index in range(1, 61)
        ]}
        path = instructor.backup_records(ScriptedClient([{"snapshot": snapshot}]), self.config, self.directory)
        self.assertEqual(json.loads(path.read_text()), snapshot)
        self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)

    def test_legacy_backup_rejects_a_thousand_records_without_writing_any_file(self):
        snapshot = {**self.snapshot, "rows": [self.snapshot["rows"][0]] * 1000}
        with self.assertRaises(storage_client.TransportError):
            instructor.backup_records(ScriptedClient([{"snapshot": snapshot}]), self.config, self.directory)
        self.assertFalse((self.directory / "backups").exists())

    def test_raw_backup_transport_keeps_its_explicit_eight_mebibyte_response_bound(self):
        self.assertEqual(storage_client.MAX_BACKUP_RESPONSE_BYTES, 8 * 1024 * 1024)
        opener = EchoOpener(raw=b"x" * (storage_client.MAX_BACKUP_RESPONSE_BYTES + 1))
        client = storage_client.ApiClient(API_URL, opener=opener)
        with self.assertRaisesRegex(storage_client.TransportError, "exceeded the size limit"):
            client.send(storage_client.new_request("admin.backup", adminToken=self.config["adminToken"]))
        self.assertEqual(len(opener.requests), 1)

    def test_sport_only_verification_refuses_to_change_created_team(self):
        organization = {
            **TEAM_DRAFT, "homeCity": "Fictional City", "nickname": "Mustangs",
            "organizationId": "7a35f5d6-1018-4ea2-9657-25775c9d937c", "sport": "soccer",
            "creationStatus": "created", "createdAt": RECORD["updatedAt"],
        }
        created = {**ONBOARDING_RECORD, "stage": "team-home", "organization": organization}
        second = {**ONBOARDING_RECORD, "gameId": "league-002"}
        client = ScriptedClient([
            {"service": "sports-storage", "storageReady": True},
            {"created": 0, "existing": 2}, {"record": created}, {"record": second},
        ])
        with self.assertRaisesRegex(storage_client.ConfigurationError, "will not reset"):
            instructor.verify_integration(client, self.config, self.directory)
        self.assertFalse(any(request["action"] in {"student.save", "admin.save", "admin.resetTeam"} for request in client.requests))

    def test_concurrent_check_has_one_winner_and_one_conflict(self):
        barrier = threading.Barrier(2)
        lock = threading.Lock()
        before = {**RECORD, "version": 4}
        after = None

        class RaceClient:
            def send(self, request):
                nonlocal after
                if request["action"] == "student.get":
                    return {"record": after or before}
                barrier.wait(timeout=5)
                with lock:
                    if after is not None:
                        raise storage_client.ApiError("CONFLICT", "Changed", False)
                    after = {**RECORD, "version": 5, "sport": request["sport"]}
                    return {"record": after}

        message = instructor.verify_concurrency(RaceClient(), self.directory, "a" * 43)
        self.assertIn("one success and one conflict", message)
        self.assertFalse(instructor.pending_paths(self.directory))

    def test_concurrent_busy_result_is_inconclusive_and_preserves_retry(self):
        before = {**RECORD, "version": 4}

        class BusyClient:
            def send(self, request):
                if request["action"] == "student.get":
                    return {"record": before}
                raise storage_client.ApiError("BUSY", "Try later", True)

        with self.assertRaisesRegex(storage_client.TransportError, "inconclusive"):
            instructor.verify_concurrency(BusyClient(), self.directory, "a" * 43)
        self.assertEqual(len(instructor.pending_paths(self.directory)), 2)


if __name__ == "__main__":
    unittest.main()
