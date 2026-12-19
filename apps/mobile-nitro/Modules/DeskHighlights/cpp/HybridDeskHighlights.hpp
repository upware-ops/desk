#pragma once

#include <DeskHighlights/HybridDeskHighlightsSpec.hpp>

namespace margelo::nitro::app::deskhighlights {

class HybridDeskHighlights : public HybridDeskHighlightsSpec {
public:
  HybridDeskHighlights() = default;

  std::optional<ArrayBuffer> tokenize(const std::string& source, double language) override;
};

} // namespace margelo::nitro::app::deskhighlights
