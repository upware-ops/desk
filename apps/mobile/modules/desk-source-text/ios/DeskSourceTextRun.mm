#import "DeskSourceTextRun.h"
#import <React/RCTFabricComponentsPlugins.h>
#import "DeskSourceTextRunComponentDescriptor.h"
#import <react/renderer/components/DeskSourceTextSpec/Props.h>
#import <react/renderer/components/DeskSourceTextSpec/RCTComponentViewHelpers.h>

using namespace facebook::react;

@interface DeskSourceTextRun () <RCTDeskSourceTextRunViewProtocol>

@end

@implementation DeskSourceTextRun {
  NSString *_text;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider {
  return concreteComponentDescriptorProvider<
      DeskSourceTextRunComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps =
        std::make_shared<const DeskSourceTextRunProps>();
    _props = defaultProps;
  }
  return self;
}

- (void)updateProps:(Props::Shared const &)props
           oldProps:(Props::Shared const &)oldProps {
  const auto &oldViewProps =
      *std::static_pointer_cast<DeskSourceTextRunProps const>(_props);
  const auto &newViewProps =
      *std::static_pointer_cast<DeskSourceTextRunProps const>(props);

  if (newViewProps.text != oldViewProps.text) {
    NSString *text = [NSString stringWithUTF8String:newViewProps.text.c_str()];
    _text = text;
  }

  [super updateProps:props oldProps:oldProps];
}

+ (BOOL)shouldBeRecycled {
  return NO;
}

Class<RCTComponentViewProtocol> DeskSourceTextRunCls(void) {
  return DeskSourceTextRun.class;
}

@end
