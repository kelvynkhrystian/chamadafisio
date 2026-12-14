import { notFound } from "next/navigation";
import { EmailProviderConfigPage } from "@/components/integrations/email-provider-form";
import { EMAIL_PROVIDER_SLUG_MAP } from "@/lib/email/types";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{
    provider: string;
  }>;
}

export default async function EmailProviderPage({ params }: PageProps) {
  const resolvedParams = await params;
  const provider = resolvedParams?.provider || "";
  const providerKey = EMAIL_PROVIDER_SLUG_MAP[provider.toLowerCase()];

  if (!providerKey) {
    notFound();
  }

  return (
    <div className="space-y-6 w-full pb-12">
      <EmailProviderConfigPage providerKey={providerKey} />
    </div>
  );
}
