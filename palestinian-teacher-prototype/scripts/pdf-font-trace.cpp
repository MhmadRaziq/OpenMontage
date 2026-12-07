// Trace font codes and ActualText, and optionally mark individually selected occurrences.
// Build with c++ -std=c++20 $(pkg-config --cflags --libs poppler).
#include <GfxFont.h>
#include <GfxState.h>
#include <GlobalParams.h>
#include <PDFDoc.h>
#include <TextOutputDev.h>
#include <goo/GooString.h>
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <memory>
#include <sstream>
#include <unordered_set>
#include <vector>

class Trace final : public TextOutputDev {
 public:
  Trace(const char *output, const char *trace, const char *selected)
      : TextOutputDev(output, true, 0, false, false), log(std::fopen(trace, "w")) {
    if (selected) {
      std::ifstream input(selected);
      if (!input) throw std::runtime_error("Could not read selection");
      char kind;
      unsigned id;
      while (input >> kind >> id) (kind == 'T' ? identityGroups : kind == 'I' ? identities : kind == 'G' ? glyphs : groups).insert(id);
    }
  }
  ~Trace() override { if (log) std::fclose(log); }
  bool traceOK() { return log && isOk(); }
  void setGlyphIndex(unsigned value) { glyphIndex = value; }
  void setGroupIndex(unsigned value) { groupIndex = value; }

  void startPage(int number, GfxState *s, XRef *xref) override {
    page = number;
    TextOutputDev::startPage(number, s, xref);
  }

  void beginActualText(GfxState *s, const GooString *text) override {
    const auto id = ++groupIndex;
    activeGroup = id;
    std::fprintf(log, "A\t%u\t%d\t", id, page);
    for (unsigned char byte : text->toStr()) std::fprintf(log, "%02X", byte);
    std::fputc('\n', log);
    if (identityGroups.contains(id)) {
      const char *identityCode = std::getenv("PDF_TRACE_IDENTITY_CODE");
      const unsigned value = identityCode ? std::strtoul(identityCode, nullptr, 16) : 0x06FF;
      const char bytes[] = {char(0xFE), char(0xFF), char(value >> 8), char(value & 0xFF)};
      GooString marker(bytes, 4);
      TextOutputDev::beginActualText(s, &marker);
      return;
    }
    // U+FFFC has the same neutral bidi class as U+FFFD. The driver checks exact
    // reproduction after undoing markers, before attempting any reconstruction.
    if (groups.contains(id) && text->toStr() == std::string("\xFE\xFF\xFF\xFD", 4)) {
      GooString marker("\xFE\xFF\xFF\xFC", 4);
      TextOutputDev::beginActualText(s, &marker);
    } else {
      TextOutputDev::beginActualText(s, text);
    }
  }

  void endActualText(GfxState *s) override {
    TextOutputDev::endActualText(s);
    activeGroup = 0;
  }

