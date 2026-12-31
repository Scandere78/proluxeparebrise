import { after } from "next/server";
import { AssistantHome } from "@/components/admin/assistant";
import { DeskHome } from "@/components/admin/home/desk-home";
import { KeepFresh } from "@/components/admin/home/keep-fresh";
import { PhoneHome } from "@/components/admin/os/phone-home";
import { Wallpaper } from "@/components/admin/os/wallpaper";
import { readGarage } from "@/lib/admin/garage";
import { readCounts } from "@/lib/admin/os-counts";
import { purgeOldCustomers } from "@/lib/admin/purge";
import { isAiReady } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth";

/** L'écran de départ : des applis sur téléphone, un tableau de bord sur ordinateur. */
export default async function HomePage() {
  await requireAdmin();
  after(purgeOldCustomers);
  const garage = await readGarage();
  const counts = await readCounts(garage);
  return (
    <>
      <KeepFresh />
      <Wallpaper />
      <PhoneHome garage={garage} counts={counts} />
      <DeskHome garage={garage} counts={counts} />
      {isAiReady() && <AssistantHome onStock={garage === "PIECES"} />}
    </>
  );
}
