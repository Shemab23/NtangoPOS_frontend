"use client";

import { useEffect, useState } from "react";

export function useNearScreen<T extends Element>(margin = "200px") {
  const [node, setNode] = useState<T | null>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!node || seen) return;
    if (
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined"
    ) {
      const id = globalThis.setTimeout(() => setSeen(true), 0);
      return () => globalThis.clearTimeout(id);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { rootMargin: margin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, seen, margin]);

  return { ref: setNode, seen };
}
