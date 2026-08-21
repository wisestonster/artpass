import { Card } from "@/components/ui/Card";
import { TermsContent } from "@/components/legal/TermsContent";

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="font-display text-3xl text-ink">이용약관</h1>
      <p className="mt-2 text-sm text-body">ARTPASS 서비스 이용조건을 안내합니다.</p>

      <Card variant="plain" className="mt-8">
        <TermsContent />
      </Card>
    </div>
  );
}
