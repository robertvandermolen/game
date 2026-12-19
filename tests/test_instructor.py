"""Offline tests; generated credentials remain in temporary directories."""

from __future__ import annotations

import csv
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


class TransportTests(unittest.TestCase):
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

    def test_record_projection_refuses_extra_private_fields(self):
        with self.assertRaises(storage_client.TransportError):
            storage_client.validate_record({**RECORD, "codeHash": "must-not-be-returned"})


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
