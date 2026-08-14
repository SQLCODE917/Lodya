from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[4]
HARNESS_ROOT = REPO_ROOT / "tools" / "agent-harness"
HARNESS_SOURCE = HARNESS_ROOT / "src"
PROJECT_CONFIG = HARNESS_ROOT / "lodya-project.toml"
SCHEMA = REPO_ROOT / ".agent" / "schemas" / "task-manifest-v1.schema.json"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(*arguments: str, cwd: Path = REPO_ROOT) -> subprocess.CompletedProcess[str]:
    environment = os.environ.copy()
    environment["PYTHONPATH"] = str(HARNESS_SOURCE)
    environment["LODYA_AGENT_PROJECT_CONFIG"] = str(PROJECT_CONFIG)
    return subprocess.run(
        [
            sys.executable,
            "-c",
            "from kotekomi_devtools.cli import entrypoint; entrypoint()",
            *arguments,
        ],
        cwd=cwd,
        env=environment,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )


def git(repository: Path, *arguments: str) -> str:
    result = subprocess.run(
        ["git", *arguments],
        cwd=repository,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )
    return result.stdout.strip()


def initialize_repository(repository: Path) -> str:
    git(repository, "init", "-q")
    git(repository, "config", "user.email", "fixture@example.test")
    git(repository, "config", "user.name", "Fixture")
    (repository / ".agent" / "schemas").mkdir(parents=True)
    (repository / ".agent" / "schemas" / SCHEMA.name).write_bytes(SCHEMA.read_bytes())
    (repository / "docs").mkdir()
    (repository / "docs" / "leaf.md").write_text("# Accepted Leaf\n", encoding="utf-8")
    (repository / "protected.py").write_text("VALUE = 'frozen'\n", encoding="utf-8")
    (repository / "allowed.txt").write_text("baseline\n", encoding="utf-8")
    git(repository, "add", ".")
    git(repository, "commit", "-q", "-m", "fixture baseline")
    return git(repository, "rev-parse", "HEAD")


def write_manifest(repository: Path, baseline: str, *, maximum_lines: int = 100) -> Path:
    manifest = repository / ".agent" / "tasks" / "fixture-task.toml"
    manifest.parent.mkdir(parents=True, exist_ok=True)
    manifest.write_text(
        f'''schema_version = 1
task_id = "fixture-task"
title = "Fixture Task"
status = "ready_for_implementation"
series_id = "lodya-modernization-v1"
task_class = "repository-tooling"
model_profile = "test-agent"
baseline_revision = "{baseline}"
tdd_path = "docs/leaf.md"
tdd_sha256 = "{sha256(repository / 'docs' / 'leaf.md')}"
goal = "Prove the harness contract."
depends_on = []
allowed_paths = ["allowed.txt"]
reference_paths = []
stop_conditions = ["protected contract changes"]

[readiness]
authority = "The accepted leaf owns behavior."
contract_family = "agent-harness"
dominant_outcome = "The fixture command is verified."
failure_policy = "Invalid input fails closed."
legacy_disposition = "No legacy behavior remains."
negative_proof = "Protected files remain unchanged."
public_entry_point = "kotekomi-agent"
scope_policy = "Only allowed.txt can change."
side_effect_boundary = "Only explicit output files can change."
unresolved_decisions = []

[budget]
maximum_production_files = 1
maximum_test_files = 1
maximum_production_diff_lines = {maximum_lines}

[[protected_artifacts]]
kind = "leaf-tdd"
path = "docs/leaf.md"
sha256 = "{sha256(repository / 'docs' / 'leaf.md')}"

[[protected_artifacts]]
kind = "acceptance-test"
path = "protected.py"
sha256 = "{sha256(repository / 'protected.py')}"

[[acceptance]]
id = "fixture-check"
argv = ["{sys.executable}", "-c", "print('fixture passed')"]
timeout_seconds = 30
profile = "portable-local"
''',
        encoding="utf-8",
    )
    return manifest


