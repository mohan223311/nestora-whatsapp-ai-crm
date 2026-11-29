// One place to rename / re-skin the platform.
export const BRAND = {
  name: "Nestora",
  tagline: "AI Property Concierge",
  title: "Nestora | AI Property Concierge",
  description: "Nestora turns WhatsApp chats into site visits: an AI concierge that qualifies buyers, shares listings and keeps your team in the loop.",
};

/** 3D house illustration (Microsoft Fluent Emoji, MIT licence) on a glowing tile. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="logo-tile" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt={`${BRAND.name} logo`} width={size} height={size} style={{ width: "86%", height: "86%", objectFit: "contain" }} />
    </span>
  );
}
