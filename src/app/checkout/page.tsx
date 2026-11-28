import { Suspense } from "react";
import { CheckoutForm } from "@/components/product/CheckoutForm";

export const metadata = { title: "주문서 작성 | 창운 (시연 데모)" };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-[1180px] px-4 py-8">
      <h1 className="mb-6 text-[30px] font-extrabold tracking-tight">주문서 작성</h1>
      {/* CheckoutForm 이 주소의 ?mode 를 읽으므로(useSearchParams) 정적 빌드에서는 이 경계 안을 브라우저에서 그린다 */}
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
        <CheckoutForm />
      </Suspense>
    </div>
  );
}
