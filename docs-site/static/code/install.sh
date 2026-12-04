#!/bin/sh
# Gets SpecWithCode with one line.
#
#   curl -fsSL https://specwithcode.com/install.sh | bash
#
# On a Mac with Apple silicon it downloads the desktop app's disk image from the latest GitHub
# release, checks it against the release's SHA256SUMS and the app's Apple Developer ID signature,
# and opens the app. The app then installs itself into Applications. Nothing is copied by this
# script, and a Mac that already has the app only gets it opened.
#
# On Linux it downloads the release's own installer (the server and its background service; you
# use it in a browser), checks it against SHA256SUMS and runs it. Desktop packages for Linux and
# Windows are on https://specwithcode.com/download.
#
# Add `-s -- --dry-run` after `bash` to see what it would do. Source: this file is
# docs-site/static/code/install.sh in https://github.com/anton-abyzov/specweave.
set -eu

repo="anton-abyzov/specwithcode"
dmg_name="SpecWithCode-arm64.dmg"
app_name="SpecWithCode.app"
team_id="NMCB2JZ7QG"
download_page="https://specwithcode.com/download"
releases_url="https://github.com/${repo}/releases"
base_url="${SPECWITHCODE_RELEASE_BASE_URL:-}"

say() { printf '%s\n' "$*" >&2; }

fail() {
  printf '\nspecwithcode install: %s\n' "$1" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: curl -fsSL https://specwithcode.com/install.sh | bash [-s -- OPTIONS]

Mac with Apple silicon: downloads the SpecWithCode desktop app, checks it and opens it.
The app installs itself into Applications.
Linux: runs the release's server installer; options it does not know here are passed on.

  --dry-run   show what would happen and change nothing
  -h, --help  show this help

Environment:
  SPECWITHCODE_RELEASE_BASE_URL  HTTPS mirror of releases/latest/download
EOF
}

# The first existing copy of the app, if any. SPECWITHCODE_APP_DIRS (colon-separated) replaces
# the two standard folders, for tests.
installed_app() {
  dirs="${SPECWITHCODE_APP_DIRS:-/Applications:${HOME}/Applications}"
  old_ifs="$IFS"
  IFS=:
  for dir in $dirs; do
    if [ -d "${dir}/${app_name}" ]; then
      IFS="$old_ifs"
      printf '%s\n' "${dir}/${app_name}"
      return 0
    fi
  done
  IFS="$old_ifs"
  return 1
}

fetch() {
  # fetch URL FILE [progress]
  if [ "${3:-}" = progress ] && [ -t 2 ]; then
    curl -fL --retry 3 --progress-bar -o "$2" "$1"
  else
    curl -fsSL --retry 3 -o "$2" "$1"
  fi
}

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    fail "neither shasum nor sha256sum is available to check the download"
  fi
}

# check_sum FILE NAME SUMS: FILE must have the SHA-256 that SUMS lists for NAME.
check_sum() {
  expected="$(awk -v name="$2" '$2 == name || $2 == "*" name { print $1; exit }' "$3")"
  [ -n "$expected" ] || fail "the release's SHA256SUMS does not list $2"
  actual="$(sha256_of "$1")"
  [ "$actual" = "$expected" ] ||
    fail "$2 does not match the release's SHA256SUMS (expected $expected, got $actual). Nothing was opened."
}

