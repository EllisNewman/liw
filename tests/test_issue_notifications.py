"""Run the workflow's Slack script locally without network or Python dependencies."""

import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = (ROOT / ".github/workflows/issue-to-slack.yml").read_text()
# Extract this workflow's single, final literal run block, not general YAML.
HEADER, SEPARATOR, BLOCK = WORKFLOW.partition("        run: |\n")
if not SEPARATOR or any(line and not line.startswith(" " * 10)
                        for line in BLOCK.splitlines()):
    raise ValueError("Expected one final Slack run block; update the test extractor.")
SCRIPT = "\n".join(line[10:] for line in BLOCK.splitlines()) + "\n"


class IssueNotificationsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.capture = self.directory / "slack.json"
        self.arguments = self.directory / "curl-arguments.txt"
        self.marker = self.directory / "shell-injection-marker"
        self.event = {
            "action": "opened",
            "repository": {"full_name": "example/project"},
            "issue": {
                "number": 42,
                "html_url": "https://github.com/example/project/issues/42",
                "title": '测试 & <@everyone> $(touch "$MOCK_MARKER") `id` "quoted"',
                "body": "BODY_MUST_NOT_BE_SENT",
            },
        }
        event_path = self.directory / "event.json"
        event_path.write_text(json.dumps(self.event))
        self.script_path = self.directory / "slack-step.sh"
        self.script_path.write_text(SCRIPT)
        curl = self.directory / "curl"
        curl.write_text(
            '#!/bin/sh\n'
            'cat > "$MOCK_CAPTURE"\n'
            'printf "%s\\n" "$@" > "$MOCK_ARGUMENTS"\n'
            'exit "${MOCK_CURL_EXIT:-0}"\n'
        )
        curl.chmod(0o755)
        self.env = {
            "PATH": str(self.directory) + ":" + os.defpath + ":/opt/homebrew/bin",
            "GITHUB_EVENT_PATH": str(event_path),
            "SLACK_WEBHOOK_URL": "https://example.invalid/mock-webhook",
            "MOCK_CAPTURE": str(self.capture),
            "MOCK_ARGUMENTS": str(self.arguments),
            "MOCK_MARKER": str(self.marker),
        }

    def run_slack(self, overrides=None):
        return subprocess.run(
            ["bash", "-e", str(self.script_path)],
            env={**self.env, **(overrides or {})},
            capture_output=True, text=True, timeout=10,
        )

    def test_workflow_trigger_and_single_slack_job(self):
        # Focused structure guards; these deliberately do not implement YAML parsing.
        trigger = HEADER.split("on:\n", 1)[1].split("\npermissions:", 1)[0]
        self.assertEqual(trigger.strip(), "issues:\n    types: [opened]")
        jobs = HEADER.split("\njobs:\n", 1)[1]
        self.assertEqual(re.findall(r"^  ([\w-]+):", jobs, re.MULTILINE), ["notify"])
        self.assertNotRegex(jobs, r"(?m)^    needs:")
        self.assertIn("permissions: {}", HEADER)
        self.assertIn("SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}", HEADER)
        self.assertNotIn("${{", SCRIPT)

    def test_slack_entry_point_escapes_title_and_preserves_payload(self):
        result = self.run_slack()
        self.assertEqual(result.returncode, 0, result.stderr)
        title = self.event["issue"]["title"]
        escaped = title.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        self.assertEqual(json.loads(self.capture.read_text()), {
            "text": "[LIW ISSUE] example/project#42 · " + escaped
                    + "\n<https://github.com/example/project/issues/42|打开 Issue>",
            "unfurl_links": False,
            "unfurl_media": False,
        })
        self.assertFalse(self.marker.exists(), "Issue text must not execute in the shell")
        self.assertEqual(self.arguments.read_text().splitlines(), [
            "--silent", "--show-error", "--fail-with-body",
            "-H", "Content-Type: application/json",
            "--data-binary", "@-", self.env["SLACK_WEBHOOK_URL"],
        ])

    def test_missing_webhook_fails_without_calling_curl(self):
        result = self.run_slack({"SLACK_WEBHOOK_URL": ""})
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Missing SLACK_WEBHOOK_URL repository secret", result.stderr)
        self.assertFalse(self.capture.exists())

    def test_curl_failure_fails_the_step(self):
        result = self.run_slack({"MOCK_CURL_EXIT": "7"})
        self.assertEqual(result.returncode, 7)


if __name__ == "__main__":
    unittest.main()
