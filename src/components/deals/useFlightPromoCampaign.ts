import { useEffect, useState } from "react";
import { promoRequest, type PromoCampaign } from "@/services/flightPromotions";

export function useFlightPromoCampaign() {
  const [campaign, setCampaign] = useState<PromoCampaign | null>(null);
  useEffect(() => {
    let live = true;
    promoRequest<{ campaign: PromoCampaign | null }>("campaign")
      .then(d => { if (live) setCampaign(d.campaign); })
      .catch(() => { if (live) setCampaign(null); });
    return () => { live = false; };
  }, []);
  return campaign;
}
