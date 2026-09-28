#!/bin/bash
set -euo pipefail

# ShopSavvy CLI release.
#
# Builds standalone binaries for every platform the Homebrew formula serves,
# packages each as a .tar.gz, publishes them to a GitHub release tagged
# v<version> (version comes from package.json), then regenerates
# Formula/shopsavvy.rb in the shopsavvy/homebrew-shopsavvy tap with the new
# URLs and sha256s and pushes it.
#
# The formula installs these prebuilt binaries instead of compiling main with
# bun on the user's machine: Homebrew 6+ refuses to load a dependency from a
# third-party tap (oven-sh/bun) the user hasn't tapped and trusted, so the old
# build-from-source formula failed for anyone on current Homebrew.
#
# Usage (from this repo's root):
#   ./script-release.sh
#
# Requires: bun, gh (authenticated with push access to shopsavvy/*).

if [ ! -f "src/cli.ts" ] || ! grep -q '"name": "shopsavvy-cli"' package.json 2>/dev/null; then
  echo "ERROR: run this from the shopsavvy-cli repo root (expected src/cli.ts and package.json name shopsavvy-cli)."
  exit 1
fi

VERSION="$(bun -e 'console.log(require("./package.json").version)')"
TAG="v${VERSION}"
TARGETS="darwin-arm64 darwin-x64 linux-x64 linux-arm64"
TAP_REPO="shopsavvy/homebrew-shopsavvy"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "ERROR: working tree has uncommitted changes; commit them before releasing."
  exit 1
fi

if gh release view "$TAG" >/dev/null 2>&1; then
  echo "ERROR: release $TAG already exists. Bump the version in package.json first."
  exit 1
fi

# The CLI prints this on `shopsavvy version`; a mismatch would ship binaries
# that report the wrong version.
if ! grep -q "$VERSION" src/cli.ts; then
  echo "ERROR: src/cli.ts does not contain version $VERSION — update the version string there too."
  exit 1
fi

bun install --frozen-lockfile

OUT="dist/release-$VERSION"
mkdir -p "$OUT"

for T in $TARGETS; do
  echo "Building $T..."
  bun build --compile --minify --target="bun-$T" src/cli.ts --outfile "$OUT/$T/shopsavvy"
  tar -czf "$OUT/shopsavvy-$VERSION-$T.tar.gz" -C "$OUT/$T" shopsavvy
done

# Smoke-test the binary for this machine before anything is published.
HOST_T="$(uname -s | tr '[:upper:]' '[:lower:]')-$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/')"
if [ -x "$OUT/$HOST_T/shopsavvy" ]; then
  REPORTED="$("$OUT/$HOST_T/shopsavvy" version)"
  if [ "$REPORTED" != "shopsavvy $VERSION" ]; then
    echo "ERROR: $HOST_T binary reports '$REPORTED', expected 'shopsavvy $VERSION'"
    exit 1
  fi
  echo "Smoke test OK: $REPORTED"
fi

sha_of() { shasum -a 256 "$OUT/shopsavvy-$VERSION-$1.tar.gz" | cut -d' ' -f1; }

git tag "$TAG"
git push origin "$TAG"

gh release create "$TAG" \
  --title "ShopSavvy CLI $VERSION" \
  --notes "Install with Homebrew: \`brew install shopsavvy/shopsavvy/shopsavvy\`, or download the binary for your platform below." \
  $(for T in $TARGETS; do echo "$OUT/shopsavvy-$VERSION-$T.tar.gz"; done)

BASE="https://github.com/shopsavvy/shopsavvy-cli/releases/download/$TAG"

FORMULA="$(cat <<EOF
class Shopsavvy < Formula
  desc "Price comparison from your terminal - search products, compare prices, track deals"
  homepage "https://shopsavvy.com/integrations/cli"
  version "$VERSION"
  license "MIT"

  on_macos do
    on_arm do
      url "$BASE/shopsavvy-$VERSION-darwin-arm64.tar.gz"
      sha256 "$(sha_of darwin-arm64)"
    end
    on_intel do
      url "$BASE/shopsavvy-$VERSION-darwin-x64.tar.gz"
      sha256 "$(sha_of darwin-x64)"
    end
  end

  on_linux do
    on_arm do
      url "$BASE/shopsavvy-$VERSION-linux-arm64.tar.gz"
      sha256 "$(sha_of linux-arm64)"
    end
    on_intel do
      url "$BASE/shopsavvy-$VERSION-linux-x64.tar.gz"
      sha256 "$(sha_of linux-x64)"
    end
  end

  def install
    bin.install "shopsavvy"
  end

  test do
    assert_match "shopsavvy #{version}", shell_output("#{bin}/shopsavvy version")
  end
end
EOF
)"

TAP_DIR="$(mktemp -d)"
gh repo clone "$TAP_REPO" "$TAP_DIR" -- --quiet
printf '%s\n' "$FORMULA" > "$TAP_DIR/Formula/shopsavvy.rb"
git -C "$TAP_DIR" add Formula/shopsavvy.rb
git -C "$TAP_DIR" commit -m "shopsavvy $VERSION: install prebuilt release binaries (no bun dependency)"
git -C "$TAP_DIR" push origin HEAD

echo ""
echo "Released $TAG and updated $TAP_REPO."
echo "Verify with: brew install shopsavvy/shopsavvy/shopsavvy && shopsavvy version"
