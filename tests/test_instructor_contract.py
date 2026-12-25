"""Exercise the Python client against the actual pure Apps Script core offline.

The transport is a local subprocess mock, so this does not verify Google services,
browser CORS, or real cross-device persistence.
"""

from __future__ import annotations

import csv
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import instructor
import storage_client

ROOT = Path(__file__).resolve().parents[1]
NODE = os.environ.get("NODE_BIN") or shutil.which("node")
if not NODE and Path("/Applications/ChatGPT.app/Contents/Resources/node").is_file():
    NODE = "/Applications/ChatGPT.app/Contents/Resources/node"

RUNNER = r"""
global.Week2Core = require(require('node:path').join(require('node:path').dirname(process.argv[1]), 'Week2.gs'));
global.LeagueCore = require(require('node:path').join(require('node:path').dirname(process.argv[1]), 'League.gs'));
const core = require(process.argv[1]);
const {createHash, randomUUID} = require('node:crypto');
const {createInterface} = require('node:readline');
const clone = (value) => JSON.parse(JSON.stringify(value));
const hash = (value) => createHash('sha256').update(value).digest('hex');
let service;
let rows = [];
let features = null;
createInterface({input: process.stdin}).on('line', (line) => {
  if (!service) {
    const config = JSON.parse(line);
    service = core.createService({
      repository: {
        readAll: () => clone(rows),
        append: (incoming) => { rows.push(...clone(incoming)); },
        writeState: (row, state) => {
          rows.find((item) => item.gameId === row.gameId).state = clone(state);
        },
      },
      isConfigured: () => true,
      adminTokenHash: config.adminHash,
      hash,
      readFeatureState: () => clone(features),
      writeFeatureState: state => { features = clone(state); },
      now: () => '2026-12-19T00:00:00.000Z',
      newId: () => randomUUID(),
      lock: {tryLock: () => true, releaseLock: () => {}},
      flush: () => {},
    });
    process.stdout.write('ready\n');
  } else {
    process.stdout.write(JSON.stringify(service.handleText(line)) + '\n');
  }
});
"""


class MockGoogleResponse:
    def __init__(self, data):
        self.data = data

    def read(self, limit):
        return self.data[:limit]

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class CoreOpener:
    def __init__(self, process):
        self.process = process
        self.lock = threading.Lock()
        self.requests = []

    def open(self, request, timeout):
        # Serialize pipe I/O exactly as the backend's script lock serializes its
        # critical section; the CLI still submits its race on two worker threads.
        with self.lock:
            self.requests.append(json.loads(request.data))
            self.process.stdin.write(request.data.decode() + "\n")
            self.process.stdin.flush()
            response = self.process.stdout.readline()
        if not response:
            raise storage_client.TransportError("Offline backend subprocess stopped.")
        return MockGoogleResponse(response.encode())


