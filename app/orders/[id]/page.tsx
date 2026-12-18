import { Suspense } from "react";
import { OrderView } from "@/components/OrderView";

export default function OrderPage({ params }: PageProps<"/orders/[id]">) {
  return (
    <Suspense fallback={<p className="text-neutral-500">Loading order…</p>}>
      <OrderView params={params} />
    </Suspense>
  );
}