class GuidanceContractTests(unittest.TestCase):
    def test_root_guidance_routes_every_repeatable_task(self) -> None:
        guidance = (REPO_ROOT / "AGENTS.md").read_text(encoding="utf-8")
        self.assertIn("## Purpose", guidance)
        self.assertIn("## Read Order", guidance)
        self.assertIn("## Task Routing", guidance)
        self.assertIn("## Authority Order", guidance)
        expected_routes = {
            "writing a TDD": ("writing-tdds.md", "documentation-style.md"),
            "changing Domain Core": ("domain.md", "architecture.md", "testing.md"),
            "changing Application Layer": ("architecture.md", "domain.md", "testing.md"),
            "adding or changing an Adapter": ("adapters.md", "architecture.md", "testing.md"),
            "changing coordinated planning": ("planner.md", "domain.md", "testing.md"),
            "changing the HTTP API": ("api.md", "architecture.md", "testing.md"),
            "changing the Web Application": ("web.md", "testing.md"),
            "adding a SQLite migration": ("migrations.md", "adapters.md", "testing.md"),
            "changing fixtures": ("fixtures.md", "testing.md"),
            "changing the Agent Harness": ("harness.md", "testing.md"),
            "finishing any task": ("docs/CHECK_PLAN.md", "output-format.md"),
        }
        for task, reads in expected_routes.items():
            route = next(line for line in guidance.splitlines() if f"| {task} |" in line)
            for required_read in reads:
                self.assertIn(required_read, route)

    def test_task_guides_are_indexed_and_actionable(self) -> None:
        guide_names = {
            "writing-tdds.md",
            "documentation-style.md",
            "domain.md",
            "architecture.md",
            "testing.md",
            "adapters.md",
            "planner.md",
            "api.md",
            "web.md",
            "migrations.md",
            "fixtures.md",
            "harness.md",
            "output-format.md",
        }
        index = (REPO_ROOT / "docs" / "agent" / "README.md").read_text(encoding="utf-8")
        for name in guide_names:
            guide = REPO_ROOT / "docs" / "agent" / name
            self.assertTrue(guide.is_file(), name)
            self.assertIn(name, index)
            if name not in {"writing-tdds.md", "documentation-style.md", "output-format.md"}:
                text = guide.read_text(encoding="utf-8")
                self.assertIn("## Boundary", text, name)
                self.assertIn("## Forbidden Dependencies", text, name)
                self.assertIn("## Checks", text, name)

    def test_package_guidance_links_required_guides(self) -> None:
        expected = {
            "packages/domain/AGENTS.md": ("domain.md", "architecture.md", "testing.md"),
            "packages/application/AGENTS.md": ("architecture.md", "domain.md", "testing.md"),
            "packages/adapters/AGENTS.md": ("adapters.md", "architecture.md", "testing.md"),
            "packages/api-contracts/AGENTS.md": ("api.md", "testing.md"),
            "packages/test-support/AGENTS.md": ("fixtures.md", "testing.md"),
            "apps/api/AGENTS.md": ("api.md", "architecture.md", "testing.md"),
            "apps/web/AGENTS.md": ("web.md", "testing.md"),
            "tools/agent-harness/AGENTS.md": ("harness.md", "testing.md"),
        }
        for relative_path, guides in expected.items():
            text = (REPO_ROOT / relative_path).read_text(encoding="utf-8")
            for guide in guides:
                self.assertIn(guide, text, relative_path)

    def test_product_terms_have_no_declared_synonyms(self) -> None:
        domain = (REPO_ROOT / "docs" / "agent" / "domain.md").read_text(encoding="utf-8")
        for term in ("Kitchen User", "Customer", "Recipe", "Service Date", "Kitchen Day Plan"):
            self.assertEqual(domain.count(f"| {term} |"), 1)
        self.assertNotIn("client |", domain.lower())
        self.assertNotIn("dish plan |", domain.lower())


