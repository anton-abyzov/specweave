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
# use it in a browser), checks SHA256SUMS against the release key's GPG signature, checks the
# installer against SHA256SUMS and runs it. Desktop packages for Linux and
# Windows are on https://specwithcode.com/download.
#
# Add `-s -- --dry-run` after `bash` to see what it would do. Source: this file is
# docs-site/static/code/install.sh in https://github.com/anton-abyzov/specweave.
set -eu

repo="anton-abyzov/specwithcode"
dmg_name="SpecWithCode-arm64.dmg"
app_name="SpecWithCode.app"
team_id="NMCB2JZ7QG"
bundle_id="com.specweave.studio"
download_page="https://specwithcode.com/download"
releases_url="https://github.com/${repo}/releases"
# Fingerprint of the key that signs SHA256SUMS in every release (docs/user/install.md in the app
# repository). It is pinned here, on another site than the release, so a mirror cannot swap it.
release_key_fpr="B10CBBD0F4893ACD3FF6F256563A3A098EE4C0D7"
base_url="${SPECWITHCODE_RELEASE_BASE_URL:-}"
# The test suite sets this to use a local folder as the release and to choose the platform and
# the Applications folders. Without it those settings are ignored.
test_mode=false
[ "${SPECWITHCODE_INSTALL_TEST:-}" != 1 ] || test_mode=true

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

# The first existing copy of the app, if any, in the two standard folders. In test mode
# SPECWITHCODE_APP_DIRS (colon-separated) replaces them.
installed_app() {
  dirs="/Applications:${HOME}/Applications"
  if "$test_mode" && [ -n "${SPECWITHCODE_APP_DIRS:-}" ]; then dirs="$SPECWITHCODE_APP_DIRS"; fi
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
  # fetch URL FILE [progress]. An https download stays on https through every redirect.
  case "$1" in
    https://*) set -- "$1" "$2" "${3:-}" --proto =https --proto-redir =https ;;
    *) set -- "$1" "$2" "${3:-}" ;;
  esac
  fetch_url="$1"
  fetch_file="$2"
  fetch_mode="$3"
  shift 3
  if [ "$fetch_mode" = progress ] && [ -t 2 ]; then
    curl -fL --retry 3 --progress-bar "$@" -o "$fetch_file" "$fetch_url"
  else
    curl -fsSL --retry 3 "$@" -o "$fetch_file" "$fetch_url"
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

# signed_by_us APP: the bundle's code signature is valid, from SpecWithCode's Developer ID team,
# and for the SpecWithCode app itself, not another app of that team.
signed_by_us() {
  codesign --verify --deep --strict "$1" >/dev/null 2>&1 || return 1
  signing="$(codesign -dv "$1" 2>&1)"
  [ "$(printf '%s\n' "$signing" | awk -F= '/^TeamIdentifier=/ { print $2 }')" = "$team_id" ] || return 1
  [ "$(printf '%s\n' "$signing" | awk -F= '/^Identifier=/ { print $2 }')" = "$bundle_id" ]
}

# check_sums_signature DIR: DIR/SHA256SUMS carries a valid signature by the pinned release key.
check_sums_signature() {
  command -v gpg >/dev/null 2>&1 ||
    fail "gpg is needed to check the release's signature. Install gnupg and run this again, or get a package from ${download_page}."
  fetch "${base_url}/SHA256SUMS.asc" "$1/SHA256SUMS.asc" || fail "could not download SHA256SUMS.asc from ${base_url}"
  fetch "${base_url}/specwithcode-release-key.asc" "$1/release-key.asc" || fail "could not download the release key from ${base_url}"
  keyring="$1/gnupg"
  mkdir -m 700 "$keyring"
  gpg --homedir "$keyring" --batch --quiet --import "$1/release-key.asc" >/dev/null 2>&1 || fail "could not read the release key"
  key_fprs="$(gpg --homedir "$keyring" --batch --with-colons --fingerprint 2>/dev/null |
    awk -F: '$1 == "pub" { want = 1; next } $1 == "fpr" && want { print $10; want = 0 }')"
  [ "$key_fprs" = "$release_key_fpr" ] ||
    fail "the release key is not SpecWithCode's (expected ${release_key_fpr}). Nothing was run."
  gpg --homedir "$keyring" --batch --status-fd 1 --verify "$1/SHA256SUMS.asc" "$1/SHA256SUMS" 2>/dev/null |
    grep -q '^\[GNUPG:\] VALIDSIG ' ||
    fail "SHA256SUMS is not signed by SpecWithCode's release key. Nothing was run."
}

