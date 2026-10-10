#!/usr/bin/env bash
# Mechanical UI design-drift scan for this repo. Every hit is a lead, not a verdict:
# read the surrounding code before reporting it. Usage (from the repo root):
#   bash .cursor/skills/ui-design-audit/scripts/audit.sh [paths...]
set -u

if [ "$#" -gt 0 ]; then
  PATHS=("$@")
else
  PATHS=(src/app src/components)
fi

PRIMITIVES='src/components/ui/'
# The Create Next App placeholder stays out of scope until the Login page replaces it.
EXCLUDE_GLOBS=(-g '!src/app/page.tsx')
total=0

check() {
  local title="$1" pattern="$2" exclude="${3:-}"
  local output
  output=$(rg -n --no-heading -g '*.tsx' "${EXCLUDE_GLOBS[@]}" -e "$pattern" "${PATHS[@]}" 2>/dev/null)
  if [ -n "$output" ]; then
    output=$(printf '%s\n' "$output" | rg -v -e '^[^:]+:[0-9]+:\s*(\*|//|\{/\*)')
  fi
  if [ -n "$exclude" ] && [ -n "$output" ]; then
    output=$(printf '%s\n' "$output" | rg -v -e "$exclude")
  fi
  if [ -n "$output" ]; then
    local count
    count=$(printf '%s\n' "$output" | wc -l | tr -d ' ')
    total=$((total + count))
    printf '\n== %s (%s)\n%s\n' "$title" "$count" "$output"
  fi
}

check "Text below the 14px floor" 'text-xs|text-\[(8|9|10|11|12|13)px\]'
check "Uppercase or tracked labels" '\buppercase\b|tracking-(tighter|tight|wide|wider|widest)'
check "Hover-only styling (no hover states policy)" 'hover:|onMouseEnter|onMouseOver|group-hover'
check "Hardcoded hex colors" '#[0-9a-fA-F]{3,8}\b' 'href=|id=|&#'
check "Arbitrary color values" '(bg|text|border|ring|fill|stroke)-\[(#|rgb|hsl)'
# Full information cards (Profile, Notifications, Wallet) pair the border and background of one signature color.
check "Signature colors (full cards only, never small accents)" 'signature-' 'border-signature-(coral|cream) bg-signature-(coral|cream)|border-signature-(peach|mint|yellow|mustard) bg-signature-(peach|mint|yellow|mustard)|^[^:]+:[0-9]+:\s*(peach|mint|yellow|mustard):'
check "Off-token text sizes (use text-sm/base/caption/title-md/title-lg/display-md)" '\btext-(lg|xl|2xl|3xl|4xl|5xl|6xl|7xl)\b'
check "Serif or italic display type (Haas only)" 'font-serif|\bitalic\b'
check "Legacy named spacing utilities (use the numeric 4px scale)" '\b(p|px|py|pt|pb|m|mx|my|mt|mb|gap|space-y|space-x)-(xxs|xs|sm|md|lg|xl)\b'
check "Off-scale spacing (scale is 4/8/12/16/24/32/40/48)" '\b(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-y|space-x)-(0\.5|1\.5|2\.5|3\.5|5|7|9|11)\b'
check "Opacity tints on tokens (use semantic surface tokens)" '(bg|border|text)-[a-z-]+/[0-9]{1,2}\b'
check "Wrong gutter breakpoint (use px-4 md:px-6)" 'sm:px-6|lg:px-8|max-w-7xl'
check "Shadows (cards are flat with hairline borders)" '\bshadow-(xs|sm|md|lg|xl|2xl)\b'
check "Oversized radius (cards rounded-md, buttons rounded-lg)" 'rounded-(xl|2xl|3xl)'
check "rounded-lg outside buttons (verify it is a button)" 'rounded-lg' "$PRIMITIVES"
check "Heavy font weights (400-500 only)" 'font-(semibold|bold|extrabold|black)'
check "Underlined links" '\bunderline\b'
check "Dark hero panels" 'surface-dark|text-on-dark'
check "Error border without the error-border token" 'border-error(["[:space:]]|$)'
# The auth carousel dots have no shared primitive (see reference.md > Layout).
check "Raw <button> outside primitives (use SecondaryButton, IconButton, FilterChip)" '<button' "$PRIMITIVES|src/components/auth/authSlides\.tsx"
check "Native <select> (use DropDown)" '<select'
check "Raw <input> outside primitives (use TextField)" '<input' "$PRIMITIVES|type=\"file\""
check "CreateSomethingButton size prop (removed; one size only)" 'CreateSomethingButton[^>]*size='
check "Hand-rolled page wrapper (use PageShell)" '<main className' 'pageShell\.tsx|src/components/auth/authCard\.tsx'
check "className display override on a primitive (wrap it instead)" '<(SecondaryButton|IconButton|StatusBadge|FilterChip)[^>]*className="[^"]*\b(hidden|block|flex)\b'

printf '\n%s potential issue(s) found.\n' "$total"
