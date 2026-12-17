"use client";

import { ResourceError } from "@/features/resources/resource-error";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ResourceError reset={reset} />;
}
