cmake_minimum_required(VERSION 3.18)
project(pdf_bridge VERSION 1.0.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# PDFium binary directory (pre-built from bblanchon/pdfium-binaries)
set(PDFium_DIR "${CMAKE_CURRENT_LIST_DIR}/../third_party/pdfium"
    CACHE PATH "Directory containing PDFiumConfig.cmake")

find_package(PDFium REQUIRED)

add_library(pdf_bridge STATIC
  pdf_bridge.cpp
)

target_include_directories(pdf_bridge PRIVATE
  "${PDFium_INCLUDE_DIR}"
  "${PDFium_INCLUDE_DIR}/cpp"
)

target_link_libraries(pdf_bridge PRIVATE pdfium)

# Wasm / Emscripten build configuration
if(DEFINED ENV{EMSDK})
  set_target_properties(pdf_bridge PROPERTIES
    LINK_FLAGS "-s WASM=1 -s EXPORTED_FUNCTIONS='[\"_pdf_bridge_init\",\"_pdf_bridge_load\",\"_pdf_bridge_page_count\",\"_pdf_bridge_render\",\"_pdf_bridge_get_text\",\"_pdf_bridge_free_string\",\"_pdf_bridge_close\",\"_pdf_bridge_destroy\"]' -s EXPORTED_RUNTIME_METHODS='[\"ccall\",\"cwrap\"]' -s ALLOW_MEMORY_GROWTH=1"
  )
endif()