install_mac() {
  # Under Rosetta `uname -m` says x86_64 on an Apple silicon Mac.
  if [ "$arch" != arm64 ]; then
    if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" != 1 ] || [ -n "$forced_arch" ]; then
      fail "Apple silicon only: SpecWithCode has no build for Intel Macs."
    fi
  fi

  if existing="$(installed_app)"; then
    if "$dry_run"; then
      say "SpecWithCode is already installed at ${existing}. Would open it and change nothing."
      return 0
    fi
    signed_by_us "$existing" ||
      fail "${existing} is not signed by SpecWithCode's Developer ID team (${team_id}). Nothing was opened. Move it away and run this again."
    say "SpecWithCode is already installed at ${existing}. Opening it; it updates itself."
    open "$existing" || fail "could not open ${existing}"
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
  device=""
  mounted=""
  cleanup() {
    if [ -n "$device" ]; then
      hdiutil detach "$device" -quiet >/dev/null 2>&1 ||
        hdiutil detach "$device" -force -quiet >/dev/null 2>&1 ||
        say "Could not eject the SpecWithCode disk image (${device}). Eject it in Finder."
    fi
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
  attached="$(hdiutil attach -nobrowse -readonly "${work}/${dmg_name}" 2>/dev/null)" || fail "the disk image did not mount"
  # The first line names the whole device, so cleanup can eject it whatever the volume is called.
  device="$(printf '%s\n' "$attached" | awk 'NR == 1 { print $1 }')"
  mounted="$(printf '%s\n' "$attached" | awk -F'\t' '/\/Volumes\// { print $NF; exit }')"
  [ -n "$mounted" ] && [ -d "${mounted}/${app_name}" ] || fail "the disk image holds no ${app_name}"
  app="${mounted}/${app_name}"

  signed_by_us "$app" ||
    fail "the app's code signature is not valid or not from team ${team_id}. Nothing was opened."
  spctl --assess --type execute "$app" >/dev/null 2>&1 || fail "macOS does not accept the app as notarized. Nothing was opened."
  say "Signature is valid: Apple Developer ID, team ${team_id}, notarized."

  open "$app" || fail "could not open ${app}"
  # The running app holds the image now and ejects it after it has installed itself. The
  # download is removed once the image is gone (checked for up to an hour).
  trap - EXIT
  (
    waited=0
    while [ -d "$mounted" ] && [ "$waited" -lt 720 ]; do
      sleep 5
      waited=$((waited + 1))
    done
    [ -d "$mounted" ] || rm -rf "$work"
  ) >/dev/null 2>&1 &
  say ""
  say "SpecWithCode is opening. When it asks, click Install to move it into Applications."
  say "The download is in ${work} and is removed once the app has ejected its disk image."
  say "If the image is still in Finder later, eject it there and delete that folder."
  say "Then sign in to a coding agent (for example Claude Code or Codex) to start."
}

# names_a_version ARGS...: the caller chose a version or a channel for the release installer.
names_a_version() {
  [ -z "${STUDIO_VERSION:-}" ] || return 0
  for option in "$@"; do
    case "$option" in --version | --version=* | --channel | --channel=*) return 0 ;; esac
  done
  return 1
}

install_linux() {
  if "$dry_run"; then
    say "Would download ${base_url}/install.sh, check ${base_url}/SHA256SUMS against the release key's signature, check the installer against it and run it."
    say "It installs the SpecWithCode server and its background service. Desktop packages: ${download_page}"
    return 0
  fi
  work="$(mktemp -d "${TMPDIR:-/tmp}/specwithcode-install.XXXXXX")"
  trap 'rm -rf "$work"' EXIT
  fetch "${base_url}/SHA256SUMS" "${work}/SHA256SUMS" || fail "could not download SHA256SUMS from ${base_url}"
  fetch "${base_url}/install.sh" "${work}/install.sh" || fail "could not download install.sh from ${base_url}"
  check_sums_signature "$work"
  check_sum "${work}/install.sh" install.sh "${work}/SHA256SUMS"
  say "Running the release's installer (server and background service). Desktop packages: ${download_page}"
  # The release named above is the one whose installer was just checked, so it installs that
  # version and does not look the newest release up a second time.
  if [ -n "$release_version" ] && ! names_a_version "$@"; then
    bash "${work}/install.sh" --version "$release_version" "$@"
  else
    bash "${work}/install.sh" "$@"
  fi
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
  release_version=""
  if [ -z "$base_url" ]; then
    # Name the newest release once, so the disk image and its SHA256SUMS come from the same one
    # even when a new release is published in between.
    tag="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "${releases_url}/latest" 2>/dev/null | sed 's|.*/||')"
    case "$tag" in
      v[0-9]*)
        base_url="${releases_url}/download/${tag}"
        release_version="${tag#v}"
        ;;
      *) base_url="${releases_url}/latest/download" ;;
    esac
  fi
  case "$base_url" in
    https://*) ;;
    file://*) "$test_mode" || fail "SPECWITHCODE_RELEASE_BASE_URL must start with https://" ;;
    *) fail "SPECWITHCODE_RELEASE_BASE_URL must start with https://" ;;
  esac

  os="$(uname -s)"
  arch="$(uname -m)"
  forced_arch=""
  if "$test_mode"; then
    os="${SPECWITHCODE_INSTALL_OS:-$os}"
    forced_arch="${SPECWITHCODE_INSTALL_ARCH:-}"
    arch="${forced_arch:-$arch}"
  fi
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
