#!/usr/bin/env bash
# Existing back-label production environment only. Run from a clean checkout of the reviewed commit.
set -euo pipefail
set +x
export AWS_PAGER="" AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1
cd "$(dirname "$0")/.."
[[ $(git remote get-url origin) =~ ^(https://github.com/|git@github.com:)woodeastern2-pixel/back-label(\.git)?$ ]] || { echo "back-label 저장소를 확인해 주세요." >&2; exit 1; }
git diff --quiet && git diff --cached --quiet || { echo "커밋되지 않은 수정이 있습니다." >&2; exit 1; }
target=(--app back-label --env production)
# A missing app must not cause an accidental create. Do not print variable values.
aws amplifygen3 deployment get "${target[@]}" > /dev/null
vars=$(aws amplifygen3 var list "${target[@]}")
if ! grep -qw GENRANK_API_KEY <<< "$vars"; then
  if [[ -n "${GENRANK_API_KEY:-}" ]]; then
    printf '%s' "$GENRANK_API_KEY" | aws amplifygen3 var set GENRANK_API_KEY --secret "${target[@]}"
  else
    echo '운영 키가 없습니다. 다음 AWS 비공개 입력란에 기존 GenRank 키를 입력해 주세요.'
    aws amplifygen3 var set GENRANK_API_KEY --secret "${target[@]}"
  fi
fi
unset vars GENRANK_API_KEY
# Build only the committed tree. Never include local files or untracked .env files in the upload.
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
git archive HEAD | tar -x -C "$stage"
echo "back-label production · $(git rev-parse HEAD)"
cd "$stage"
aws amplifygen3 deploy "${target[@]}"
BASE=https://back-label.amplify.app node scripts/check-live.mjs
