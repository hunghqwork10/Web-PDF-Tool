#include "fpdfview.h"
#include "fpdf_text.h"
#include <iostream>
#include <cstring>
#include <string>
#include <vector>
#include <map>

static bool g_initialized = false;

static void ensureInitialized() {
  if (!g_initialized) {
    FPDF_InitLibrary();
    g_initialized = true;
  }
}

struct PdfDoc {
  FPDF_DOCUMENT doc;
  int page_count;
  std::vector<FPDF_PAGE> pages;
};

static std::map<int, PdfDoc*> g_docs;
static int g_next_id = 1;

extern "C" {

int pdf_bridge_init() {
  ensureInitialized();
  return 0;
}

int pdf_bridge_load(const unsigned char* data, int size) {
  ensureInitialized();
  FPDF_DOCUMENT doc = FPDF_LoadMemDocument(data, size, nullptr);
  if (!doc) return -1;
  int page_count = FPDF_GetPageCount(doc);
  PdfDoc* pdoc = new PdfDoc{doc, page_count, {}};
  int id = g_next_id++;
  g_docs[id] = pdoc;
  return id;
}

int pdf_bridge_page_count(int doc_id) {
  auto it = g_docs.find(doc_id);
  if (it == g_docs.end()) return -1;
  return it->second->page_count;
}

int pdf_bridge_render(int doc_id, int page_num, int width, int height,
                      unsigned char* out_buffer) {
  auto it = g_docs.find(doc_id);
  if (it == g_docs.end()) return -1;
  PdfDoc* pdoc = it->second;

  FPDF_PAGE page;
  if (page_num >= 0 && page_num < static_cast<int>(pdoc->pages.size()) &&
      pdoc->pages[page_num] != nullptr) {
    page = pdoc->pages[page_num];
  } else {
    page = FPDF_LoadPage(pdoc->doc, page_num);
    if (!page) return -1;
    if (page_num >= 0 && page_num < static_cast<int>(pdoc->pages.size())) {
      pdoc->pages[page_num] = page;
    }
  }

  FPDF_BITMAP bitmap =
      FPDFBitmap_Create(width, height, 1);
  if (!bitmap) return -1;

  FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xFFFFFFFF);
  FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0);

  const unsigned char* buf = static_cast<const unsigned char*>(
      FPDFBitmap_GetBuffer(bitmap));
  int stride = FPDFBitmap_GetStride(bitmap);

  for (int y = 0; y < height; y++) {
    const unsigned char* src = buf + y * stride;
    unsigned char* dst = out_buffer + y * width * 4;
    for (int x = 0; x < width; x++) {
      dst[0] = src[2];
      dst[1] = src[1];
      dst[2] = src[0];
      dst[3] = src[3];
      src += 4;
    }
  }

  FPDFBitmap_Destroy(bitmap);
  return 0;
}

const char* pdf_bridge_get_text(int doc_id, int page_num, int* out_len) {
  auto it = g_docs.find(doc_id);
  if (it == g_docs.end()) return nullptr;
  PdfDoc* pdoc = it->second;

  FPDF_PAGE page;
  if (page_num >= 0 && page_num < static_cast<int>(pdoc->pages.size()) &&
      pdoc->pages[page_num] != nullptr) {
    page = pdoc->pages[page_num];
  } else {
    page = FPDF_LoadPage(pdoc->doc, page_num);
    if (!page) return nullptr;
    if (page_num >= 0 && page_num < static_cast<int>(pdoc->pages.size())) {
      pdoc->pages[page_num] = page;
    }
  }

  FPDF_TEXTPAGE text_page = FPDFText_LoadPage(page);
  if (!text_page) return nullptr;

  int char_count = FPDFText_CountChars(text_page);
  if (char_count <= 0) {
    FPDFText_ClosePage(text_page);
    return nullptr;
  }

  std::vector<unsigned short> buffer(char_count + 1);
  int fetched = FPDFText_GetText(text_page, 0, char_count, buffer.data());
  FPDFText_ClosePage(text_page);

  if (fetched <= 0) return nullptr;

  std::string utf8;
  for (int i = 0; i < fetched; i++) {
    unsigned short wc = buffer[i];
    if (wc < 0x80) {
      utf8 += static_cast<char>(wc);
    } else if (wc < 0x800) {
      utf8 += static_cast<char>(0xC0 | (wc >> 6));
      utf8 += static_cast<char>(0x80 | (wc & 0x3F));
    } else {
      utf8 += static_cast<char>(0xE0 | (wc >> 12));
      utf8 += static_cast<char>(0x80 | ((wc >> 6) & 0x3F));
      utf8 += static_cast<char>(0x80 | (wc & 0x3F));
    }
  }

  char* result = new char[utf8.size() + 1];
  std::memcpy(result, utf8.c_str(), utf8.size() + 1);
  *out_len = static_cast<int>(utf8.size());
  return result;
}

void pdf_bridge_free_string(const char* str) {
  delete[] str;
}

void pdf_bridge_close(int doc_id) {
  auto it = g_docs.find(doc_id);
  if (it == g_docs.end()) return;
  PdfDoc* pdoc = it->second;
  for (FPDF_PAGE page : pdoc->pages) {
    if (page) FPDF_ClosePage(page);
  }
  FPDF_CloseDocument(pdoc->doc);
  delete pdoc;
  g_docs.erase(it);
}

void pdf_bridge_destroy() {
  while (!g_docs.empty()) {
    pdf_bridge_close(g_docs.begin()->first);
  }
  if (g_initialized) {
    FPDF_DestroyLibrary();
    g_initialized = false;
  }
}

}  // extern "C"