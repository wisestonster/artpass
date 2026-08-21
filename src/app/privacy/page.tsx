import { Card } from "@/components/ui/Card";
import { PrivacyContent } from "@/components/legal/PrivacyContent";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="font-display text-3xl text-ink">개인정보처리방침</h1>
      <p className="mt-2 text-sm text-body">ARTPASS가 수집·이용하는 개인정보를 안내합니다.</p>

      <Card variant="plain" className="mt-8">
        <PrivacyContent />
      </Card>
    </div>
  );
}