  void drawChar(GfxState *s, double x, double y, double dx, double dy, double originX, double originY,
                CharCode code, int bytes, const Unicode *unicode, int length) override {
    const auto id = ++glyphIndex;
    const auto &font = s->getFont();
    double px, py, w, h;
    s->transform(x, y, &px, &py);
    s->transformDelta(dx, dy, &w, &h);
    int gid = -1;
    if (font && font->isCIDFont()) {
      const auto &map = static_cast<const GfxCIDFont *>(font.get())->getCIDToGID();
      if (map.empty()) gid = code;
      else if (code < map.size()) gid = map[code];
    }
    std::fprintf(log, "G\t%u\t%d\t%u\t%d\t%u\t%d\t%d\t%.3f\t%.3f\t%.3f\t%.3f\t",
                 id, page, activeGroup, font ? font->getID()->num : -1, code, gid, bytes, px, py, w, h);
    for (int i = 0; i < length; ++i) std::fprintf(log, "%s%X", i ? "," : "", unicode[i]);
    std::fputc('\n', log);
    // Opt-in diagnostic metrics; leave the established G/A trace format intact.
    if (std::getenv("PDF_TRACE_LAYOUT_METRICS")) {
      std::fprintf(log, "M\t%u\t%.3f\t%.6f\t%.6f\n", id, s->getTransformedFontSize(),
                   font ? font->getAscent() : 0.8, font ? font->getDescent() : -0.2);
    }
    const char *targetCodesEnv = std::getenv("PDF_TRACE_TARGET_CODES");
    std::vector<Unicode> targetCodes;
    if (targetCodesEnv && *targetCodesEnv) {
      std::stringstream values(targetCodesEnv);
      std::string value;
      while (std::getline(values, value, ',')) targetCodes.push_back(std::strtoul(value.c_str(), nullptr, 16));
    }
    if (identities.contains(id) && !targetCodes.empty()) {
      // Direct provenance mode leaves the selected physical glyph's Unicode
      // intact and masks matching marks on every other glyph. This makes the
      // selected glyph's source position uniquely traceable without proximity.
      TextOutputDev::drawChar(s, x, y, dx, dy, originX, originY, code, bytes, unicode, length);
    } else if (!targetCodes.empty() && std::any_of(unicode, unicode + length, [&](Unicode value) {
                 return std::find(targetCodes.begin(), targetCodes.end(), value) != targetCodes.end();
               })) {
      const char *maskCodeEnv = std::getenv("PDF_TRACE_MASK_CODE");
      const Unicode maskCode = maskCodeEnv ? std::strtoul(maskCodeEnv, nullptr, 16) : 0x08F0;
      std::vector<Unicode> masked(unicode, unicode + length);
      for (Unicode &value : masked) {
        if (std::find(targetCodes.begin(), targetCodes.end(), value) != targetCodes.end()) value = maskCode;
      }
      TextOutputDev::drawChar(s, x, y, dx, dy, originX, originY, code, bytes, masked.data(), length);
    } else if (identities.contains(id) && length == 1) {
      const char *identityCode = std::getenv("PDF_TRACE_IDENTITY_CODE");
      const Unicode marker = identityCode ? std::strtoul(identityCode, nullptr, 16) : 0x06FF;
      TextOutputDev::drawChar(s, x, y, dx, dy, originX, originY, code, bytes, &marker, 1);
    } else if (!activeGroup && glyphs.contains(id) && length == 1 && unicode[0] == 0xFFFD) {
      const Unicode marker = 0xFFFC;
      TextOutputDev::drawChar(s, x, y, dx, dy, originX, originY, code, bytes, &marker, 1);
    } else {
      TextOutputDev::drawChar(s, x, y, dx, dy, originX, originY, code, bytes, unicode, length);
    }
  }

 private:
  FILE *log;
  int page = 0;
  unsigned groupIndex = 0, glyphIndex = 0, activeGroup = 0;
  std::unordered_set<unsigned> glyphs, groups, identities, identityGroups;
};

int main(int argc, char **argv) {
  if (argc != 4 && argc != 5 && argc != 7) return 2;
  globalParams = std::make_unique<GlobalParams>();
  globalParams->setTextEncoding("UTF-8");
  PDFDoc doc(std::make_unique<GooString>(argv[1]));
  if (!doc.isOk()) return 2;
  Trace trace(argv[2], argv[3], argc >= 5 ? argv[4] : nullptr);
  if (!trace.traceOK()) return 2;
  if (argc == 7) trace.setGlyphIndex(std::stoul(argv[6]));
  if (argc == 7 && std::getenv("PDF_TRACE_GROUP_OFFSET")) trace.setGroupIndex(std::stoul(std::getenv("PDF_TRACE_GROUP_OFFSET")));
  const int first = argc == 7 ? std::stoi(argv[5]) : 1;
  doc.displayPages(&trace, first, argc == 7 ? first : doc.getNumPages(), 72, 72, 0, false, true, false);
}
