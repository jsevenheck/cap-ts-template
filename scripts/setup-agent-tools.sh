#!/usr/bin/env bash
# Installs the RTK and Trail CLIs on macOS, then offers opt-in, user-global
# integrations for Claude Code and Pi. Never changes this repository's config.
set -euo pipefail

say() { printf '\n%s\n' "$*"; }
confirm() {
  local answer
  read -r -p "$1 [y/N] " answer
  [[ "$answer" == [yY] || "$answer" == [yY][eE][sS] ]]
}

verify_rtk() {
  rtk --version >/dev/null 2>&1 && rtk gain >/dev/null 2>&1
}

if ! command -v rtk >/dev/null 2>&1; then
  say "Installing RTK (Rust Token Killer) globally for this user..."
  if command -v brew >/dev/null 2>&1; then
    brew install rtk-ai/tap/rtk
  else
    say "Homebrew not found; running RTK's official macOS/Linux installer."
    curl -fsSL https://raw.githubusercontent.com/rtk-ai/rtk/refs/heads/master/install.sh | sh
    # Persist the installer directory without replacing an existing shell config.
    if ! grep -Fq 'cap-template agent tools: ~/.local/bin' "$HOME/.zprofile" "$HOME/.bash_profile" "$HOME/.profile" 2>/dev/null; then
      case "${SHELL##*/}" in
        zsh) profile="$HOME/.zprofile" ;;
        bash) profile="$HOME/.bash_profile" ;;
        *) profile="$HOME/.profile" ;;
      esac
      if [[ -e "$profile" ]]; then
        cp -p "$profile" "$profile.bak.$(date +%Y%m%d%H%M%S)"
      fi
      {
        printf '\n# cap-template agent tools: ~/.local/bin\n'
        printf 'case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) export PATH="$HOME/.local/bin:$PATH" ;; esac\n'
      } >> "$profile"
      say "Added ~/.local/bin to $profile (previous file backed up if it existed)."
    fi
    export PATH="$HOME/.local/bin:$PATH"
  fi
else
  say "RTK is already on PATH; verifying it is Rust Token Killer..."
fi
if ! command -v rtk >/dev/null 2>&1 || ! verify_rtk; then
  say "ERROR: rtk is missing or 'rtk gain' failed. Refusing to overwrite or configure it."
  exit 1
fi
rtk --version

if ! command -v trail >/dev/null 2>&1; then
  command -v npm >/dev/null 2>&1 || { say "ERROR: Node.js/npm is required to install Trail."; exit 1; }
  say "Installing Trail CLI globally with npm..."
  npm install --global @trailhq/trail-code
else
  say "Trail CLI is already on PATH; leaving it installed as-is."
fi
command -v trail >/dev/null 2>&1 || { say "ERROR: trail is not on PATH after installation. Check npm's global bin directory."; exit 1; }

say "Global CLI installation is complete. Integration setup is optional and will not touch this repo."

if confirm "Preview and install RTK's global Claude Code hook/instructions?"; then
  if rtk init --global --dry-run; then
    if confirm "Apply the RTK Claude Code changes shown above?"; then
      rtk init --global
    fi
  else
    say "RTK dry-run failed; skipped Claude Code changes. Update RTK or review its help first."
  fi
fi

if confirm "Preview and install RTK's global Pi extension?"; then
  if rtk init --agent pi --global --dry-run; then
    if confirm "Apply the RTK Pi extension shown above?"; then
      rtk init --agent pi --global
    fi
  else
    say "This RTK version does not support the Pi integration (or preview failed); skipped."
  fi
fi

if command -v pi >/dev/null 2>&1 && confirm "Install the third-party pi-graft package globally in Pi? (It runs extension code.)"; then
  pi install npm:pi-graft
elif ! command -v pi >/dev/null 2>&1; then
  say "Pi CLI not found; skipped pi-graft. Install Pi, then run: pi install npm:pi-graft"
fi

if command -v claude >/dev/null 2>&1; then
  if claude mcp get trail >/dev/null 2>&1; then
    say "Claude Code already has an MCP server named 'trail'; leaving it unchanged."
  elif confirm "Register Trail MCP for all Claude Code projects (user scope)?"; then
    claude mcp add --scope user trail -- npx -y @trailhq/trail-code mcp
  fi
else
  say "Claude Code CLI not found; skipped user-scoped Trail MCP registration."
fi

say "Done. Trail builds a separate local graph per repository; in each repo run: trail build"
say "For Trail's project-local Claude wiring, preview first with: trail init --agents claude --dry-run"
say "For Pi's instruction layer, the pi-graft package documents: trail init --agents agents"
