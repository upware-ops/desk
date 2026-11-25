#pragma once

#include "HybridDeskHighlightsSpec.hpp"

namespace margelo::nitro::deskhighlights {

class HybridDeskHighlights : public HybridDeskHighlightsSpec {
public:
  HybridDeskHighlights() : HybridObject(TAG) {}

  std::optional<std::shared_ptr<ArrayBuffer>> tokenize(SourceText source,
                                                       double language) override;
};

} // namespace margelo::nitro::deskhighlights
