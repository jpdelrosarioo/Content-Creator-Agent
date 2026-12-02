import { Suspense } from "react";
import { GalleryClient } from "@/components/GalleryClient";

export default function GalleryPage() {
  return (
    <Suspense fallback={null}>
      <GalleryClient />
    </Suspense>
  );
}
