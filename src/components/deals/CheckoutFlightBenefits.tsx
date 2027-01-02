import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FlightOfferDialog } from "./FlightOfferDialog";
import { type PromoType } from "@/services/flightPromotions";
import { useFlightPromoCampaign } from "./useFlightPromoCampaign";

export function CheckoutFlightBenefits({ onSelect, selected }: { onSelect: (id: string) => void; selected: boolean }) {
  const [type, setType] = useState<PromoType | null>(null);
  const campaign = useFlightPromoCampaign();
  if (!campaign) return null;
  return <section className="rounded-2xl border border-[#e2b552]/30 bg-[#0c1a2e] p-5 md:p-6">
    <h2 className="text-lg font-semibold text-[#e2b552]">Exclusive IPNIA Flight Benefits</h2>
    <p className="mt-2 text-sm text-white/75">Would you like to claim your $100 flight discount? Choose one category and verify your eligibility.</p>
    <div className="mt-4 flex flex-wrap gap-3">
      <Button variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10" onClick={() => setType("student")}>Student — Get $100 OFF</Button>
      <Button variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10" onClick={() => setType("senior")}>Senior Citizen — Get $100 OFF</Button>
    </div>
    {selected && <p className="mt-3 text-sm text-[#e2b552]">A verified offer is selected. Review the credit in your total below.</p>}
    <FlightOfferDialog type={type} onClose={() => setType(null)} onUse={onSelect} />
  </section>;
}
