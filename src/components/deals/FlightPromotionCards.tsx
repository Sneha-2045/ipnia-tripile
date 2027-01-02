import { useState } from "react";
import { ArrowRight, GraduationCap, HeartHandshake } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { FlightOfferDialog } from "./FlightOfferDialog";
import { selectPromo, type PromoType } from "@/services/flightPromotions";

const cards = [
  { type: "student" as const, image: "/assets/ipnia/education-travel.jpg",
    alt: "Students walking together on a university campus", icon: GraduationCap, cta: "Claim Student Offer" },
  { type: "senior" as const, image: "/assets/deals/senior-travel.jpg",
    alt: "An older couple relaxing on a beach", icon: HeartHandshake, cta: "Claim Senior Offer" },
];
export function FlightPromotionCards() {
  const [type, setType] = useState<PromoType | null>(null);
  const navigate = useNavigate();
  return <>
    <div className="grid gap-6 lg:grid-cols-2">
      {cards.map(({ type: kind, image, alt, icon: Icon, cta }) => <article key={kind}
        className="group overflow-hidden rounded-3xl border border-[#dce4ed] bg-white shadow-[0_12px_36px_rgba(20,45,75,.07)]">
        <div className="relative h-48 overflow-hidden sm:h-56">
          <img src={image} alt={alt} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          <span className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full bg-[#102942] px-3 py-1.5 text-xs font-semibold text-[#f1cf78]"><Icon className="h-4 w-4" /> {kind === "student" ? "Student travel" : "Senior travel"}</span>
        </div>
        <div className="p-6 sm:p-7">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[#956b12]">{kind === "student" ? "Student offer" : "Senior citizen offer"}</p>
          <h3 className="mt-2 font-heading text-2xl font-bold text-[#17365a]">{kind === "student" ? "Exclusive Student Flight Offer" : "Senior Citizen Flight Offer"}</h3>
          <p className="mt-2 font-heading text-4xl font-bold text-[#956b12]">$100 OFF</p>
          <p className="mt-3 text-sm leading-6 text-[#51647b]">{kind === "student"
            ? "Make your next journey more affordable with an exclusive $100 flight discount for eligible students."
            : "Enjoy travelling more with an exclusive $100 flight discount for eligible senior citizens."}</p>
          <div className="mt-5"><Button className="bg-[#17365a] text-white hover:bg-[#244b73]" onClick={() => setType(kind)}>{cta} <ArrowRight className="ml-2 h-4 w-4" /></Button></div>
          {kind === "senior" && <p className="mt-3 text-[11px] text-[#64758a]">Photo by <a className="underline" href="https://commons.wikimedia.org/wiki/File:An_old_couple_relaxing_on_the_beach.jpg">Hector Alejandro</a>, <a className="underline" href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a> · resized</p>}
        </div>
      </article>)}
    </div>
    <FlightOfferDialog type={type} onClose={() => setType(null)} onUse={id => { selectPromo(id); navigate("/flights/search"); }} />
  </>;
}
