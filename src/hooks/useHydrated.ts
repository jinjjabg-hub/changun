"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * 서버 렌더와 하이드레이션 중에는 false, 그 뒤 브라우저에서는 true.
 * 브라우저 저장소를 읽어 그리는 화면이 서버 HTML과 어긋나지 않게 할 때 쓴다.
 */
export function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
