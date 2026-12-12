#!/usr/bin/env bash
# Called only on a push to main. Any missing evidence or API failure means run all gates.
set -euo pipefail

repo="repos/$GITHUB_REPOSITORY"
tree=$(git rev-parse 'HEAD^{tree}')
pr=$(gh api "$repo/commits/$GITHUB_SHA/pulls" |
  jq -ce --arg repo "$GITHUB_REPOSITORY" --arg sha "$GITHUB_SHA" '
    map(select(.merged_at and .merge_commit_sha == $sha and .base.ref == "main" and .head.repo.full_name == $repo))
    | if length == 1 then .[0] else empty end')
head=$(jq -er '.head.sha' <<< "$pr")
number=$(jq -er '.number' <<< "$pr")

# The run's head SHA names the PR branch. Its checkout was GitHub's synthetic merge,
# so we must also verify the tree recorded by the successful gate for this PR.
run=$(gh api "$repo/actions/workflows/quality.yml/runs?event=pull_request&head_sha=$head&per_page=1" |
  jq -er --arg repo "$GITHUB_REPOSITORY" --arg tree "$tree" '
    .workflow_runs[0] | select(.conclusion == "success" and .head_repository.full_name == $repo
      and .head_commit.tree_id == $tree) | .id')
gh api "$repo/actions/runs/$run/jobs?per_page=100" |
  jq -e --arg proof "Verified PR #$number tree $tree" '
    any(.jobs[]; .name == "Quality gates passed" and .conclusion == "success"
      and any(.steps[]; .name == $proof and .conclusion == "success"))' > /dev/null

echo "Matched PR #$number at tree $tree in successful run $run"