install_mac() {
  # Under Rosetta `uname -m` says x86_64 on an Apple silicon Mac.
  if [ "$arch" != arm64 ]; then
    if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" != 1 ] || [ -n "${SPECWITHCODE_INSTALL_ARCH:-}" ]; then
      fail "Apple silicon only: SpecWithCode has no build for Intel Macs."
    fi
  fi

  if existing="$(installed_app)"; then
    if "$dry_run"; then
      say "SpecWithCode is already installed at ${existing}. Would open it and change nothing."
      return 0
    fi
    say "SpecWithCode is already installed at ${existing}. Opening it; it updates itself."
    open "$existing"
    return 0
  fi

  if "$dry_run"; then
    say "Would download ${base_url}/${dmg_name}"
    say "Would check it against ${base_url}/SHA256SUMS and the Developer ID team ${team_id}"
    say "Would open SpecWithCode from the disk image; the app then installs itself into Applications."
    return 0
  fi

  macos_major="$(sw_vers -productVersion 2>/dev/null | cut -d. -f1)"
  if [ -n "$macos_major" ] && [ "$macos_major" -lt 13 ]; then
    fail "SpecWithCode needs macOS 13 or later; this Mac runs $(sw_vers -productVersion)."
  fi

  work="$(mktemp -d "${TMPDIR:-/tmp}/specwithcode-install.XXXXXX")"
  mounted=""
  cleanup() {
    [ -z "$mounted" ] || hdiutil detach "$mounted" -quiet >/dev/null 2>&1 || true
    rm -rf "$work"
  }
  trap cleanup EXIT
  trap 'exit 130' INT TERM

  say "Downloading SpecWithCode for Mac..."
  fetch "${base_url}/SHA256SUMS" "${work}/SHA256SUMS" || fail "could not download SHA256SUMS from ${base_url}"
  fetch "${base_url}/${dmg_name}" "${work}/${dmg_name}" progress || fail "could not download ${dmg_name} from ${base_url}"
  check_sum "${work}/${dmg_name}" "$dmg_name" "${work}/SHA256SUMS"
  say "Checksum matches the release."

  # The app's own install step looks for a bundle under /Volumes, so the image is mounted there.
  mounted="$(hdiutil attach -nobrowse -readonly "${work}/${dmg_name}" 2>/dev/null | awk -F'\t' '/\/Volumes\// { print $NF; exit }')"
  [ -n "$mounted" ] && [ -d "${mounted}/${app_name}" ] || fail "the disk image did not mount or holds no ${app_name}"
  app="${mounted}/${app_name}"

  codesign --verify --deep --strict "$app" >/dev/null 2>&1 || fail "the app's code signature is not valid. Nothing was opened."
  signed_by="$(codesign -dv "$app" 2>&1 | awk -F= '/^TeamIdentifier=/ { print $2 }')"
  [ "$signed_by" = "$team_id" ] || fail "the app is signed by team '${signed_by}', not ${team_id}. Nothing was opened."
  spctl --assess --type execute "$app" >/dev/null 2>&1 || fail "macOS does not accept the app as notarized. Nothing was opened."
  say "Signature is valid: Apple Developer ID, team ${team_id}, notarized."

  open "$app" || fail "could not open ${app}"
  # The running app holds the image now and ejects it after it has installed itself. The image
  # file stays in the temporary folder, which macOS clears.
  trap - EXIT
  say ""
  say "SpecWithCode is opening. When it asks, click Install to move it into Applications."
  say "Then sign in to a coding agent (for example Claude Code or Codex) to start."
}

install_linux() {
  if "$dry_run"; then
    say "Would download ${base_url}/install.sh, check it against ${base_url}/SHA256SUMS and run it."
    say "It installs the SpecWithCode server and its background service. Desktop packages: ${download_page}"
    return 0
  fi
  work="$(mktemp -d "${TMPDIR:-/tmp}/specwithcode-install.XXXXXX")"
  trap 'rm -rf "$work"' EXIT
  fetch "${base_url}/SHA256SUMS" "${work}/SHA256SUMS" || fail "could not download SHA256SUMS from ${base_url}"
  fetch "${base_url}/install.sh" "${work}/install.sh" || fail "could not download install.sh from ${base_url}"
  check_sum "${work}/install.sh" install.sh "${work}/SHA256SUMS"
  say "Running the release's installer (server and background service). Desktop packages: ${download_page}"
  bash "${work}/install.sh" "$@"
}

main() {
  dry_run=false
  for arg in "$@"; do
    case "$arg" in
      --dry-run) dry_run=true ;;
      -h | --help) usage; exit 0 ;;
    esac
  done

  command -v curl >/dev/null 2>&1 || fail "curl is required"
  if [ -z "$base_url" ]; then
    # Name the newest release once, so the disk image and its SHA256SUMS come from the same one
    # even when a new release is published in between.
    tag="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "${releases_url}/latest" 2>/dev/null | sed 's|.*/||')"
    case "$tag" in
      v[0-9]*) base_url="${releases_url}/download/${tag}" ;;
      *) base_url="${releases_url}/latest/download" ;;
    esac
  fi
  case "$base_url" in
    https://* | file://*) ;;
    *) fail "SPECWITHCODE_RELEASE_BASE_URL must start with https://" ;;
  esac

  # The two overrides exist for tests.
  os="${SPECWITHCODE_INSTALL_OS:-$(uname -s)}"
  arch="${SPECWITHCODE_INSTALL_ARCH:-$(uname -m)}"
  case "$os" in
    Darwin) install_mac ;;
    Linux)
      if "$dry_run"; then install_linux; else install_linux "$@"; fi
      ;;
    *) fail "this installer runs on macOS and Linux. For Windows, download the app: ${download_page}" ;;
  esac
}

# Everything runs from main, so a download cut short runs nothing.
main "$@"
