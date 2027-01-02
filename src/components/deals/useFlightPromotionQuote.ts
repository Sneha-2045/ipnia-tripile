import { useEffect, useState } from "react";
import { promoRequest, selectPromo, selectedPromo, type PromoQuote } from "@/services/flightPromotions";

export function useFlightPromotionQuote(offerId?: string, travellerName?: string, priceAuditToken?: string) {
  const [claimId, setClaimId] = useState(() => selectedPromo());
  const [quote, setQuote] = useState<PromoQuote | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setQuote(null); setError("");
    if (!claimId) return;
    if (!offerId || !travellerName) { setError("Choose a flight and primary traveller to use this offer."); return; }
    promoRequest<{ quote: PromoQuote }>("quote", { claimId, flightOfferId: offerId, travellerName, priceAuditToken })
      .then(d => { if (live) setQuote(d.quote); })
      .catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [claimId, offerId, travellerName, priceAuditToken]);
  function remove() { selectPromo(null); setClaimId(null); setQuote(null); setError(""); }
  function selectClaim(id: string) { selectPromo(id); setClaimId(id); }
  return { claimId, quote, error, remove, selectClaim };
}
