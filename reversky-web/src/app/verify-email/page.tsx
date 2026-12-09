import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { VerificationCard } from "@/components/auth/verification-card";

export const metadata: Metadata = { title: "Verify email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;

  return (
    <AuthPage
      title="One last step."
      description="Verify your email address to help keep your account secure."
    >
      <VerificationCard token={token} />
    </AuthPage>
  );
}
