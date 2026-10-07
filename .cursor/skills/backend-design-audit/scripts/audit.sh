#!/usr/bin/env bash
# Mechanical backend architecture-drift scan for this repo. Every hit is a lead, not a verdict:
# read the surrounding code before reporting it. Usage (from the repo root):
#   bash .cursor/skills/backend-design-audit/scripts/audit.sh
set -u

API=src/app/api
SERVICES=src/services
REPOS=src/repositories
MODELS=src/models
VALIDATORS=src/validators
LIB=src/lib
total=0

report() {
  local title="$1" output="$2"
  if [ -n "$output" ]; then
    local count
    count=$(printf '%s\n' "$output" | wc -l | tr -d ' ')
    total=$((total + count))
    printf '\n== %s (%s)\n%s\n' "$title" "$count" "$output"
  fi
}

# check <title> <pattern> <paths...>; set EXCLUDE to drop matching lines and PCRE=1 for lookarounds.
check() {
  local title="$1" pattern="$2"
  shift 2
  local flags=(-n --no-heading -g '*.ts' -g '*.tsx' -g '!**/README.md')
  [ "${PCRE:-0}" = 1 ] && flags+=(-P)
  local output
  output=$(rg "${flags[@]}" -e "$pattern" "$@" 2>/dev/null | rg -v -e '^[^:]+:[0-9]+:\s*(\*|//|/\*)')
  if [ -n "${EXCLUDE:-}" ] && [ -n "$output" ]; then
    output=$(printf '%s\n' "$output" | rg -v -e "$EXCLUDE")
  fi
  report "$title" "$output"
}

# Layer boundaries (docs/ARCHITECTURE.md > Dependency rules)
check "Route handler or page imports Mongoose, a model, or the DB helper (go through a service)" \
  'from "(mongoose|@/models[^"]*|@/lib/db)"' src/app
check "Component or hook imports server code (components call the API over HTTP)" \
  'from "(mongoose|@/models[^"]*|@/lib/db|@/repositories[^"]*|@/services[^"]*)"' src/components src/hooks
check "Repository imported outside services (routes and lib call services)" \
  'from "@/repositories' src/app src/lib src/components src/validators
EXCLUDE='import type' check "Service imports Mongoose or a model at runtime (queries belong in repositories)" \
  'from "(mongoose|@/models[^"]*)"' "$SERVICES"
check "Raw Mongoose query outside repositories" \
  '\b[A-Z][A-Za-z]+\.(find|findOne|findById|findByIdAndUpdate|aggregate|updateOne|updateMany|create|insertMany|deleteOne|deleteMany|countDocuments|exists)\(' \
  src/app "$SERVICES" "$LIB" "$VALIDATORS"
check "HTTP objects in services, repositories, or validators (map errors to HTTP in the route)" \
  'next/server|NextResponse|NextRequest|Response\.json|new Response\(' "$SERVICES" "$REPOS" "$VALIDATORS" "$MODELS"
check "Zod used outside src/validators (schemas live in validators)" \
  'from "zod"' src/app "$SERVICES" "$REPOS" "$LIB"
check "Validator touches the database or services" \
  'from "@/(models|repositories|services|lib/db)' "$VALIDATORS"
check "Authorization decision in a route handler (role checks belong in services)" \
  '\.role\s*(===|!==)' "$API"

# Per-file structure checks
out=""
for f in $(rg --files -g 'route.ts' "$API" 2>/dev/null); do
  if rg -q 'request\.json\(\)|searchParams|params' "$f" && ! rg -q 'from "@/validators' "$f"; then
    out+="$f: reads request input without a schema from src/validators"$'\n'
  fi
  if ! rg -q 'catch|Response\(request' "$f"; then
    out+="$f: no try/catch or shared error-response helper"$'\n'
  fi
  if ! rg -q 'getAuthenticatedActor|advisorResponse|NODE_ENV === "production"|auth/logout' "$f"; then
    out+="$f: no authentication (getAuthenticatedActor) before calling a service"$'\n'
  fi
done
report "Route handler structure (validate, authenticate, try/catch)" "${out%$'\n'}"

out=""
for f in $(rg --files -g '*.ts' "$REPOS" 2>/dev/null); do
  if rg -q 'from "@/models' "$f" && ! rg -q 'connectToDatabase' "$f"; then
    out+="$f: queries models without connectToDatabase()"$'\n'
  fi
