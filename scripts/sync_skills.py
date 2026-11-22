#!/usr/bin/env python3
"""Sync upstream Rex skill ZIP archives into a skills.sh-compatible repository layout."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import posixpath
import re
import shutil
import stat
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

USER_AGENT = "rexnow-community-skills-sync/1.0 (+https://github.com/rexnow-community/skills)"
MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024
MAX_EXTRACT_BYTES = 100 * 1024 * 1024
MAX_EXTRACT_FILES = 5000
IGNORED_BASENAMES = {".DS_Store", "Thumbs.db"}


@dataclass
class SyncResult:
    name: str
    url: str
    status: str  # "added" | "updated" | "unchanged" | "removed"
    content_sha256: str
    zip_sha256: str
    etag: str | None
    last_modified: str | None
    file_count: int
    description: str


def compute_dir_hash(directory: Path) -> tuple[str, int]:
    """Compute a deterministic SHA-256 digest over all files in a directory."""
    hasher = hashlib.sha256()
    files: list[tuple[str, Path]] = []
    for path in directory.rglob("*"):
        if path.is_file():
            rel = path.relative_to(directory).as_posix()
            files.append((rel, path))

    files.sort(key=lambda item: item[0].encode("utf-8"))
    for rel, path in files:
        data = path.read_bytes()
        mode_tag = b"x" if os.access(path, os.X_OK) else b"f"
        hasher.update(rel.encode("utf-8"))
        hasher.update(b"\x00")
        hasher.update(mode_tag)
        hasher.update(b"\x00")
        hasher.update(str(len(data)).encode("ascii"))
        hasher.update(b"\x00")
        hasher.update(data)
    return hasher.hexdigest(), len(files)


def download_archive(url: str, dest: Path, retries: int = 3, timeout: int = 30) -> dict[str, Any]:
    """Download a remote ZIP file with retries and size validation."""
    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Accept": "application/zip, application/octet-stream, */*",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                hasher = hashlib.sha256()
                total = 0
                with dest.open("wb") as fh:
                    while True:
                        chunk = resp.read(65536)
                        if not chunk:
                            break
                        total += len(chunk)
                        if total > MAX_DOWNLOAD_BYTES:
                            raise ValueError(
                                f"Archive exceeds max download size ({MAX_DOWNLOAD_BYTES} bytes): {url}"
                            )
                        hasher.update(chunk)
                        fh.write(chunk)

                return {
                    "zipSha256": hasher.hexdigest(),
                    "zipBytes": total,
                    "etag": resp.headers.get("ETag"),
                    "lastModified": resp.headers.get("Last-Modified"),
                }
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = exc
            if attempt < retries:
                delay = 2**attempt
                print(
                    f"[warn] Download failed for {url} (attempt {attempt}/{retries}): {exc}; retrying in {delay}s...",
                    file=sys.stderr,
                )
                time.sleep(delay)
    raise RuntimeError(f"Failed to download {url} after {retries} attempts: {last_error}") from last_error


def should_ignore_member(parts: tuple[str, ...]) -> bool:
    if not parts:
        return True
    if "__MACOSX" in parts:
        return True
    basename = parts[-1]
    if basename in IGNORED_BASENAMES or basename.startswith("._"):
        return True
    return False


def safe_extract_zip(zip_path: Path, extract_dir: Path) -> None:
    """Safely extract a ZIP archive, preventing Zip Slip, symlinks, and zip bombs."""
    total_bytes = 0
    file_count = 0
    extract_root = extract_dir.resolve()

    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            raw_name = info.filename.replace("\\", "/")
            if raw_name.startswith("/") or re.match(r"^[A-Za-z]:", raw_name):
                raise ValueError(f"Unsafe absolute path in ZIP archive: {info.filename}")

            normalized = posixpath.normpath(raw_name)
            if normalized in (".", "") or normalized.startswith("../") or "/../" in normalized:
                if normalized in (".", ""):
                    continue
                raise ValueError(f"Unsafe path traversal in ZIP archive: {info.filename}")

            parts = tuple(p for p in normalized.split("/") if p)
            if should_ignore_member(parts):
                continue

            unix_mode = info.external_attr >> 16
            if stat.S_ISLNK(unix_mode):
                raise ValueError(f"Symlinks are not allowed in skill archive: {info.filename}")

            target = (extract_root / Path(*parts)).resolve()
            if not target.is_relative_to(extract_root):
                raise ValueError(f"Archive entry escapes target directory: {info.filename}")

            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue

            file_count += 1
            if file_count > MAX_EXTRACT_FILES:
                raise ValueError(f"Archive exceeds max file count ({MAX_EXTRACT_FILES})")

            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info, "r") as src, target.open("wb") as dst:
                while True:
                    chunk = src.read(65536)
                    if not chunk:
                        break
                    total_bytes += len(chunk)
                    if total_bytes > MAX_EXTRACT_BYTES:
                        raise ValueError(
                            f"Archive exceeds max extracted size ({MAX_EXTRACT_BYTES} bytes)"
                        )
                    dst.write(chunk)

            if unix_mode and (unix_mode & 0o111):
                target.chmod(0o755)
            else:
                target.chmod(0o644)


def locate_skill_root(extract_dir: Path, expected_name: str) -> Path:
    """Locate the directory containing SKILL.md inside an extracted archive."""
    if (extract_dir / "SKILL.md").is_file():
        return extract_dir

    children = sorted(extract_dir.iterdir(), key=lambda p: p.name)
    if len(children) == 1 and children[0].is_dir() and (children[0] / "SKILL.md").is_file():
        return children[0]

    named_dir = extract_dir / expected_name
    if named_dir.is_dir() and (named_dir / "SKILL.md").is_file():
        return named_dir

    raise ValueError(
        f"Could not find SKILL.md at archive root or single top-level directory for '{expected_name}'"
    )


def parse_skill_frontmatter(skill_md: Path) -> dict[str, str]:
    """Parse minimal YAML frontmatter (name, description) from SKILL.md."""
    text = skill_md.read_text(encoding="utf-8")
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        raise ValueError(f"{skill_md} is missing YAML frontmatter opening '---'")

    end_idx = None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            end_idx = idx
            break
    if end_idx is None:
        raise ValueError(f"{skill_md} is missing YAML frontmatter closing '---'")

    frontmatter: dict[str, str] = {}
    i = 1
    while i < end_idx:
        line = lines[i]
        match = re.match(r"^([A-Za-z0-9_-]+)\s*:\s*(.*)$", line)
        if not match:
            i += 1
            continue
        key, raw_val = match.group(1), match.group(2).strip()
        if raw_val in ("|", ">", "|-", ">-"):
            block_lines: list[str] = []
            i += 1
            while i < end_idx and (lines[i].startswith((" ", "\t")) or lines[i].strip() == ""):
                block_lines.append(lines[i].strip())
                i += 1
            frontmatter[key] = " ".join(part for part in block_lines if part).strip()
            continue
        if len(raw_val) >= 2 and raw_val[0] == raw_val[-1] and raw_val[0] in ("'", '"'):
            raw_val = raw_val[1:-1]
        frontmatter[key] = raw_val
        i += 1

    return frontmatter


def validate_skill_dir(skill_dir: Path, expected_name: str) -> dict[str, str]:
    skill_md = skill_dir / "SKILL.md"
    if not skill_md.is_file():
        raise ValueError(f"Missing SKILL.md in {skill_dir}")

    meta = parse_skill_frontmatter(skill_md)
    name = meta.get("name", "").strip()
    description = meta.get("description", "").strip()
    if not name:
        raise ValueError(f"SKILL.md in '{expected_name}' is missing frontmatter 'name'")
    if not description:
        raise ValueError(f"SKILL.md in '{expected_name}' is missing frontmatter 'description'")
    if name != expected_name:
        raise ValueError(
            f"Frontmatter name '{name}' does not match configured source name '{expected_name}'"
        )
    return meta


def sync_all(
    repo_root: Path,
    config_path: Path,
    state_path: Path,
    dry_run: bool = False,
) -> tuple[list[SyncResult], bool]:
    config = json.loads(config_path.read_text(encoding="utf-8"))
    skills_dir = repo_root / config.get("skillsDir", "skills")
    sources = config.get("sources", [])
    if not isinstance(sources, list) or not sources:
        raise ValueError(f"No sources defined in {config_path}")

    prev_state: dict[str, Any] = {}
    if state_path.is_file():
        prev_state = json.loads(state_path.read_text(encoding="utf-8"))
    prev_skills: dict[str, Any] = prev_state.get("skills", {})

    new_skills_state: dict[str, Any] = {}
    results: list[SyncResult] = []
    any_changed = False
    configured_names: set[str] = set()

    if not dry_run:
        skills_dir.mkdir(parents=True, exist_ok=True)

    for source in sources:
        name = source["name"].strip()
        url = source["url"].strip()
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", name):
            raise ValueError(f"Invalid skill name '{name}': must match ^[a-z0-9][a-z0-9-]*$")
        if name in configured_names:
            raise ValueError(f"Duplicate skill name '{name}' in {config_path}")
        configured_names.add(name)

        with tempfile.TemporaryDirectory(prefix=f"sync-{name}-") as tmp:
            tmp_path = Path(tmp)
            zip_path = tmp_path / f"{name}.zip"
            extract_dir = tmp_path / "extracted"
            extract_dir.mkdir()

            print(f"[sync] Fetching {name} from {url} ...")
            dl_meta = download_archive(url, zip_path)
            safe_extract_zip(zip_path, extract_dir)
            staged_skill_dir = locate_skill_root(extract_dir, name)
            skill_meta = validate_skill_dir(staged_skill_dir, name)
            new_hash, file_count = compute_dir_hash(staged_skill_dir)

            target_dir = skills_dir / name
            if target_dir.is_dir():
                old_hash, _ = compute_dir_hash(target_dir)
                if old_hash == new_hash:
                    status = "unchanged"
                else:
                    status = "updated"
            else:
                status = "added"

            if status in ("added", "updated"):
                any_changed = True
                if not dry_run:
                    if target_dir.exists():
                        shutil.rmtree(target_dir)
                    shutil.copytree(staged_skill_dir, target_dir)
                new_skills_state[name] = {
                    "url": url,
                    "contentSha256": new_hash,
                    "zipSha256": dl_meta["zipSha256"],
                    "etag": dl_meta["etag"],
                    "lastModified": dl_meta["lastModified"],
                    "fileCount": file_count,
                }
            else:
                existing_entry = prev_skills.get(name)
                if existing_entry and existing_entry.get("contentSha256") == new_hash:
                    new_skills_state[name] = existing_entry
                else:
                    any_changed = True
                    new_skills_state[name] = {
                        "url": url,
                        "contentSha256": new_hash,
                        "zipSha256": dl_meta["zipSha256"],
                        "etag": dl_meta["etag"],
                        "lastModified": dl_meta["lastModified"],
                        "fileCount": file_count,
                    }

            results.append(
                SyncResult(
                    name=name,
                    url=url,
                    status=status,
                    content_sha256=new_hash,
                    zip_sha256=dl_meta["zipSha256"],
                    etag=dl_meta["etag"],
                    last_modified=dl_meta["lastModified"],
                    file_count=file_count,
                    description=skill_meta["description"],
                )
            )
            print(f"[sync] {name}: {status} ({file_count} files, content={new_hash[:12]})")

    # Clean up skills previously managed by sync-state.json that were removed from sources.json
    for prev_name in sorted(prev_skills.keys()):
        if prev_name not in configured_names:
            any_changed = True
            target_dir = skills_dir / prev_name
            if not dry_run and target_dir.exists():
                shutil.rmtree(target_dir)
            results.append(
                SyncResult(
                    name=prev_name,
                    url=prev_skills[prev_name].get("url", ""),
                    status="removed",
                    content_sha256="",
                    zip_sha256="",
                    etag=None,
                    last_modified=None,
                    file_count=0,
                    description="",
                )
            )
            print(f"[sync] {prev_name}: removed")

    new_state_obj = {
        "schemaVersion": 1,
        "skills": {k: new_skills_state[k] for k in sorted(new_skills_state.keys())},
    }
    if not dry_run and (any_changed or not state_path.is_file()):
        state_path.write_text(
            json.dumps(new_state_obj, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )

    return results, any_changed


def render_summary(results: list[SyncResult]) -> str:
    lines = [
        "### Rex Skills Sync Summary",
        "",
        "| Skill | Status | Files | Content SHA-256 | Upstream |",
        "| --- | --- | ---: | --- | --- |",
    ]
    for item in results:
        short_hash = f"`{item.content_sha256[:12]}`" if item.content_sha256 else "-"
        lines.append(
            f"| `{item.name}` | **{item.status}** | {item.file_count} | {short_hash} | {item.url} |"
        )
    lines.append("")
    return "\n".join(lines)


def build_commit_message(results: list[SyncResult]) -> str:
    changed = [r for r in results if r.status != "unchanged"]
    if not changed:
        return ""
    names = ", ".join(r.name for r in changed)
    subject = f"chore(skills): sync {names}"
    body_lines = [subject, ""]
    for item in changed:
        detail = (
            f"- {item.name}: {item.status} ({item.file_count} files, sha256:{item.content_sha256[:12]})"
            if item.status != "removed"
            else f"- {item.name}: removed"
        )
        body_lines.append(detail)
    return "\n".join(body_lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync upstream Rex skill ZIPs into this repo.")
    parser.add_argument(
        "--config",
        default="sources.json",
        help="Path to sources manifest JSON (relative to repo root or absolute).",
    )
    parser.add_argument(
        "--state",
        default="sync-state.json",
        help="Path to sync state JSON (relative to repo root or absolute).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Download and validate archives without writing changes to disk.",
    )
    parser.add_argument(
        "--summary-file",
        help="Optional path to write a Markdown sync summary.",
    )
    parser.add_argument(
        "--commit-message-file",
        help="Optional path to write a suggested Git commit message when changes exist.",
    )
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    config_path = Path(args.config)
    if not config_path.is_absolute():
        config_path = repo_root / config_path
    state_path = Path(args.state)
    if not state_path.is_absolute():
        state_path = repo_root / state_path

    results, any_changed = sync_all(
        repo_root=repo_root,
        config_path=config_path,
        state_path=state_path,
        dry_run=args.dry_run,
    )

    if args.summary_file:
        Path(args.summary_file).write_text(render_summary(results), encoding="utf-8")

    if args.commit_message_file:
        msg = build_commit_message(results)
        Path(args.commit_message_file).write_text(msg, encoding="utf-8")

    if any_changed:
        print("[sync] Changes detected.")
    else:
        print("[sync] All skills are already up to date.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
