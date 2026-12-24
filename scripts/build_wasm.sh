#!/usr/bin/env bash
# Copy pre-built PDFium Wasm to web/wasm/
# Output: web/wasm/pdfium.wasm + web/wasm/pdfium.js

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WASM_OUT_DIR="$PROJECT_ROOT/web/wasm"
WASM_SRC_DIR="$PROJECT_ROOT/third_party/pdfium-wasm"

mkdir -p "$WASM_OUT_DIR"

echo "Copying pre-built PDFium Wasm..."
cp "$WASM_SRC_DIR/lib/pdfium.wasm" "$WASM_OUT_DIR/engine.wasm"
cp "$WASM_SRC_DIR/lib/pdfium.js" "$WASM_OUT_DIR/engine.js"

# Also copy headers for reference if needed
# cp -r "$WASM_SRC_DIR/include" "$WASM_OUT_DIR/include" 2>/dev/null || true

echo "Copy complete. Output in $WASM_OUT_DIR/"
ls -la "$WASM_OUT_DIR/"
