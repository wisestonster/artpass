"use client";

import { useRef, useState } from "react";

/** Same-origin iframe that resizes itself to the certificate's actual content height,
 * instead of a fixed guess that leaves a big blank gap below a short document. */
export function CertificateFrame({ src }: { src: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(900);

  function onLoad() {
    const doc = ref.current?.contentDocument;
    if (doc?.documentElement) {
      setHeight(doc.documentElement.scrollHeight + 24);
    }
  }

  return (
    <iframe
      ref={ref}
      src={src}
      onLoad={onLoad}
      className="w-full border-0"
      style={{ height }}
      title="진품확인서"
    />
  );
}
