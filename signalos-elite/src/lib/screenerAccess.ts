import { getDevPreviewTier } from "@/lib/sigi/devPreview";
import type { SigiTier } from "@/lib/sigi/gates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getScreenerAccessTier(): Promise<SigiTier> {
  const previewTier = await getDevPreviewTier();
  if (previewTier) return previewTier;

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "free";

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("sigi_tier, subscription_tier, plan")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) console.warn("Could not verify Screener access:", error.message);

  const tier = profile?.sigi_tier || profile?.subscription_tier || profile?.plan;
  return tier === "smart" || tier === "pro" ? tier : "free";
}
