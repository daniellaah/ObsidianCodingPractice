import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import bot_queue as q


class BotQueueTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.item = {"issue": 29, "branch": "orca/issue-29", "issue_key": "approved"}
        for target, value in [("STORE", Path(temp.name)), ("allowed_issues", lambda: {29})]:
            change = patch.object(q, target, value)
            change.start()
            self.addCleanup(change.stop)

        def select(role, allowed, exclude=()):
            if 29 not in exclude and (allowed is None or 29 in allowed):
                return self.item.copy()

        change = patch.object(q, "select", side_effect=select)
        self.select = change.start()
        self.addCleanup(change.stop)

    def test_no_window_or_manual_trigger_cannot_admit(self):
        with patch.object(q, "allowed_issues", return_value=set()):
            self.assertIsNone(q.available("build", reserve=True))
        self.select.assert_not_called()
        with patch.object(q, "allowed_issues", side_effect=[{29}, set()]):
            self.assertIsNone(q.available("review", reserve=True))
        self.assertEqual(q.claims("review"), {})

    def test_precheck_is_read_only_claim_is_durable(self):
        self.assertEqual(q.available("build"), self.item)
        self.assertEqual(q.claims("build"), {})
        r = q.available("build", reserve=True)
        self.assertEqual(q.verify("build", 29, r["token"]), self.item)
        self.assertIsNone(q.available("build", reserve=True))
        self.assertIsNone(q.available("build"))

    def test_stale_receipt_and_scope_change(self):
        r = q.available("review", reserve=True)
        with self.assertRaises(ValueError):
            q.verify("review", 29, "invalid")
        self.item["sha"] = "new"
        with self.assertRaises(ValueError):
            q.verify("review", 29, r["token"])

    def test_requested_issue_cannot_start_another_one(self):
        self.assertIsNone(q.available("build", reserve=True, number=30))
        self.assertEqual(q.claims("build"), {})

    def test_local_receipt_requires_node_24_and_passing_checks(self):
        import subprocess
        settings = {"node": 24, "verify": [["npm", "run", "verify"], ["git", "diff", "--exit-code", "--", "styles.css"]]}
        change = patch.object(q, "CONFIG", settings)
        change.start()
        self.addCleanup(change.stop)
        sha = "a" * 40
        token = q.available("build", reserve=True)["token"]
        receipt = q.STORE / f"verified-{sha}.txt"
        origin = f"git@github.com:{q.REPO}.git"
        clean_commit = [origin, self.item["branch"], "", sha]
        with patch.object(q.subprocess, "check_output", side_effect=[*clean_commit, "22"]):
            with self.assertRaisesRegex(ValueError, "Node 24"):
                q.tested(29, token, q.STORE)
        self.assertFalse(receipt.exists())
        with patch.object(q.subprocess, "check_output", side_effect=[*clean_commit, "24", sha, b"src/plugin.ts\0", "v24.0.0"]), \
             patch.object(q.subprocess, "run", side_effect=[None, subprocess.CalledProcessError(1, "git")]):
            with self.assertRaises(subprocess.CalledProcessError):
                q.tested(29, token, q.STORE)
        self.assertFalse(receipt.exists())
        with patch.object(q.subprocess, "check_output", side_effect=[*clean_commit, "24", sha, b"src/plugin.ts\0", "v24.0.0", sha, ""]), \
             patch.object(q.subprocess, "run") as run:
            q.tested(29, token, q.STORE)
        self.assertEqual([call.args[0] for call in run.call_args_list],
                         [["npm", "run", "verify"], ["git", "diff", "--exit-code", "--", "styles.css"]])
        self.assertIn(sha, receipt.read_text())

    def test_completed_build_and_independent_review_on_same_sha(self):
        import sys
        r = q.available("build", reserve=True)
        args = ["bot_queue.py", "finish", "build", "29", r["token"]]
        with patch.object(sys, "argv", args), self.assertRaises(ValueError):
            q.main()
        self.select.side_effect = lambda role, allowed, exclude=(): (
            dict(self.item, pr=42, sha="a"*40) if role == "review" and 29 not in exclude else None)
        with patch.object(sys, "argv", args):
            q.main()
        self.assertIsNone(q.available("build"))
        review = q.available("review", reserve=True)
        self.assertEqual(review["item"]["sha"], "a"*40)
        self.select.side_effect = lambda *args, **kwargs: None
        with patch.object(sys, "argv", ["bot_queue.py", "finish", "review", "29", review["token"]]):
            q.main()
        self.assertEqual(q.claims("review"), {})
