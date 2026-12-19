const ICON = "size-6 shrink-0 text-gold-dark";
const svg = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", viewBox: "0 0 24 24", "aria-hidden": true } as const;

const ITEMS = [
  { title: "BIS 916 Hallmarked", text: "Gold purity you can verify",
    icon: <svg {...svg} className={ICON}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" /><path d="M9 12l2 2 4-4" /></svg> },
  { title: "Insured Pan-India Delivery", text: "Fully insured, doorstep delivery",
    icon: <svg {...svg} className={ICON}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.5" /><circle cx="17" cy="17.5" r="1.5" /></svg> },
  { title: "15-Day Easy Exchange", text: "Exchange within 15 days",
    icon: <svg {...svg} className={ICON}><path d="M4 12a8 8 0 0113.7-5.7L20 8M20 4v4h-4M20 12a8 8 0 01-13.7 5.7L4 16M4 20v-4h4" /></svg> },
  { title: "Transparent Pricing", text: "Metal, making and GST itemised",
    icon: <svg {...svg} className={ICON}><path d="M4 5h9l7 7-8 8-8-8V5z" /><circle cx="8.5" cy="9.5" r="1.2" /></svg> },
];

export function TrustStrip() {
  return (
    <section aria-label="Why shop with GehnaBox" className="mt-6">
      <ul className="grid grid-cols-2 gap-3 rounded-2xl border border-gold/20 bg-white p-4 lg:grid-cols-4">
        {ITEMS.map((i) => (
          <li key={i.title} className="flex items-start gap-3">
            {i.icon}
            <div>
              <p className="text-sm font-medium leading-tight">{i.title}</p>
              <p className="mt-0.5 text-xs text-neutral-500">{i.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
