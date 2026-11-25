#pragma once

#include <react/renderer/components/DeskSourceTextSpec/EventEmitters.h>
#include <react/renderer/components/DeskSourceTextSpec/Props.h>
#include <react/renderer/components/DeskSourceTextSpec/States.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>

namespace facebook::react {
extern const char DeskSourceTextRunComponentName[];

using DeskSourceTextRunShadowNode =
    ConcreteViewShadowNode<DeskSourceTextRunComponentName, DeskSourceTextRunProps,
                           DeskSourceTextRunEventEmitter, DeskSourceTextRunState>;
} // namespace facebook::react
