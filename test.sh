#!/bin/bash
set -e

echo "ShopSavvy CLI Tests"
echo "==================="

if [ "$1" = "--integration" ]; then
  if [ -z "$SHOPSAVVY_API_KEY" ]; then
    echo "Set SHOPSAVVY_API_KEY env var to run integration tests"
    echo "  Get a key at https://shopsavvy.com/data"
    exit 1
  fi
  echo "Running integration tests (live API)..."
  echo ""

  echo "Testing config set-key..."
  bun run src/cli.ts config set-key "$SHOPSAVVY_API_KEY"
  echo "  OK"

  echo "Testing usage..."
  bun run src/cli.ts usage
  echo "  OK"

  echo "Testing search..."
  bun run src/cli.ts search "airpods pro" --limit 2
  echo "  OK"

  echo "Testing search (JSON)..."
  RESULT=$(bun run src/cli.ts search "airpods pro" --limit 1 --json)
  if echo "$RESULT" | grep -q '"success"'; then
    echo "  OK (JSON output valid)"
  else
    echo "  FAIL"
    exit 1
  fi

  echo "Testing price..."
  bun run src/cli.ts price B0BSHF7WHW
  echo "  OK"

  echo "Testing history..."
  bun run src/cli.ts history B0BSHF7WHW --days 7
  echo "  OK"

  echo "Testing deals..."
  bun run src/cli.ts deals --limit 3
  echo "  OK"

  echo ""
  echo "All integration tests passed"
else
  echo "Running structural checks..."
  echo ""

  echo "Checking required files..."
  REQUIRED="src/cli.ts src/config.ts src/format.ts package.json README.md"
  MISSING=0
  for f in $REQUIRED; do
    if [ ! -f "$f" ]; then
      echo "  Missing: $f"
      MISSING=$((MISSING + 1))
    fi
  done
  if [ $MISSING -eq 0 ]; then
    echo "  All required files present ($(echo $REQUIRED | wc -w | tr -d ' ') files)"
  else
    echo "  $MISSING required files missing"
    exit 1
  fi

  echo "Checking TypeScript syntax..."
  if command -v bun &> /dev/null; then
    ERRORS=0
    for f in src/*.ts; do
      if ! bun build --no-bundle "$f" --outfile /tmp/shopsavvy-cli-check.js > /dev/null 2>&1; then
        echo "  Syntax error: $f"
        ERRORS=$((ERRORS + 1))
      fi
    done
    if [ $ERRORS -eq 0 ]; then
      echo "  All TypeScript files pass syntax check"
    else
      echo "  $ERRORS files have syntax errors"
      exit 1
    fi
    rm -f /tmp/shopsavvy-cli-check.js
  else
    echo "  bun not installed -- skipping syntax check"
  fi

  echo "Checking help output..."
  if command -v bun &> /dev/null; then
    HELP=$(bun run src/cli.ts help 2>&1 || true)
    if echo "$HELP" | grep -q "shopsavvy.*command"; then
      echo "  Help output OK"
    else
      echo "  Help output missing or broken"
      exit 1
    fi
  fi

  echo "Checking version output..."
  if command -v bun &> /dev/null; then
    VER=$(bun run src/cli.ts version 2>&1 || true)
    if echo "$VER" | grep -q "shopsavvy"; then
      echo "  Version output OK"
    else
      echo "  Version output missing or broken"
      exit 1
    fi
  fi

  echo ""
  echo "All unit checks passed"
fi
