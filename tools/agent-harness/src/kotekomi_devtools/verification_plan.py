"""Deterministic, project-configured verification planning."""

from __future__ import annotations

import json
import os
import shlex
import subprocess
import tomllib
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, cast

from kotekomi_devtools.project_adapter import (
    ProjectConfigurationError,
    load_project_configuration,
)

type JsonObject = dict[str, object]
type CheckSource = Literal["manifest", "configured-path"]


class VerificationPlanError(ValueError):
    """Raised when deterministic verification planning inputs cannot be read."""


@dataclass(frozen=True)
class VerificationDiagnostic:
    code: str
    location: str
    rule: str

    def as_json(self) -> dict[str, str]:
        return {"code": self.code, "location": self.location, "rule": self.rule}


@dataclass(frozen=True)
class VerificationCheck:
    id: str
    argv: tuple[str, ...]
    reason: str
    source: CheckSource

    def as_json(self) -> JsonObject:
        return {
            "id": self.id,
            "argv": list(self.argv),
            "command": shlex.join(self.argv),
            "reason": self.reason,
            "source": self.source,
        }


@dataclass(frozen=True)
class VerificationPlan:
    task_id: str
    base_revision: str
    head_revision: str
    changed_paths: tuple[str, ...]
    checks: tuple[VerificationCheck, ...]
    diagnostics: tuple[VerificationDiagnostic, ...]

    @property
    def ready(self) -> bool:
        return not self.diagnostics

    @property
    def exit_code(self) -> int:
        return 0 if self.ready else 1

    def as_json(self) -> JsonObject:
        return {
            "status": "ready" if self.ready else "not_ready",
            "schema_version": 1,
            "task_id": self.task_id,
            "base_revision": self.base_revision,
            "head_revision": self.head_revision,
            "changed_paths": list(self.changed_paths),
            "checks": [check.as_json() for check in self.checks],
            "diagnostics": [diagnostic.as_json() for diagnostic in self.diagnostics],
        }

    def markdown(self) -> str:
        lines = [
            f"# Verification Plan: {self.task_id}",
            "",
            f"Status: {'ready' if self.ready else 'not_ready'}",
            f"Base revision: `{self.base_revision}`",
            f"Head revision: `{self.head_revision}`",
            "",
            "## Changed paths",
            "",
        ]
        lines.extend(f"- `{path}`" for path in self.changed_paths)
        if not self.changed_paths:
            lines.append("- None.")
        lines.extend(["", "## Required checks", ""])
        for check in self.checks:
            lines.extend(
                [
                    f"- `{check.id}`",
                    f"  - Command: `{shlex.join(check.argv)}`",
                    f"  - Reason: {check.reason}",
                    f"  - Source: {check.source}",
                ]
            )
        if not self.checks:
            lines.append("- None.")
        lines.extend(["", "## Diagnostics", ""])
        lines.extend(
            (f"- `{item.code}` at `{item.location}`: {item.rule}" for item in self.diagnostics)
            if self.diagnostics
            else ("- None.",)
        )
        return "\n".join(lines) + "\n"


def write_verification_plan(
    manifest_path: Path,
    *,
    base_revision: str,
    head_revision: str,
    output: Path,
    markdown: Path,
) -> VerificationPlan:
    plan = build_verification_plan(
        manifest_path,
        base_revision=base_revision,
        head_revision=head_revision,
    )
    _write_text(output, json.dumps(plan.as_json(), indent=2, sort_keys=True) + "\n")
    _write_text(markdown, plan.markdown())
    return plan