done
for f in $(rg --files -g '*.ts' "$REPOS" "$SERVICES" "$LIB" 2>/dev/null); do
  rg -q 'from "@/(repositories|models|lib/db)|from "mongoose"|process\.env\.[A-Z_]*(SECRET|URI|KEY|PASSWORD)' "$f" || continue
  rg -q '^import "server-only"' "$f" || out+="$f: touches the database or secrets but has no import \"server-only\" guard"$'\n'
done
report "Server-only and connection guards" "${out%$'\n'}"

# Naming (repo convention: camelCase <feature>.<layer>.ts; models PascalCase.ts)
out=""
for f in $(rg --files -g '*.ts' "$SERVICES" "$REPOS" "$VALIDATORS" src/types 2>/dev/null); do
  base=$(basename "$f")
  layer=$(basename "$(dirname "$f")")
  case "$layer" in services) suffix=service ;; repositories) suffix=repository ;; validators) suffix=validator ;; types) suffix=types ;; esac
  if [[ "$base" == *-* ]]; then
    camel=$(printf '%s' "${base%%.*}" | perl -pe 's/-(\w)/\u$1/g')
    out+="$f: kebab-case file name (use $camel.$suffix.ts)"$'\n'
  elif [[ "$base" != *".$suffix.ts" ]] && [[ "$base" != *".errors.ts" ]]; then
    out+="$f: missing the .$suffix.ts layer suffix"$'\n'
  fi
done
for f in $(rg --files -g '*.ts' "$LIB" 2>/dev/null); do
  base=$(basename "$f")
  [[ "$base" == *-* ]] && out+="$f: kebab-case file name (use $(printf '%s' "$base" | perl -pe 's/-(\w)/\u$1/g'))"$'\n'
done
report "File naming" "${out%$'\n'}"

PCRE=1 check "Services or repositories exported as loose functions (convention: class + singleton instance)" \
  '^export (async )?function (?!require)' "$SERVICES" "$REPOS"

# Models vs docs/DATABASE.md
check "Schema with strict: false (fields must be declared, per DATABASE.md)" 'strict:\s*false' "$MODELS"
check "Collection name not snake_case" 'collection:\s*"[^"]*[A-Z-][^"]*"' "$MODELS"
out=""
for f in $(rg --files -g '*.ts' "$MODELS" 2>/dev/null); do
  coll=$(rg -o --no-filename 'collection:\s*"([^"]+)"' -r '$1' "$f" | head -1)
  name=$(rg -o --no-filename 'mongoose\.model(<[^>]*>)?\(\s*"([^"]+)"' -r '$2' "$f" | head -1)
  if [ -z "$coll" ] && ! rg -q '\bcollection\s*[,}]' "$f"; then
    out+="$f: no explicit collection option"$'\n'
  fi
  rg -q 'mongoose\.model\(\s*[a-z]' "$f" && out+="$f: model names are computed at runtime; check each name matches its collection by hand"$'\n'
  if [ -n "$coll" ] && [ -n "$name" ] && [ "$coll" != "$name" ]; then
    out+="$f: model registered as \"$name\" but stored in \"$coll\" (ref: \"$coll\" in DATABASE.md will not resolve)"$'\n'
  fi
done
dups=$(rg -o --no-filename 'collection:\s*"([^"]+)"' -r '$1' "$MODELS" 2>/dev/null | sort | uniq -d)
for c in $dups; do out+="collection \"$c\" is declared by more than one model"$'\n'; done
report "Model registration and collections" "${out%$'\n'}"
check "Inline enum literals in a validator (import the array from src/constants)" 'z\.enum\(\s*\[' "$VALIDATORS"

# API contract consistency (repo convention)
PCRE=1 check "Plain Response.json (convention: NextResponse.json)" '(?<!Next)Response\.json' "$API" "$LIB"
PCRE=1 check "Success body not shaped { success: true, data }" \
  'Response\.json\(\s*\{\s*(?!error\b|success\b)[a-zA-Z]+' "$API" "$LIB"
check "Validation errors under issues instead of details" '\bissues:\s' "$API" "$LIB"
check "Deprecated ZodError.flatten() (Zod 4: z.flattenError(error))" '\.error\.flatten\(\)' "$API" "$LIB"

# Safety
check "console.log in backend code (may log request bodies or personal data)" 'console\.log\(' \
  "$API" "$SERVICES" "$REPOS" "$LIB"
check "Hardcoded MongoDB URI or credential" 'mongodb(\+srv)?://|password\s*[:=]\s*"' src
check "any type in backend code" ':\s*any\b|as any\b' "$API" "$SERVICES" "$REPOS" "$VALIDATORS" "$MODELS" "$LIB"

printf '\n%s potential issue(s) found.\n' "$total"
