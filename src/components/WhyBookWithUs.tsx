import { Headphones, BriefcaseBusiness, GraduationCap, MonitorSmartphone, ShieldCheck, Sparkles } from "lucide-react";

const benefits = [
  {
    icon: MonitorSmartphone,
    title: "Seamless Travel Booking",
    text: "Book flights and hotels through IPNIA's connected search experience.",
  },
  {
    icon: Sparkles,
    title: "Personalized Travel Solutions",
    text: "Get travel options shaped around your plans and preferences.",
  },
  {
    icon: BriefcaseBusiness,
    title: "Business and Corporate Travel",
    text: "Support for business tours, delegations and sourcing journeys.",
  },
  {
    icon: GraduationCap,
    title: "Education Travel Solutions",
    text: "Travel experiences that help learning continue beyond the classroom.",
  },
  {
    icon: Headphones,
    title: "Trusted Travel Assistance",
    text: "Get help from the IPNIA team as you plan and manage your journey.",
  },
  {
    icon: ShieldCheck,
    title: "Secure Booking Experience",
    text: "Book with secure payment gateways and protected checkout flows.",
  },
];

export function WhyBookWithUs() {
  return (
    <section className="travel-bg-section reveal-on-scroll relative border-y border-[#e2b552]/15 py-20">
      <div className="travel-bg-media">
        <img
          src="/assets/destinations/hotel-luxury-1.jpg"
          alt=""
          aria-hidden
          className="ken-burns"
        />
      </div>
      <div className="travel-bg-overlay" />
      <div className="ipnia-section relative z-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ipnia-eyebrow">Why IPNIA</p>
          <h2 className="mt-3 font-heading text-4xl font-bold text-white md:text-5xl">
            Why Choose IPNIA?
          </h2>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {benefits.map((item) => (
            <div
              key={item.title}
              className="travel-hover group flex flex-col items-center rounded-2xl border border-white/15 bg-[#152b46]/85 px-5 py-8 text-center backdrop-blur-md"
            >
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#e2b552]/30 bg-gradient-to-br from-[#e2b552]/20 to-transparent transition duration-300 group-hover:scale-105">
                <item.icon className="h-7 w-7 text-[#e2b552]" strokeWidth={1.75} />
              </div>
              <h3 className="font-heading text-xl font-bold text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/80">{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
