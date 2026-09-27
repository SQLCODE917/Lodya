from __future__ import annotations

# Imports follow local source-path setup below.
# ruff: noqa: E402
import hashlib
import json
import os
import shlex
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Any, cast
from unittest.mock import patch

HARNESS_ROOT = Path(__file__).resolve().parents[2]
SOURCE_ROOT = HARNESS_ROOT / "src"
if str(SOURCE_ROOT) not in sys.path:
    sys.path.insert(0, str(SOURCE_ROOT))
os.environ.setdefault("LODYA_AGENT_PROJECT_CONFIG", str(HARNESS_ROOT / "lodya-project.toml"))

from kotekomi_devtools.goal_accountability import check_goals
from kotekomi_devtools.project_adapter import load_project_configuration
from kotekomi_devtools.receipt_writer import write_receipt
from kotekomi_devtools.task_retrospective import write_task_retrospective
from kotekomi_devtools.verification_execution import run_check, verify_check_records
from kotekomi_devtools.verification_plan import build_verification_plan


class ProjectAdapterTests(unittest.TestCase):
    def test_project_configuration_owns_paths_state_and_check_rules(self) -> None:
        project = load_project_configuration()

        self.assertEqual(project.project_name, "Lodya")
        self.assertTrue(str(project.state_root).endswith(".local/state/lodya/agent-runs"))
        self.assertEqual(
            project.classify("tools/agent-harness/src/kotekomi_devtools/cli.py"),
            "production",
        )
        self.assertEqual(
            project.classify("tools/agent-harness/tests/unit/test_harness_contracts.py"),
            "test",
        )
        self.assertEqual(project.classify("package.json"), "production")
        self.assertEqual(
            project.classify("tools/architecture/src/workspace-policy.mjs"),
            "production",
        )
        self.assertEqual(
            project.classify("tools/architecture/tests/unit/architecture.test.mjs"),
            "test",
        )
        self.assertEqual(
            project.classify("tools/product/tests/acceptance/test_recipe_catalog_contract.mjs"),
            "test",
        )
        self.assertEqual(
            project.classify(
                "tools/product/tests/acceptance/test_customer_constraints_contract.mjs"
            ),
            "test",
        )
        self.assertEqual(
            project.classify(
                "tools/product/tests/acceptance/"
                "test_coordinated_kitchen_day_planning_contract.mjs"
            ),
            "test",
        )
        self.assertEqual(project.classify("apps/api/src/customer-api.test.ts"), "test")
        self.assertEqual(project.classify("apps/api/src/recipe-api.test.ts"), "test")
        self.assertEqual(project.classify("apps/api/src/schedule-api.test.ts"), "test")
        self.assertEqual(project.classify("apps/api/src/kitchen-plan-api.test.ts"), "test")
        self.assertEqual(project.classify("apps/api/src/local-runtime.test.ts"), "test")
        self.assertEqual(
            project.classify("apps/web/src/application-shell.test.tsx"), "test"
        )
        self.assertEqual(
            project.classify("apps/web/src/kitchen-plan-screen.test.tsx"), "test"
        )
        self.assertEqual(project.classify("apps/web/src/schedule-screen.test.tsx"), "test")
        self.assertEqual(
            project.classify(
                "packages/adapters/src/sqlite-plan-template-subscription.test.ts"
            ),
            "test",
        )
        self.assertEqual(
            project.classify("packages/application/src/schedule-test-fixtures.ts"),
            "test",
        )
        self.assertEqual(
            project.classify("packages/application/src/planning-test-fixtures.ts"),
            "test",
        )
        self.assertEqual(
            project.classify("packages/domain/src/customer-menu.test.ts"),
            "test",
        )
        self.assertEqual(project.classify("apps/api/src/recipe-api.ts"), "production")
        self.assertEqual(project.classify("src/services/dietDay.service.test.ts"), "test")
        self.assertEqual(project.classify("src/index.ts"), "production")
        self.assertEqual(project.classify("tsoa.json"), "production")
        self.assertEqual(project.classify("unowned.txt"), "other")
        self.assertEqual(
            {check.id for check in project.checks_for("tools/agent-harness/src/x.py")},
            {
                "first-leaf-protected-contract",
                "agent-harness-unit-contract",
                "monorepo-boundaries-protected-contract",
                "architecture-unit-contract",
            },
        )
        self.assertEqual(
            {check.id for check in project.checks_for("package.json")},
            {
                "monorepo-boundaries-protected-contract",
                "architecture-unit-contract",
                "recipe-catalog-protected-contract",
                "customer-constraints-protected-contract",
                "plan-templates-subscriptions-protected-contract",
                "coordinated-kitchen-day-planning-protected-contract",
                "kitchen-plan-persistence-review-protected-contract",
                "local-kitchen-application-shell-protected-contract",
                "workspace-coverage",
                "recipe-sqlite-tests",
                "recipe-http-tests",
                "recipe-web-tests",
                "customer-domain-tests",
                "customer-application-tests",
                "customer-sqlite-tests",
                "customer-http-tests",
                "customer-web-tests",
                "plan-template-domain-tests",
                "schedule-application-tests",
                "schedule-sqlite-tests",
                "schedule-http-tests",
                "schedule-web-tests",
                "kitchen-day-domain-tests",
                "planning-scope-application-tests",
                "exact-planner-tests",
                "kitchen-plan-domain-tests",
                "kitchen-plan-application-tests",
                "kitchen-plan-sqlite-tests",
                "kitchen-plan-http-tests",
                "kitchen-plan-web-tests",
                "kitchen-plan-smoke",
                "local-runtime-tests",
                "application-shell-web-tests",
                "local-runtime-smoke",
                "development-runtime-smoke",
                "root-build",
                "root-check",
            },
        )
        self.assertEqual(
            {check.id for check in project.checks_for("apps/api/src/recipe-api.ts")},
            {
                "monorepo-boundaries-protected-contract",
                "architecture-unit-contract",
                "recipe-catalog-protected-contract",
                "customer-constraints-protected-contract",
                "plan-templates-subscriptions-protected-contract",
                "coordinated-kitchen-day-planning-protected-contract",
                "kitchen-plan-persistence-review-protected-contract",
                "local-kitchen-application-shell-protected-contract",
                "workspace-coverage",
                "recipe-http-tests",
                "customer-http-tests",
                "schedule-http-tests",
                "kitchen-plan-http-tests",
                "kitchen-plan-smoke",
                "local-runtime-tests",
                "local-runtime-smoke",
                "development-runtime-smoke",
                "root-build",
                "root-check",
            },
        )
        self.assertEqual(
            {check.id for check in project.checks_for("apps/web/src/recipe-catalog.tsx")},
            {
                "monorepo-boundaries-protected-contract",
                "architecture-unit-contract",
                "recipe-catalog-protected-contract",
                "customer-constraints-protected-contract",
                "plan-templates-subscriptions-protected-contract",
                "coordinated-kitchen-day-planning-protected-contract",
                "kitchen-plan-persistence-review-protected-contract",
                "local-kitchen-application-shell-protected-contract",
                "workspace-coverage",
                "recipe-web-tests",
                "customer-web-tests",
                "schedule-web-tests",
                "kitchen-plan-web-tests",
                "kitchen-plan-smoke",
                "application-shell-web-tests",
                "local-runtime-smoke",
                "development-runtime-smoke",
                "root-build",
                "root-check",
            },
        )
        self.assertEqual(
            {check.id for check in project.checks_for("packages/adapters/src/sqlite-recipe-repository.ts")},
            {
                "monorepo-boundaries-protected-contract",
                "architecture-unit-contract",
                "recipe-catalog-protected-contract",
                "customer-constraints-protected-contract",
                "plan-templates-subscriptions-protected-contract",
                "coordinated-kitchen-day-planning-protected-contract",
                "kitchen-plan-persistence-review-protected-contract",
                "workspace-coverage",
                "recipe-sqlite-tests",
                "customer-sqlite-tests",
                "schedule-sqlite-tests",
                "kitchen-plan-sqlite-tests",
                "root-build",
                "root-check",
            },
        )
        planning_checks = {
            check.id
            for check in project.checks_for(
                "packages/application/src/exact-kitchen-day-planner.ts"
            )
        }
        self.assertTrue(
            {
                "coordinated-kitchen-day-planning-protected-contract",
                "planning-scope-application-tests",
                "exact-planner-tests",
                "workspace-coverage",
                "architecture-unit-contract",
            }.issubset(planning_checks)
        )
        self.assertEqual(
            {check.id for check in project.checks_for("src/index.ts")},
            {
                "monorepo-boundaries-protected-contract",
                "local-kitchen-application-shell-protected-contract",
                "local-runtime-smoke",
                "development-runtime-smoke",
                "root-build",
                "root-check",
            },
        )


