#import <React/RCTUIManager.h>
#import <React/RCTViewManager.h>

@interface DeskSourceTextManager : RCTViewManager
@end

@implementation DeskSourceTextManager

RCT_EXPORT_MODULE(DeskSourceText)

- (UIView *)view {
  return [[UIView alloc] init];
}

@end

@interface DeskSourceTextRunManager : RCTViewManager
@end

@implementation DeskSourceTextRunManager

RCT_EXPORT_MODULE(DeskSourceTextRun)

- (UIView *)view {
  return nil;
}

@end
