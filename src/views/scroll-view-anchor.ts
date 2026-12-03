import type { ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';

export function revealScrollAnchor(scroll: ComponentRef<typeof ScrollView>, anchor: ComponentRef<typeof View>, {
  animated, alignStart = false, isCurrent, onReady,
}: {
  animated: boolean;
  alignStart?: boolean;
  isCurrent: () => boolean;
  onReady: (scrolled: boolean) => void;
}) {
  const viewport = scroll.getNativeScrollRef();
  const content = scroll.getInnerViewRef();
  if (!viewport || !content) {
    if (isCurrent()) onReady(false);
    return;
  }

  const edge = 12;
  viewport.measureInWindow((_, top, __, viewportHeight) => {
    anchor.measureInWindow((_, anchorTop, __, anchorHeight) => {
      if (!isCurrent()) return;
      const below = anchorTop + anchorHeight > top + viewportHeight - edge;
      const above = anchorTop < top + edge;
      if (!viewportHeight || !anchorHeight || (!alignStart && !above && !below)) {
        onReady(false);
        return;
      }

      anchor.measureLayout(content, (_, y) => {
        if (!isCurrent()) return;
        const fits = anchorHeight + edge * 2 <= viewportHeight;
        const offset = !alignStart && below && !above && fits ? y + anchorHeight - viewportHeight + edge : y - edge;
        scroll.scrollTo({ y: Math.max(0, offset), animated });
        onReady(true);
      }, () => { if (isCurrent()) onReady(false); });
    });
  });
}