class VerificationTests(unittest.TestCase):
    def test_planner_combines_manifest_and_changed_path_checks_with_argv(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            manifest = Path(directory) / "task.toml"
            manifest.write_text(
                """
task_id = "fixture"
allowed_paths = ["tools/agent-harness/"]

[[acceptance]]
id = "first-leaf-protected-contract"
argv = ["python3", "-m", "unittest", "protected"]
""".lstrip(),
                encoding="utf-8",
            )
            with patch(
                "kotekomi_devtools.verification_plan._changed_paths",
                return_value=("tools/agent-harness/src/example.py",),
            ):
                plan = build_verification_plan(manifest, base_revision="base", head_revision="head")

        self.assertTrue(plan.ready)
        self.assertEqual(
            [check.id for check in plan.checks],
            [
                "agent-harness-unit-contract",
                "architecture-unit-contract",
                "first-leaf-protected-contract",
                "monorepo-boundaries-protected-contract",
            ],
        )
        plan_payload = cast(dict[str, Any], plan.as_json())
        checks = cast(list[dict[str, Any]], plan_payload["checks"])
        self.assertEqual(checks[0]["argv"][:3], ["python3", "-m", "unittest"])

    def test_verifier_requires_one_matching_passing_record_per_check(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            commands = {
                "one": (sys.executable, "-c", "print('one')"),
                "two": (sys.executable, "-c", "print('two')"),
            }
            plan_path = root / "plan.json"
            plan_path.write_text(
                json.dumps(
                    {
                        "checks": [
                            {"id": identifier, "command": shlex.join(argv)}
                            for identifier, argv in commands.items()
                        ]
                    }
                ),
                encoding="utf-8",
            )
            first = root / "one.json"
            second = root / "two.json"
            run_check("one", output=first, log=root / "one.log", argv=commands["one"])
            incomplete = verify_check_records(
                plan_path,
                run_records=(first,),
                output=root / "incomplete.json",
                markdown=root / "incomplete.md",
            )
            run_check("two", output=second, log=root / "two.log", argv=commands["two"])
            complete = verify_check_records(
                plan_path,
                run_records=(first, second),
                output=root / "complete.json",
                markdown=root / "complete.md",
            )

        self.assertFalse(incomplete.ready)
        self.assertTrue(complete.ready)


class EvidenceTests(unittest.TestCase):
    def test_receipt_hashes_each_referenced_evidence_file(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            evidence = root / "check.json"
            evidence.write_text('{"status":"passed"}\n', encoding="utf-8")
            receipt = root / "receipt.json"

            result = write_receipt(
                task_id="fixture",
                record_kind="candidate",
                result="passed",
                output=receipt,
                artifacts=[f"check={evidence}"],
            )
            payload = cast(dict[str, Any], json.loads(receipt.read_text(encoding="utf-8")))
            receipt_sha256 = hashlib.sha256(receipt.read_bytes()).hexdigest()
            evidence_sha256 = hashlib.sha256(evidence.read_bytes()).hexdigest()

        self.assertEqual(result.receipt_sha256, receipt_sha256)
        self.assertEqual(
            payload["artifacts"]["check"]["sha256"],
            evidence_sha256,
        )

    def test_goal_report_requires_matching_hashed_evidence(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            records = root / "records"
            records.mkdir()
            evidence = records / "verification.json"
            evidence.write_text('{"status":"ready"}\n', encoding="utf-8")
            goals = root / "goals.json"
            goals.write_text(
                json.dumps(
                    {
                        "schema_version": 1,
                        "task_id": "fixture",
                        "goals": [
                            {
                                "id": "G1",
                                "statement": "Prove the task.",
                                "disposition": "in_scope",
                                "evidence": [
                                    {
                                        "path": evidence.name,
                                        "sha256": hashlib.sha256(evidence.read_bytes()).hexdigest(),
                                    }
                                ],
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            report = check_goals(goals, records)

        self.assertTrue(report.ready)
        report_payload = cast(dict[str, Any], report.as_json())
        self.assertEqual(report_payload["counts"]["met"], 1)

    def test_retrospective_reports_completion_time_diff_and_first_pass_separately(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            records = root / "records"
            records.mkdir()
            scope = root / "scope.json"
            budget = root / "budget.json"
            verification = root / "verification.json"
            scope.write_text('{"status":"clean"}\n', encoding="utf-8")
            budget.write_text(
                '{"status":"within_budget","totals":{"production_diff_lines":7}}\n',
                encoding="utf-8",
            )
            verification.write_text('{"status":"ready"}\n', encoding="utf-8")
            events: tuple[dict[str, Any], ...] = (
                {
                    "record_kind": "candidate",
                    "result": "passed",
                    "created_at": "2026-08-14T10:00:00+00:00",
                    "artifacts": {
                        "scope": {"path": str(scope), "sha256": _sha256(scope)},
                        "budget": {"path": str(budget), "sha256": _sha256(budget)},
                    },
                },
                {
                    "record_kind": "verification",
                    "result": "checks_verified",
                    "created_at": "2026-08-14T10:01:00+00:00",
                    "artifacts": {
                        "verification": {
                            "path": str(verification),
                            "sha256": _sha256(verification),
                        }
                    },
                },
            )
            for index, event in enumerate(events):
                payload: dict[str, Any] = dict(event)
                payload.update(
                    {
                        "schema_version": 1,
                        "task_id": "fixture",
                        "input_records": cast(dict[str, object], {}),
                        "fields": cast(dict[str, object], {}),
                    }
                )
                payload.setdefault("artifacts", cast(dict[str, object], {}))
                (records / f"{index}.json").write_text(json.dumps(payload), encoding="utf-8")
            output = root / "retrospective.json"
            write_task_retrospective(
                records,
                output=output,
                markdown=root / "retrospective.md",
                task_id="fixture",
            )
            retrospective = cast(dict[str, Any], json.loads(output.read_text(encoding="utf-8")))
            metrics = retrospective["tdd_metrics"]

        self.assertEqual(
            metrics,
            {
                "budget_status": "complete",
                "candidate_attempts": 1,
                "elapsed_seconds": 60,
                "failure_classes": {},
                "first_candidate_passed": True,
                "production_diff_lines": 7,
                "repair_attempts": 0,
                "scope_status": "complete",
                "verification_status": "complete",
            },
        )


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


if __name__ == "__main__":
    unittest.main()