@unittest.skipUnless(NODE, "Node is needed only for the offline JavaScript contract test")
class PythonAppsScriptContractTests(unittest.TestCase):
    def test_complete_python_workflow_uses_actual_backend_protocol(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / "private"
            instructor.setup_files(directory, 3)
            config = instructor.load_config(directory)
            with (directory / "access-codes.csv").open(newline="") as stream:
                issued = list(csv.DictReader(stream))
            # Exercise literal custom values in the private mapping and hash-only
            # setup protocol. Keep the third generated code for compatibility.
            issued[0]["accessCode"] = "1"
            issued[1]["accessCode"] = " Space !?É "
            with (directory / "access-codes.csv").open("w", newline="") as stream:
                writer = csv.DictWriter(stream, fieldnames=instructor.CODE_FIELDS)
                writer.writeheader()
                writer.writerows(issued)
            initial = json.loads((directory / "initial-records.json").read_text())
            for record, row in zip(initial, issued):
                record["codeHash"] = hashlib.sha256(row["accessCode"].encode()).hexdigest()
            instructor.write_json(directory / "initial-records.json", initial)
            process = subprocess.Popen(
                [NODE, "-e", RUNNER, str(ROOT / "backend/apps_script/Core.gs")],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                text=True,
            )
            try:
                process.stdin.write(json.dumps({"adminHash": hashlib.sha256(config["adminToken"].encode()).hexdigest()}) + "\n")
                process.stdin.flush()
                self.assertEqual(process.stdout.readline(), "ready\n")
                opener = CoreOpener(process)
                client = storage_client.ApiClient(
                    "https://script.google.com/macros/s/OFFLINE_TEST_DEPLOYMENT/exec",
                    opener=opener,
                )
                messages = instructor.verify_integration(client, config, directory)
                self.assertEqual([request["accessCode"] for request in opener.requests if request["action"] == "student.get"][:2], [row["accessCode"] for row in issued[:2]])
                self.assertEqual(len(messages), 8)
                self.assertIn("simultaneous", messages[5])
                self.assertIn("Still required", messages[-1])
                records = instructor.list_records(client, config["adminToken"])
                self.assertEqual(len(records), 3)
                self.assertEqual(instructor.student_record(client, issued[2]["accessCode"])["gameId"], "league-003")
                with self.assertRaises(storage_client.ApiError) as wrong_case:
                    instructor.student_record(client, issued[1]["accessCode"].lower())
                self.assertEqual(wrong_case.exception.code, "AUTH")
                self.assertEqual(records[0]["sport"], "volleyball")
                self.assertIsNone(records[1]["sport"])
                # A later initialization must preserve the updated state.
                result = instructor.initialize(client, config, directory)
                self.assertEqual(result, {"created": 0, "existing": 3})
                self.assertEqual(instructor.list_records(client, config["adminToken"]), records)
                self.assertEqual(records[0]["saveSchemaVersion"], 3)
                self.assertEqual(records[0]["stage"], "team-creation")
                flags = instructor.feature_settings(client, config["adminToken"])
                self.assertEqual(flags["featureVersion"], 0)
                enabled = instructor.set_feature(client, config, directory, "teamStats", True, 0)
                self.assertTrue(enabled["features"]["teamStats"])
                with self.assertRaises(storage_client.ApiError) as conflict:
                    instructor.set_feature(client, config, directory, "teamStats", False, 0)
                self.assertEqual(conflict.exception.code, "CONFLICT")
                instructor.set_feature(client, config, directory, "teamStats", False, 1)
                locked = instructor.set_feature(client, config, directory, "recruiting", False, 2)
                self.assertFalse(locked["features"]["recruiting"])
                self.assertFalse(instructor.list_records(client, config["adminToken"])[0]["features"]["recruiting"])
                instructor.set_feature(client, config, directory, "recruiting", True, 3)
                self.assertEqual(instructor.list_records(client, config["adminToken"]), records)
                first_code = instructor.access_code_rows(directory)[0]["accessCode"]
                created = storage_client.validate_record(client.send(storage_client.new_request(
                    "student.createTeam", accessCode=first_code, sport="football",
                    expectedVersion=records[0]["version"], branding={
                        "homeCity": "Fictional City", "nickname": "Mustangs",
                        "primaryColor": "#0D2C6C", "secondaryColor": "#61AEE1", "logoId": "mustangs",
                    },
                ))["record"])
                self.assertEqual(created["stage"], "team-home")
                self.assertEqual(created["organization"]["sport"], "football")
                initialized = client.send(storage_client.new_request(
                    "student.league.initialize", accessCode=first_code, expectedVersion=created["version"],
                ))["record"]
                self.assertEqual(len(initialized["league"]["candidates"]), 25)
                self.assertTrue(initialized["league"]["discretionary"]["available"])
                created = storage_client.validate_record(initialized)
                self.assertNotIn("league", created)
                self.assertEqual(instructor.student_record(client, first_code), created)
                with self.assertRaises(storage_client.ApiError) as finalized:
                    instructor.mutation(client, directory, storage_client.new_request(
                        "admin.save", adminToken=config["adminToken"], gameId="league-001",
                        sport="soccer", expectedVersion=created["version"],
                    ))
                self.assertEqual(finalized.exception.code, "FINALIZED")
                self.assertFalse(instructor.pending_paths(directory))
                backup = instructor.backup_records(client, config, directory)
                snapshot = json.loads(backup.read_text())
                self.assertEqual(snapshot["rows"][0]["state"]["organization"], created["organization"])
                reset = instructor.reset_team(client, config, directory, "league-001", created["version"])
                reset_request = opener.requests[-1]
                self.assertEqual(reset["record"]["stage"], "sport-selection")
                self.assertIsNone(reset["record"]["organization"])
                self.assertIsNone(reset["record"]["sport"])
                self.assertEqual(reset["record"]["version"], created["version"] + 1)
                self.assertEqual(reset["record"]["teamDraft"]["homeCity"], "")
                replayed = client.send(reset_request)
                self.assertTrue(replayed["replayed"])
                self.assertEqual(storage_client.validate_record(replayed["record"]), reset["record"])
                self.assertEqual(instructor.student_record(client, first_code), reset["record"])
            finally:
                process.stdin.close()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
                process.stdout.close()
                process.stderr.close()


if __name__ == "__main__":
    unittest.main()
