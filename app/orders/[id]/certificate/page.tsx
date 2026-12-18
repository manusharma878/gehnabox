import { Suspense } from "react";
import { CertificateView } from "@/components/CertificateView";

export default function CertificatePage({ params }: PageProps<"/orders/[id]/certificate">) {
  return (
    <Suspense fallback={<p className="text-neutral-500">Loading certificate…</p>}>
      <CertificateView params={params} />
    </Suspense>
  );
}