class HarnessContractTests(unittest.TestCase):
    def test_cli_exposes_the_required_harness_surface(self) -> None:
        result = run("--help")
        self.assertEqual(result.returncode, 0, result.stderr)
        for command in (
            "validate-task",
            "preflight-task",
            "scope-audit",
            "budget-audit",
            "lifecycle-check",
            "verification-plan",
            "run-check",
            "verify-checks",
            "write-receipt",
            "goal-check",
            "task-retrospective",
            "receipt-chain-status",
        ):
            self.assertIn(command, result.stdout)

    def test_invalid_input_is_stable_and_has_no_traceback(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "invalid.toml"
            path.write_text("schema_version = 1\n", encoding="utf-8")
            first = run("validate-task", str(path))
            second = run("validate-task", str(path))
        self.assertNotEqual(first.returncode, 0)
        self.assertEqual(first.stdout, second.stdout)
        self.assertNotIn("Traceback", first.stderr + first.stdout)
        payload = json.loads(first.stdout)
        self.assertEqual(payload["status"], "invalid")
        self.assertTrue(payload["diagnostics"])

    def test_manifest_preflight_scope_and_budget_fail_closed(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            repository = Path(directory)
            baseline = initialize_repository(repository)
            manifest = write_manifest(repository, baseline, maximum_lines=2)
            validation = run("validate-task", str(manifest), cwd=repository)
            self.assertEqual(validation.returncode, 0, validation.stderr)
            preflight = run("preflight-task", str(manifest), cwd=repository)
            self.assertEqual(preflight.returncode, 0, preflight.stdout + preflight.stderr)

            (repository / "outside.txt").write_text("outside\n", encoding="utf-8")
            scope = run(
                "scope-audit", str(manifest), "--base", baseline, "--worktree", cwd=repository
            )
            self.assertEqual(scope.returncode, 1)
            self.assertEqual(json.loads(scope.stdout)["status"], "scope_violation")
            (repository / "outside.txt").unlink()

            (repository / "allowed.txt").write_text("candidate\n", encoding="utf-8")
            lifecycle = run(
                "lifecycle-check",
                str(manifest),
                "--phase",
                "candidate",
                "--base",
                baseline,
                "--worktree",
                cwd=repository,
            )
            self.assertEqual(lifecycle.returncode, 0, lifecycle.stdout + lifecycle.stderr)
            self.assertEqual(json.loads(lifecycle.stdout)["status"], "ready")

            (repository / "allowed.txt").write_text(
                "one\ntwo\nthree\nfour\nfive\n", encoding="utf-8"
            )
            budget = run(
                "budget-audit", str(manifest), "--base", baseline, "--worktree", cwd=repository
            )
            self.assertEqual(budget.returncode, 1)
            self.assertEqual(json.loads(budget.stdout)["status"], "over_budget")

    def test_verification_execution_preserves_argument_arrays(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            record = root / "check.json"
            log = root / "check.log"
            result = run(
                "run-check",
                "argument-check",
                "--output",
                str(record),
                "--log",
                str(log),
                "--",
                sys.executable,
                "-c",
                "import sys; print(sys.argv[1])",
                "--looks-like-an-option",
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            payload = json.loads(record.read_text(encoding="utf-8"))
            self.assertEqual(payload["argv"][-1], "--looks-like-an-option")
            self.assertEqual(payload["log_sha256"], sha256(log))

    def test_receipt_chain_detects_digest_mismatch(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            receipt = root / "receipt.json"
            receipt.write_text('{"result":"passed"}\n', encoding="utf-8")
            result = run(
                "receipt-chain-status",
                "--task-id",
                "fixture-task",
                "--phase",
                "candidate",
                "--receipt",
                f"candidate={receipt}",
                "--expect",
                f"candidate={'0' * 64}",
                "--required",
                "candidate",
            )
        self.assertEqual(result.returncode, 1)
        payload = json.loads(result.stdout)
        self.assertEqual(payload["status"], "blocked")
        self.assertEqual(payload["receipts"][0]["status"], "digest_mismatch")

    def test_retrospective_keeps_separate_tdd_metrics(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            records = root / "records"
            records.mkdir()
            events = (
                ("candidate", "failed", "implementation", "2026-08-14T10:00:00+00:00"),
                ("repair", "failed", "oracle", "2026-08-14T10:01:00+00:00"),
                ("candidate", "passed", "", "2026-08-14T10:02:00+00:00"),
            )
            for index, (kind, result, failure_class, created_at) in enumerate(events):
                payload = {
                    "schema_version": 1,
                    "task_id": "fixture-task",
                    "record_kind": kind,
                    "result": result,
                    "created_at": created_at,
                    "input_records": {},
                    "artifacts": {},
                    "fields": {"failure_class": failure_class} if failure_class else {},
                }
                (records / f"{index}.json").write_text(
                    json.dumps(payload, sort_keys=True), encoding="utf-8"
                )
            output = root / "retrospective.json"
            markdown = root / "retrospective.md"
            result = run(
                "task-retrospective",
                str(records),
                "--output",
                str(output),
                "--markdown",
                str(markdown),
                "--task-id",
                "fixture-task",
                "--allow-incomplete",
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            payload = json.loads(output.read_text(encoding="utf-8"))
        self.assertFalse(payload["tdd_metrics"]["first_candidate_passed"])
        self.assertEqual(payload["tdd_metrics"]["repair_attempts"], 1)
        self.assertEqual(payload["tdd_metrics"]["failure_classes"], {"implementation": 1, "oracle": 1})
        self.assertNotIn("effectiveness_score", payload)

    def test_harness_and_product_import_boundaries_are_independent(self) -> None:
        source = "\n".join(
            path.read_text(encoding="utf-8")
            for path in sorted((HARNESS_SOURCE / "kotekomi_devtools").glob("*.py"))
        )
        for forbidden in ("packages.domain", "packages.application", "packages.adapters"):
            self.assertNotIn(forbidden, source)
        for root in (REPO_ROOT / "src", REPO_ROOT / "packages", REPO_ROOT / "apps"):
            if not root.exists():
                continue
            for path in root.rglob("*.ts"):
                self.assertNotIn("kotekomi_devtools", path.read_text(encoding="utf-8"))

    def test_lodya_project_adapter_contains_no_kotekomi_paths(self) -> None:
        text = PROJECT_CONFIG.read_text(encoding="utf-8")
        self.assertIn('project_name = "Lodya"', text)
        self.assertIn('state_root = "~/.local/state/lodya/agent-runs"', text)
        self.assertNotIn("packages/devtools", text)
        self.assertNotIn("KoteKomi", text)


if __name__ == "__main__":
    unittest.main()