def build_verification_plan(
    manifest_path: Path, *, base_revision: str, head_revision: str
) -> VerificationPlan:
    manifest = _load_manifest(manifest_path)
    changed_paths = _changed_paths(base_revision, head_revision)
    allowed_paths = _string_list(manifest, "allowed_paths")
    try:
        project = load_project_configuration()
    except ProjectConfigurationError as error:
        raise VerificationPlanError(str(error)) from error

    diagnostics = tuple(
        VerificationDiagnostic(
            "verification_plan.uncovered_changed_path",
            f"/changed_paths/{index}",
            "changed_paths_require_manifest_or_project_rule",
        )
        for index, path in enumerate(changed_paths)
        if not any(_allows(allowed, path) for allowed in allowed_paths)
        and not project.checks_for(path)
    )

    checks = {check.id: check for check in _acceptance_checks(manifest)}
    for path in changed_paths:
        for configured in project.checks_for(path):
            checks.setdefault(
                configured.id,
                VerificationCheck(
                    configured.id,
                    configured.argv,
                    configured.reason,
                    "configured-path",
                ),
            )
    return VerificationPlan(
        _required_string(manifest, "task_id"),
        base_revision,
        head_revision,
        changed_paths,
        tuple(sorted(checks.values(), key=lambda check: check.id)),
        diagnostics,
    )


def _load_manifest(path: Path) -> JsonObject:
    try:
        parsed = cast(object, tomllib.loads(path.read_text(encoding="utf-8")))
    except FileNotFoundError as error:
        raise VerificationPlanError("verification-plan manifest does not exist") from error
    except (OSError, UnicodeDecodeError, tomllib.TOMLDecodeError) as error:
        raise VerificationPlanError("verification-plan manifest is not readable TOML") from error
    if not isinstance(parsed, Mapping):
        raise VerificationPlanError("verification-plan manifest must be a TOML table")
    manifest = cast(JsonObject, parsed)
    _required_string(manifest, "task_id")
    _string_list(manifest, "allowed_paths")
    _acceptance_checks(manifest)
    return manifest


def _required_string(value: Mapping[str, object], key: str) -> str:
    item = value.get(key)
    if not isinstance(item, str) or not item:
        raise VerificationPlanError(f"verification-plan manifest requires {key}")
    return item


def _string_list(value: Mapping[str, object], key: str) -> tuple[str, ...]:
    item = value.get(key)
    if not isinstance(item, list):
        raise VerificationPlanError(f"verification-plan manifest requires {key} strings")
    entries = cast(list[object], item)
    if not all(isinstance(entry, str) for entry in entries):
        raise VerificationPlanError(f"verification-plan manifest requires {key} strings")
    return tuple(cast(str, entry) for entry in entries)


def _acceptance_checks(manifest: Mapping[str, object]) -> tuple[VerificationCheck, ...]:
    acceptance = manifest.get("acceptance")
    if not isinstance(acceptance, list):
        raise VerificationPlanError("verification-plan manifest requires acceptance checks")
    checks: list[VerificationCheck] = []
    for item in cast(list[object], acceptance):
        if not isinstance(item, Mapping):
            raise VerificationPlanError("verification-plan acceptance check must be a table")
        table = cast(Mapping[str, object], item)
        identifier = _required_string(table, "id")
        argv = _string_list(table, "argv")
        checks.append(VerificationCheck(identifier, argv, "manifest acceptance check", "manifest"))
    if len({check.id for check in checks}) != len(checks):
        raise VerificationPlanError(
            "verification-plan manifest acceptance check ids must be unique"
        )
    return tuple(checks)


def _allows(allowed_path: str, changed_path: str) -> bool:
    return allowed_path == changed_path or (
        allowed_path.endswith("/") and changed_path.startswith(allowed_path)
    )


def _changed_paths(base_revision: str, head_revision: str) -> tuple[str, ...]:
    result = _git("diff", "--name-only", "--no-renames", "-z", base_revision, head_revision)
    if result.returncode != 0:
        raise VerificationPlanError("verification-plan could not inspect the Git diff")
    return tuple(sorted(path.decode("utf-8") for path in result.stdout.split(b"\0") if path))


def _git(*arguments: str) -> subprocess.CompletedProcess[bytes]:
    try:
        return subprocess.run(
            ["git", "--no-optional-locks", *arguments],
            capture_output=True,
            check=False,
            env=os.environ | {"GIT_OPTIONAL_LOCKS": "0"},
        )
    except OSError as error:
        raise VerificationPlanError("verification-plan could not run Git") from error


def _write_text(path: Path, text: str) -> None:
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    except OSError as error:
        raise VerificationPlanError("verification-plan could not write output") from error
