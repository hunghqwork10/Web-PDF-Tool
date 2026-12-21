#!/usr/bin/env bash
# Build PDFium C++ bridge to WebAssembly using Emscripten.
# Output: web/wasm/engine.wasm + web/wasm/engine.js
#
# EMSDK expected at E:\Development_Projects\SDKs\emsdk
# Activate it before running: source /e/Development_Projects/SDKs/emsdk/emsdk_env.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SRC_CPP_DIR="$PROJECT_ROOT/src-cpp"
WASM_OUT_DIR="$PROJECT_ROOT/web/wasm"
PDFium_DIR="$PROJECT_ROOT/third_party/pdfium"

EMSDK_DIR="${EMSDK_DIR:-/e/Development_Projects/SDKs/emsdk}"
if [ -z "${EMSDK:-}" ]; then
  export EMSDK="$EMSDK_DIR"
fi

if ! command -v emcmake >/dev/null 2>&1; then
  if [ -f "$EMSDK_DIR/emsdk_env.sh" ]; then
    echo "Activating EMSDK from $EMSDK_DIR..."
    # shellcheck source=/dev/null
    . "$EMSDK_DIR/emsdk_env.sh"
  fi
fi

if ! command -v emcmake >/dev/null 2>&1; then
  echo "Error: emcmake not found. Is EMSDK activated?"
  echo "Run: source $EMSDK_DIR/emsdk_env.sh"
  exit 1
fi

echo "EMSDK: $EMSDK"
echo "emcmake: $(command -v emcmake)"

mkdir -p "$WASM_OUT_DIR"

BUILD_DIR="$PROJECT_ROOT/build/wasm"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

echo "Configuring CMake with Emscripten..."
emcmake cmake -S "$SRC_CPP_DIR" -B "$BUILD_DIR" \
  -DPDFium_DIR="$PDFium_DIR" \
  -DCMAKE_BUILD_TYPE=Release

echo "Building pdf_bridge to Wasm..."
cmake --build "$BUILD_DIR" --config Release -j"$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 4)"

echo "Copying Wasm output to $WASM_OUT_DIR..."
cp "$BUILD_DIR/pdf_bridge.wasm" "$WASM_OUT_DIR/engine.wasm" 2>/dev/null || true
cp "$BUILD_DIR/pdf_bridge.js" "$WASM_OUT_DIR/engine.js" 2>/dev/null || true

echo "Build complete. Output in $WASM_OUT_DIR/"
ls -la "$WASM_OUT_DIR/"
