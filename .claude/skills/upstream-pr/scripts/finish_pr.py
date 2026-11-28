"""Clean up after a pull request was merged upstream.

Checks that the branch's pull request against the upstream repository is
merged, syncs the fork's main with upstream, pulls it into the local main
and deletes the feature branch locally and on the fork.

The upstream repository squash-merges, so a merged branch never looks
merged to `git branch -d`. The branch is only force-deleted after GitHub
says its pull request was merged and the squash commit is in main.

Usage:
    python finish_pr.py [BRANCH] [--dry-run]

BRANCH defaults to the current branch. --dry-run prints what would change
and changes nothing. Exit codes: 0 done, 1 error, 2 the PR is not merged.
"""

import argparse
import json
import re
import subprocess
import sys

BASE = "main"


def run(*args: str, check: bool = True) -> str:
    result = subprocess.run(
        args, check=False, capture_output=True, text=True, encoding="utf-8"
    )
    if check and result.returncode != 0:
        sys.exit(f"Failed: {' '.join(args)}\n{result.stderr.strip()}")
    return result.stdout.strip()


def change(dry_run: bool, *args: str) -> None:
    """Runs a command that changes something, or only prints it."""
    print(("would run: " if dry_run else "running: ") + " ".join(args))
    if not dry_run:
        run(*args)


def repo_of(remote: str) -> str:
    """owner/name of a remote, from an SSH or HTTPS URL."""
    url = run("git", "remote", "get-url", remote, check=False)
    match = re.search(r"github\.com[:/](.+?)(?:\.git)?/?$", url)
    if not match:
        sys.exit(
            f"The remote '{remote}' is missing or not on GitHub: {url or '(none)'}"
        )
    return match.group(1)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("branch", nargs="?")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    upstream, fork = repo_of("upstream"), repo_of("origin")
    branch = args.branch or run("git", "branch", "--show-current")
    if not branch or branch == BASE:
        sys.exit(f"Name the feature branch; '{branch or 'detached HEAD'}' is not one.")

    prs = json.loads(
        run(
            "gh",
            "pr",
            "list",
            "--repo",
            upstream,
            "--head",
            branch,
            "--state",
            "all",
            "--json",
            "number,state,url,headRepositoryOwner,mergeCommit",
        )
    )
    owner = fork.split("/")[0].lower()
    prs = [
        pr
        for pr in prs
        if (pr.get("headRepositoryOwner") or {}).get("login", "").lower() == owner
    ]
    if not prs:
        sys.exit(f"No pull request from {fork}:{branch} against {upstream}.")
    merged = [pr for pr in prs if pr["state"] == "MERGED"]
    if not merged:
        pr = prs[0]
        print(f"{pr['url']} is {pr['state'].lower()}, not merged. Nothing was changed.")
        sys.exit(2)
    pr = merged[0]
    squash = pr["mergeCommit"]["oid"]
    print(f"{pr['url']} is merged as {squash[:7]}.")

    current = run("git", "branch", "--show-current")
    if current == branch and run("git", "status", "--porcelain"):
        sys.exit(
            f"'{branch}' has uncommitted changes. "
            "Commit or stash them first; nothing was changed."
        )

    # The fork's main first, so origin/main and upstream/main agree.
    change(
        args.dry_run, "gh", "repo", "sync", fork, "--source", upstream, "--branch", BASE
    )
    change(args.dry_run, "git", "fetch", "--prune", "origin")
    change(args.dry_run, "git", "fetch", "upstream", BASE)

    if current == branch:
        change(args.dry_run, "git", "switch", BASE)
    if current in (branch, BASE):
        change(args.dry_run, "git", "pull", "--ff-only", "origin", BASE)
    else:
        # Another branch is checked out and stays so: update main without switching.
        change(args.dry_run, "git", "fetch", "origin", f"{BASE}:{BASE}")

    if not args.dry_run:
        contained = (
            subprocess.run(
                ["git", "merge-base", "--is-ancestor", squash, BASE], check=False
            ).returncode
            == 0
        )
        if not contained:
            sys.exit(
                f"The squash commit {squash[:7]} is not in the local {BASE}; "
                f"'{branch}' was kept."
            )

    if run("git", "branch", "--list", branch):
        change(args.dry_run, "git", "branch", "-D", branch)
    else:
        print(f"No local branch '{branch}'.")
    if run("git", "ls-remote", "--heads", "origin", branch):
        change(args.dry_run, "git", "push", "origin", "--delete", branch)
    else:
        print(f"No branch '{branch}' on {fork}.")

    print(
        "Dry run: nothing was changed."
        if args.dry_run
        else f"Done: {BASE} is up to date and '{branch}' is gone."
    )


if __name__ == "__main__":
    main()
