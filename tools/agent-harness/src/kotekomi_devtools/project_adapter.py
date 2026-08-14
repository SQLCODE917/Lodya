"""Lodya-owned repository paths and deterministic check rules."""

from __future__ import annotations

import os
import tomllib
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, cast

type PathCategory = Literal["production", "test", "other"]

_CONFIG_ENVIRONMENT_VARIABLE = "LODYA_AGENT_PROJECT_CONFIG"


class ProjectConfigurationError(ValueError):
    """Raised when the repository adapter is absent or malformed."""


@dataclass(frozen=True)
class ConfiguredCheck:
    id: str
    argv: tuple[str, ...]
    reason: str


@dataclass(frozen=True)
class PathRule:
    prefix: str
    check_ids: tuple[str, ...]


@dataclass(frozen=True)
class ProjectConfiguration:
    project_name: str
    state_root: Path
    production_roots: tuple[str, ...]
    test_roots: tuple[str, ...]
    checks: tuple[ConfiguredCheck, ...]
    path_rules: tuple[PathRule, ...]

    def classify(self, path: str) -> PathCategory:
        if any(_matches(root, path) for root in self.test_roots):
            return "test"
        if any(_matches(root, path) for root in self.production_roots):
            return "production"
        return "other"

    def checks_for(self, path: str) -> tuple[ConfiguredCheck, ...]:
        required = {
            identifier
            for rule in self.path_rules
            if _matches(rule.prefix, path)
            for identifier in rule.check_ids
        }
        return tuple(check for check in self.checks if check.id in required)


def load_project_configuration(path: Path | None = None) -> ProjectConfiguration:
    """Load and validate the repository adapter without importing product code."""
    config_path = path or _configured_path()
    try:
        parsed = tomllib.loads(config_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, tomllib.TOMLDecodeError) as error:
        raise ProjectConfigurationError("project configuration is not readable TOML") from error

    configuration = cast(dict[str, object], parsed)
    project_name = _required_string(configuration, "project_name")
    state_root = Path(_required_string(configuration, "state_root")).expanduser()
    production_roots = _string_array(configuration, "production_roots")
    test_roots = _string_array(configuration, "test_roots")
    checks = _checks(configuration)
    path_rules = _path_rules(configuration, {check.id for check in checks})
    return ProjectConfiguration(
        project_name,
        state_root,
        production_roots,
        test_roots,
        checks,
        path_rules,
    )


def _configured_path() -> Path:
    configured = os.environ.get(_CONFIG_ENVIRONMENT_VARIABLE)
    return (
        Path(configured)
        if configured
        else Path(__file__).resolve().parents[2] / "lodya-project.toml"
    )


def _required_string(value: Mapping[str, object], key: str) -> str:
    item = value.get(key)
    if not isinstance(item, str) or not item:
        raise ProjectConfigurationError(f"project configuration requires {key}")
    return item


def _string_array(value: Mapping[str, object], key: str) -> tuple[str, ...]:
    item = value.get(key)
    if not isinstance(item, list):
        raise ProjectConfigurationError(f"project configuration requires {key} strings")
    entries = cast(list[object], item)
    if not all(isinstance(entry, str) and entry for entry in entries):
        raise ProjectConfigurationError(f"project configuration requires {key} strings")
    return tuple(cast(str, entry) for entry in entries)


def _checks(value: Mapping[str, object]) -> tuple[ConfiguredCheck, ...]:
    raw = value.get("checks")
    if not isinstance(raw, list):
        raise ProjectConfigurationError("project configuration requires checks")
    checks: list[ConfiguredCheck] = []
    for item in cast(list[object], raw):
        if not isinstance(item, Mapping):
            raise ProjectConfigurationError("configured check must be a table")
        table = cast(Mapping[str, object], item)
        checks.append(
            ConfiguredCheck(
                _required_string(table, "id"),
                _string_array(table, "argv"),
                _required_string(table, "reason"),
            )
        )
    if len({check.id for check in checks}) != len(checks):
        raise ProjectConfigurationError("configured check ids must be unique")
    return tuple(checks)


def _path_rules(value: Mapping[str, object], check_ids: set[str]) -> tuple[PathRule, ...]:
    raw = value.get("path_rules")
    if not isinstance(raw, list):
        raise ProjectConfigurationError("project configuration requires path_rules")
    rules: list[PathRule] = []
    for item in cast(list[object], raw):
        if not isinstance(item, Mapping):
            raise ProjectConfigurationError("path rule must be a table")
        table = cast(Mapping[str, object], item)
        rule = PathRule(_required_string(table, "prefix"), _string_array(table, "check_ids"))
        if unknown := set(rule.check_ids) - check_ids:
            raise ProjectConfigurationError(
                f"path rule refers to unknown checks: {sorted(unknown)}"
            )
        rules.append(rule)
    return tuple(rules)


def _matches(root: str, path: str) -> bool:
    return root == path or (root.endswith("/") and path.startswith(root))
