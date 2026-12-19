"""Exercise the Python client against the actual pure Apps Script core offline.

The transport is a local subprocess mock, so this does not verify Google services,
browser CORS, or real cross-device persistence.
"""

from __future__ import annotations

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
const core = require(process.argv[1]);
const {createHash} = require('node:crypto');
const {createInterface} = require('node:readline');
const clone = (value) => JSON.parse(JSON.stringify(value));
const hash = (value) => createHash('sha256').update(value).digest('hex');
let service;
let rows = [];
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
      now: () => '2026-12-19T00:00:00.000Z',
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

    def open(self, request, timeout):
        # Serialize pipe I/O exactly as the backend's script lock serializes its
        # critical section; the CLI still submits its race on two worker threads.
        with self.lock:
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
            process = subprocess.Popen(
                [NODE, "-e", RUNNER, str(ROOT / "backend/apps_script/Core.gs")],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                text=True,
            )
            try:
                process.stdin.write(json.dumps({"adminHash": hashlib.sha256(config["adminToken"].encode()).hexdigest()}) + "\n")
                process.stdin.flush()
                self.assertEqual(process.stdout.readline(), "ready\n")
                client = storage_client.ApiClient(
                    "https://script.google.com/macros/s/OFFLINE_TEST_DEPLOYMENT/exec",
                    opener=CoreOpener(process),
                )
                messages = instructor.verify_integration(client, config, directory)
                self.assertEqual(len(messages), 8)
                self.assertIn("simultaneous", messages[5])
                self.assertIn("Still required", messages[-1])
                records = instructor.list_records(client, config["adminToken"])
                self.assertEqual(len(records), 3)
                self.assertEqual(records[0]["sport"], "volleyball")
                self.assertIsNone(records[1]["sport"])
                # A later initialization must preserve the updated state.
                result = instructor.initialize(client, config, directory)
                self.assertEqual(result, {"created": 0, "existing": 3})
                self.assertEqual(instructor.list_records(client, config["adminToken"]), records)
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
