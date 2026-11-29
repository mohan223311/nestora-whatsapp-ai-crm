// Seeds clearly-fictional demo people so the dashboard looks alive.
//   node scripts/seed-demo.mjs          seed (skips if demo data exists)
//   node scripts/seed-demo.mjs --reset  delete demo data, then seed again
// Demo contacts use INVALID phone numbers (91 0000…) and source "demo": WhatsApp can never deliver to them,
// the scheduler skips them, and the dashboard refuses to message them.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const ORG = env.ESTATEFLOW_ORG_ID || "a14997e9-f623-40ca-85fa-8bf8437218ec";
const sb = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = (res, what) => { if (res.error) throw new Error(`${what}: ${res.error.message}`); return res.data; };
const NOW = Date.now();
const at = (daysAgo, hour = 10, min = 0) => { const d = new Date(NOW - daysAgo * 86400000); d.setUTCHours(hour, min, 0, 0); return d; };
const plus = (d, minutes) => new Date(d.getTime() + minutes * 60000);
const iso = (d) => d.toISOString();
const istSlot = (daysAhead, hour) => {
  let key = new Date(NOW + daysAhead * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const dir = daysAhead < 0 ? -1 : 1;
  while (new Date(`${key}T12:00:00Z`).getUTCDay() === 0) key = new Date(new Date(`${key}T12:00:00Z`).getTime() + dir * 86400000).toISOString().slice(0, 10); // closed on Sundays
  return new Date(`${key}T${String(hour).padStart(2, "0")}:00:00+05:30`);
};

// ---- reset
const demo = await sb.from("contacts").select("id").eq("organization_id", ORG).eq("source", "demo");
if (demo.error) throw new Error(demo.error.message);
if (demo.data.length) {
  if (!process.argv.includes("--reset")) { console.log(`Demo data already exists (${demo.data.length} contacts). Use --reset to rebuild.`); process.exit(0); }
  must(await sb.from("contacts").delete().in("id", demo.data.map((c) => c.id)), "reset (needs the delete grants from migration 20261120230000)");
  console.log(`Removed ${demo.data.length} demo contacts (and their chats, leads, visits, follow-ups).`);
}

// ---- optional new tables
const hasTeam = !(await sb.from("team_members").select("id").limit(1)).error;
const hasSeq = !(await sb.from("followup_sequences").select("id").limit(1)).error;
let team = [];
if (hasTeam) {
  await sb.from("team_members").delete().eq("organization_id", ORG).like("email", "%@estateflow.demo");
  team = must(await sb.from("team_members").insert([
    { organization_id: ORG, name: "Priya Sharma", email: "priya@estateflow.demo", role: "manager" },
    { organization_id: ORG, name: "Rahul Verma", email: "rahul@estateflow.demo", role: "agent" },
    { organization_id: ORG, name: "Neha Kapoor", email: "neha@estateflow.demo", role: "agent" },
  ]).select("id,name"), "team");
}
const who = (first) => team.find((t) => t.name.startsWith(first))?.id ?? null;

let sequences = {};
if (hasSeq) {
  await sb.from("followup_sequences").delete().eq("organization_id", ORG).in("name", ["New lead nurture", "Site visit follow-up"]);
  const rows = must(await sb.from("followup_sequences").insert([
    { organization_id: ORG, name: "New lead nurture", description: "Gentle 3-step drip for fresh, qualified leads", is_active: true, auto_enroll: false, steps: [
      { delay_hours: 24, message: "Hi {{name}}, thanks for your interest! Did you get a chance to look at the properties I shared? I can send more options that match your budget." },
      { delay_hours: 72, message: "Hi {{name}}, a few new listings just came in that match what you're looking for. Want me to share them with photos?" },
      { delay_hours: 168, message: "Hi {{name}}, I don't want to spam you — should I keep your search open, or would you like to pause for now? Just reply anytime." }] },
    { organization_id: ORG, name: "Site visit follow-up", description: "After a visit: feedback, then next steps", is_active: true, auto_enroll: false, steps: [
      { delay_hours: 4, message: "Hi {{name}}, thanks for visiting today! How did you find the property? Happy to answer any questions." },
      { delay_hours: 48, message: "Hi {{name}}, would you like me to arrange a second visit or share similar options before you decide?" }] },
  ]).select("id,name"), "sequences");
  for (const r of rows) sequences[r.name] = r.id;
}

// ---- properties (for visits)
const props = must(await sb.from("properties").select("id,title,locality,listing_type").eq("organization_id", ORG).eq("status", "available").limit(100), "properties");
const pick = (loc, type = "sale") => props.find((p) => p.locality === loc && (p.listing_type ?? "sale") === type)?.id ?? null;

// ---- conversation templates
const flow = (t0, intent, type, bed, budget) => {
  const m = []; let t = t0; const step = (dir, text, gap = 1, kind = "text", src) => { t = plus(t, gap); m.push({ dir, text, at: t, kind, src }); };
  step("in", "Hi", 0);
  step("out", "Hi! I am the ABC Realty AI assistant. What are you looking for?", 0.2, "interactive", "qualification_flow");
  step("in", intent, 1);
  step("out", "Great! What type of property?", 0.2, "interactive", "qualification_flow");
  step("in", type, 1);
  if (bed) { step("out", "How many bedrooms do you need?", 0.2, "interactive", "qualification_flow"); step("in", bed, 1); }
  step("out", intent === "Rent a property" ? "What is your monthly rent budget?" : "What is your budget?", 0.2, "interactive", "qualification_flow");
  step("in", budget, 1);
  step("out", "Thanks, noted! Which city or area are you looking in? You can also tell me anything else that matters (must-haves, timeline).", 0.2, "text", "qualification_flow");
  return { m, get t() { return t; }, step };
};

const people = [
  { name: "Aarav Mehta", n: 1, daysAgo: 12, intent: "buy", type: "apartment", bed: 3, min: 12000000, max: 18000000, city: "Hyderabad", timeline: "within 3 months", stage: "negotiation", owner: "Priya", ai: "human", status: "pending", email: "aarav.mehta@example.com",
    chat: (f) => { f.step("in", "Gachibowli or Kondapur, ready to move. Parking is a must.", 3); f.step("out", "Here are two good matches in your range:\n1) 3BHK Apartment, Hitech City — asking ₹1.6 Cr\n2) 3BHK Apartment, Madhapur — asking ₹1.9 Cr\nWould you like to see photos or book a visit?", 0.4, "text", "ai_agent"); f.step("out", "3BHK Apartment, Hitech City\nHitech City, Hyderabad\nAsking price: Rs 1.6 Cr | 3 BHK | 1750 sq ft", 0.2, "image", "ai_agent_property_photo"); f.step("in", "Looks great. Can we visit this weekend?", 25); f.step("out", "Sure! Saturday has these free slots: 10:00, 12:00, 15:00 IST. Which suits you?", 0.3, "text", "ai_agent"); f.step("in", "12:00 works", 6); f.step("out", "Done — I've requested a visit for Saturday 12:00 IST. Our team will confirm shortly.", 0.3, "text", "ai_agent"); f.step("in", "Also, can the owner do ₹1.5 Cr? Need to discuss the price.", 1440); f.step("out", "That's a pricing discussion, so I'm bringing in a team member who will take over. Thanks for your patience!", 0.3, "text", "ai_agent"); f.step("out", "Hi Aarav, Priya here. Happy to discuss pricing — can I call you at 6 PM today?", 95, "text", "dashboard_staff"); } },
  { name: "Sneha Reddy", n: 2, daysAgo: 9, intent: "buy", type: "villa", bed: 3, min: 9000000, max: 12000000, city: "Hyderabad", timeline: "this quarter", stage: "visit_scheduled", owner: "Rahul", ai: "active", email: "sneha.reddy@example.com",
    chat: (f) => { f.step("in", "Kompally side. Gated community with a garden.", 4); f.step("out", "Found a great match:\n3BHK Duplex Villa, Kompally — asking ₹95 L, gated community with clubhouse and pool.", 0.4, "text", "ai_agent"); f.step("out", "3BHK Duplex Villa, Kompally\nKompally, Hyderabad\nAsking price: Rs 95 Lakh | 3 BHK | 2100 sq ft", 0.2, "image", "ai_agent_property_photo"); f.step("in", "Love it! Can I see it on Monday afternoon?", 18); f.step("out", "Monday has 14:00 and 15:00 free (IST). Which one?", 0.3, "text", "ai_agent"); f.step("in", "15:00 please", 3); f.step("out", "Visit requested for Monday 15:00 IST — you'll get a confirmation from our team.", 0.3, "text", "ai_agent"); } },
  { name: "Vikram Singh", n: 3, daysAgo: 7, intent: "invest", type: "plot", bed: null, min: 4000000, max: 6000000, city: "Hyderabad", timeline: "6 months", stage: "property_shared", owner: "Neha", ai: "active", email: null,
    chat: (f) => { f.step("in", "Adibatla or Shadnagar, want appreciation potential", 2); f.step("out", "Two plots match your range:\n1) 267 Sq Yd Plot, Adibatla — asking ₹55 L (corner, wide road)\n2) 200 Sq Yd Plot, Shadnagar — asking ₹24 L", 0.4, "text", "ai_agent"); f.step("out", "267 Sq Yd Plot, Adibatla\nAdibatla, Hyderabad\nAsking price: Rs 55 Lakh | 267 sq yd", 0.2, "image", "ai_agent_property_photo"); f.step("in", "Is the title clear? Any approvals?", 40); f.step("out", "I don't have verified title or approval details — I'll ask the team to confirm and get back to you.", 0.3, "text", "ai_agent"); } },
  { name: "Ananya Iyer", n: 4, daysAgo: 6, intent: "rent", type: "apartment", bed: 2, min: 25000, max: 35000, city: "Hyderabad", timeline: "next month", stage: "qualified", owner: "Rahul", ai: "active", email: "ananya.iyer@example.com",
    chat: (f) => { f.step("in", "Kondapur or Madhapur, close to metro", 2); f.step("out", "2BHK Apartment for Rent, Kondapur — ₹32,000 / month, semi-furnished with gym and parking.", 0.4, "text", "ai_agent"); f.step("out", "2BHK Apartment for Rent, Kondapur\nKondapur, Hyderabad\nAsking price: Rs 32,000 | 2 BHK | 1100 sq ft", 0.2, "image", "ai_agent_property_photo"); f.step("in", "Nice! Is it pet friendly?", 12); f.step("out", "I don't have pet policy details — I'll check with the owner and let you know.", 0.3, "text", "ai_agent"); } },
  { name: "Rohit Sharma", n: 5, daysAgo: 5, intent: "buy", type: "apartment", bed: 2, min: 4500000, max: 5500000, city: "Hyderabad", timeline: "6 months", stage: "contacted", owner: null, ai: "active", email: null,
    chat: (f) => { f.step("in", "Miyapur", 2); f.step("out", "2BHK Apartment, Miyapur — asking ₹48 L, near Miyapur Metro with gym and kids play area.", 0.4, "text", "ai_agent"); f.step("out", "2BHK Apartment, Miyapur\nMiyapur, Hyderabad\nAsking price: Rs 48 Lakh | 2 BHK | 1010 sq ft", 0.2, "image", "ai_agent_property_photo"); f.step("in", "What is the maintenance charge?", 300); } },
  { name: "Kavya Nair", n: 6, daysAgo: 3, intent: "buy", type: "villa", bed: 3, min: 3000000, max: 5000000, city: "Hyderabad", timeline: "not sure", stage: "new", owner: null, ai: "active", email: null,
    chat: (f) => { f.step("in", "Shamshabad or Medchal", 5); f.step("out", "Two villas fit your budget:\n1) 3BHK Independent Villa, Shamshabad — ₹45 L\n2) 3BHK Garden Villa, Medchal — ₹42 L", 0.4, "text", "ai_agent"); f.step("out", "3BHK Garden Villa, Medchal\nMedchal, Hyderabad\nAsking price: Rs 42 Lakh | 3 BHK | 1500 sq ft", 0.2, "image", "ai_agent_property_photo"); } },
  { name: "Imran Khan", n: 7, daysAgo: 11, intent: "rent", type: "apartment", bed: 1, min: 12000, max: 16000, city: "Hyderabad", timeline: "immediately", stage: "won", owner: "Neha", ai: "active", email: "imran.k@example.com",
    chat: (f) => { f.step("in", "Kukatpally near metro", 2); f.step("out", "1BHK Apartment for Rent, Kukatpally — ₹14,000 / month, lift and parking.", 0.4, "text", "ai_agent"); f.step("in", "Perfect. Can I visit today evening?", 8); f.step("out", "Today has 17:00 free (IST). Shall I request it?", 0.3, "text", "ai_agent"); f.step("in", "Yes", 2); f.step("out", "Visit requested for 17:00 IST. Our team will confirm.", 0.3, "text", "ai_agent"); f.step("in", "Visited, I'll take it. How do I pay the token?", 1300); f.step("out", "Great news! A team member will help you with the token and paperwork.", 0.3, "text", "ai_agent"); f.step("out", "Hi Imran, Neha here — congratulations! I'm sending the agreement and payment details now.", 40, "text", "dashboard_staff"); } },
  { name: "Meera Joshi", n: 8, daysAgo: 8, intent: "buy", type: "apartment", bed: 3, min: 15000000, max: 20000000, city: "Hyderabad", timeline: "within 2 months", stage: "negotiation", owner: "Priya", ai: "human", status: "pending", email: "meera.joshi@example.com",
    chat: (f) => { f.step("in", "Hitech City, high floor, lake or city view", 3); f.step("out", "3BHK Apartment, Hitech City — asking ₹1.6 Cr, high-rise with pool, gym and concierge.", 0.4, "text", "ai_agent"); f.step("in", "Can you give a discount? Also I have a loan pre-approval question.", 30); f.step("out", "Discounts and loan eligibility need our team — I'm handing this over to a team member now.", 0.3, "text", "ai_agent"); } },
  { name: "Karthik Rao", n: 9, daysAgo: 4, intent: "invest", type: "office", bed: null, min: 15000000, max: 20000000, city: "Hyderabad", timeline: "this year", stage: "qualified", owner: "Rahul", ai: "active", email: "karthik.rao@example.com",
    chat: (f) => { f.step("in", "Hitech City office space for rental income", 3); f.step("out", "1200 Sq Ft Office, Hitech City — asking ₹1.8 Cr, power backup, parking and cafeteria.", 0.4, "text", "ai_agent"); f.step("out", "1200 Sq Ft Office Space, Hitech City\nHitech City, Hyderabad\nAsking price: Rs 1.8 Cr | 1200 sq ft", 0.2, "image", "ai_agent_property_photo"); f.step("in", "Interesting. Can I see it Thursday?", 20); f.step("out", "Thursday has 11:00 and 14:00 free. Which one?", 0.3, "text", "ai_agent"); f.step("in", "14:00", 4); f.step("out", "Visit requested for Thursday 14:00 IST — the team will confirm.", 0.3, "text", "ai_agent"); } },
  { name: "Divya Pillai", n: 10, daysAgo: 10, intent: "buy", type: "apartment", bed: 2, min: 7000000, max: 8000000, city: "Hyderabad", timeline: "3 months", stage: "lost", lost: "Budget mismatch", owner: "Neha", ai: "active", email: null,
    chat: (f) => { f.step("in", "Kondapur", 2); f.step("out", "2BHK Apartment, Kondapur — asking ₹78 L.", 0.4, "text", "ai_agent"); f.step("in", "Too expensive for me, thanks anyway", 90); f.step("out", "No problem! If your budget changes or you'd like other areas, just message me anytime.", 0.3, "text", "ai_agent"); } },
  { name: "Arjun Patel", n: 11, daysAgo: 0, intent: "buy", type: "apartment", bed: null, min: null, max: null, city: null, timeline: null, stage: "new", owner: null, ai: "active", email: null, justHi: true, chat: () => {} },
  { name: "Pooja Gupta", n: 12, daysAgo: 13, intent: "rent", type: "apartment", bed: 2, min: 18000, max: 24000, city: "Hyderabad", timeline: "next month", stage: "contacted", owner: "Rahul", ai: "active", email: null, optOut: true,
    chat: (f) => { f.step("in", "Miyapur", 2); f.step("out", "2BHK Apartment for Rent, Miyapur — ₹18,000 / month.", 0.4, "text", "ai_agent"); f.step("in", "STOP", 200); f.step("out", "You have been unsubscribed and won't receive further messages from us. Reply anytime if you need help.", 0.3, "text", "ai_agent"); } },
  { name: "Suresh Babu", n: 13, daysAgo: 2, intent: "rent", type: "villa", bed: 3, min: 40000, max: 45000, city: "Hyderabad", timeline: "2 months", stage: "property_shared", owner: "Priya", ai: "active", email: null,
    chat: (f) => { f.step("in", "Kompally or Medchal side, family of 4", 3); f.step("out", "3BHK Independent Villa for Rent, Kompally — ₹42,000 / month, garden and gated community.", 0.4, "text", "ai_agent"); f.step("out", "3BHK Independent Villa for Rent, Kompally\nKompally, Hyderabad\nAsking price: Rs 42,000 | 3 BHK | 2000 sq ft", 0.2, "image", "ai_agent_property_photo"); f.step("in", "Good. Any school nearby?", 60); } },
  { name: "Lakshmi Prasad", n: 14, daysAgo: 1, intent: "buy", type: "plot", bed: null, min: 2000000, max: 2500000, city: "Hyderabad", timeline: "this year", stage: "qualified", owner: null, ai: "active", email: null,
    chat: (f) => { f.step("in", "Shadnagar, around 200 sq yards", 2); f.step("out", "200 Sq Yd Residential Plot, Shadnagar — asking ₹24 L with road access and water line.", 0.4, "text", "ai_agent"); f.step("out", "200 Sq Yd Residential Plot, Shadnagar\nShadnagar, Hyderabad\nAsking price: Rs 24 Lakh | 200 sq yd", 0.2, "image", "ai_agent_property_photo"); } },
];

const labels = { buy: "Buy a property", rent: "Rent a property", invest: "Invest" };
const typeLabel = { apartment: "Apartment", villa: "Villa / House", plot: "Plot / Land", commercial: "Commercial", office: "Office space" };
const bedLabel = (b) => (b <= 2 ? "1-2 BHK" : b === 3 ? "3 BHK" : "4+ BHK");
const budgetLabel = (p) => p.intent === "rent" ? (p.max <= 15000 ? "Under 15,000" : p.max <= 30000 ? "15,000 - 30,000" : p.max <= 60000 ? "30,000 - 60,000" : "Above 60,000") : (p.max <= 2500000 ? "Under 25 Lakh" : p.max <= 5000000 ? "25 - 50 Lakh" : p.max <= 10000000 ? "50 Lakh - 1 Cr" : p.max <= 20000000 ? "1 Cr - 2 Cr" : "Above 2 Cr");

let counter = 0; const stats = { contacts: 0, leads: 0, messages: 0, visits: 0, followups: 0, activities: 0 };
const leadIds = {}; const contactIds = {};
for (const p of people) {
  const t0 = at(p.daysAgo, 5 + (p.n % 6), 10 + p.n * 3); // UTC hours ≈ IST working hours
  const wa = `9100000000${String(100 + p.n).slice(1)}`.slice(0, 12);
  const waId = `91000000${String(1000 + p.n)}`;
  const contact = must(await sb.from("contacts").insert({ organization_id: ORG, full_name: p.name, wa_id: waId, phone_e164: `+${waId}`, email: p.email, source: "demo", consent_status: p.optOut ? "opted_out" : "opted_in", do_not_contact: !!p.optOut, created_at: iso(t0), updated_at: iso(t0) }).select("id").single(), "contact");
  stats.contacts += 1; contactIds[p.n] = contact.id;

  // messages
  let msgs;
  if (p.justHi) { msgs = [{ dir: "in", text: "Hi", at: plus(at(0, 4, 40), 0), kind: "text" }]; }
  else { const f = flow(t0, labels[p.intent], typeLabel[p.type], p.bed ? bedLabel(p.bed) : null, budgetLabel(p)); p.chat(f); msgs = f.m; }
  const last = msgs[msgs.length - 1].at;
  const conv = must(await sb.from("conversations").insert({ organization_id: ORG, contact_id: contact.id, channel: "whatsapp", status: p.status ?? "open", ai_mode: p.ai, last_message_at: iso(last), created_at: iso(t0), updated_at: iso(last) }).select("id").single(), "conversation");
  const rows = msgs.map((m) => { counter += 1; const out = m.dir === "out"; const age = NOW - m.at.getTime(); return { organization_id: ORG, conversation_id: conv.id, contact_id: contact.id, direction: out ? "outbound" : "inbound", message_type: m.kind, body: m.text, provider_message_id: `demo-${p.n}-${counter}`, status: out ? (age > 3 * 3600000 ? "read" : "delivered") : "received", metadata: out ? { source: m.src ?? "ai_agent" } : {}, created_at: iso(m.at) }; });
  must(await sb.from("messages").insert(rows), "messages"); stats.messages += rows.length;

  // lead
  const leadRow = { organization_id: ORG, contact_id: contact.id, title: `WhatsApp enquiry – ${p.name}`, intent: p.intent, stage: p.stage, property_type: p.justHi ? null : p.type, bedrooms: p.bed, budget_min: p.min, budget_max: p.max, preferred_city: p.city, timeline: p.timeline, source: "whatsapp", lost_reason: p.lost ?? null, last_contacted_at: iso(last), created_at: iso(t0), updated_at: iso(plus(last, 5)) };
  if (hasTeam && p.owner) leadRow.assigned_to = who(p.owner);
  const lead = must(await sb.from("leads").insert(leadRow).select("id").single(), "lead"); stats.leads += 1; leadIds[p.n] = lead.id;

  // activities
  const acts = [{ type: "stage_change", actor: "ai", text: p.justHi ? "New lead created from WhatsApp" : "Lead qualified through the WhatsApp questions", at: plus(t0, 9) }];
  if (p.stage !== "new" && !p.justHi) acts.push({ type: "stage_change", actor: "staff", text: `Stage changed to ${p.stage}`, at: plus(last, 30) });
  if (p.ai === "human") acts.push({ type: "ai_note", actor: "ai", text: p.n === 1 ? "Customer wants to negotiate price — handed over to a team member." : "Customer asked about discount and loan pre-approval — needs a human.", at: plus(last, -20) });
  if (p.owner && hasTeam) acts.push({ type: "assignment", actor: "staff", text: `Assigned to ${team.find((t) => t.id === who(p.owner))?.name}`, at: plus(t0, 60) });
  if (p.n === 1) acts.push({ type: "note", actor: "staff", text: "Serious buyer, pre-approved loan up to ₹1.4 Cr. Prefers east-facing. Owner flexible by ~₹5 L.", at: plus(last, -50) });
  if (p.n === 2) acts.push({ type: "note", actor: "staff", text: "Wants a gated community with a garden for her kids. Family visit planned on Monday.", at: plus(t0, 200) });
  if (p.n === 10) acts.push({ type: "note", actor: "staff", text: "Budget ₹70–80 L but wanted a 3BHK. Revisit if she raises the budget.", at: plus(last, 120) });
  if (p.optOut) acts.push({ type: "note", actor: "system", text: "Customer sent STOP — marked do-not-contact.", at: plus(last, 1) });
  must(await sb.from("activities").insert(acts.map((a) => ({ organization_id: ORG, lead_id: lead.id, contact_id: contact.id, conversation_id: conv.id, actor_type: a.actor, activity_type: a.type, summary: a.text, created_at: iso(a.at) }))), "activities"); stats.activities += acts.length;
}

// ---- visits
const visits = [
  { n: 1, status: "requested", start: istSlot(1, 12), prop: pick("Hitech City") },
  { n: 13, status: "confirmed", start: istSlot(1, 16), prop: pick("Kompally", "rent") },
  { n: 5, status: "requested", start: istSlot(2, 11), prop: pick("Miyapur") },
  { n: 2, status: "confirmed", start: istSlot(2, 15), prop: pick("Kompally") },
  { n: 9, status: "requested", start: istSlot(3, 14), prop: pick("Hitech City", "sale") },
  { n: 14, status: "confirmed", start: istSlot(3, 16), prop: pick("Shadnagar") },
  { n: 3, status: "requested", start: istSlot(4, 10), prop: pick("Adibatla") },
  { n: 8, status: "confirmed", start: istSlot(5, 15), prop: pick("Hitech City") },
  { n: 6, status: "requested", start: istSlot(6, 12), prop: pick("Medchal") },
  { n: 4, status: "confirmed", start: istSlot(8, 11), prop: pick("Kondapur", "rent") },
  { n: 7, status: "completed", start: istSlot(-6, 17), prop: pick("Kukatpally", "rent") },
  { n: 1, status: "completed", start: istSlot(-5, 11), prop: pick("Madhapur") },
  { n: 4, status: "completed", start: istSlot(-2, 12), prop: pick("Kondapur", "rent") },
  { n: 2, status: "completed", start: istSlot(-1, 10), prop: pick("Kompally") },
  { n: 10, status: "cancelled", start: istSlot(-7, 15), prop: pick("Kondapur") },
];
must(await sb.from("appointments").insert(visits.map((v) => ({ organization_id: ORG, contact_id: contactIds[v.n], lead_id: leadIds[v.n], property_id: v.prop, starts_at: iso(v.start), ends_at: iso(plus(v.start, 60)), status: v.status, created_at: iso(plus(v.start, -26 * 60)) }))), "appointments"); stats.visits = visits.length;

// ---- follow-ups
const fu = [];
const hoursFromNow = (h) => iso(new Date(NOW + h * 3600000));
fu.push({ n: 5, due: hoursFromNow(-30), status: "completed", reason: "Check if he wants other Miyapur options", completed: hoursFromNow(-29.9), message: null });
fu.push({ n: 6, due: hoursFromNow(20), status: "pending", reason: "Share more villa options under ₹50 L", message: null });
fu.push({ n: 4, due: hoursFromNow(-80), status: "failed", reason: "Ask about pet-friendly options", last_error: "WhatsApp only allows free-form text within 24h of the customer's last message", attempts: 1 });
fu.push({ n: 10, due: hoursFromNow(-120), status: "cancelled", reason: "Revisit with budget options", last_error: "stopped_by_staff" });
if (hasSeq) {
  const nurture = sequences["New lead nurture"], visit = sequences["Site visit follow-up"];
  const seqRows = (n, seq, steps, enrolledHoursAgo, statuses) => steps.forEach((s, i) => fu.push({ n, seq, step: i, due: hoursFromNow(-enrolledHoursAgo + s.delay_hours), status: statuses[i], message: s.message, reason: `Sequence: ${seq === nurture ? "New lead nurture" : "Site visit follow-up"} · step ${i + 1}`, last_error: statuses[i] === "cancelled" ? "customer_replied" : null }));
  const nSteps = [{ delay_hours: 24, message: "Hi {{name}}, thanks for your interest! Did you get a chance to look at the properties I shared? I can send more options that match your budget." }, { delay_hours: 72, message: "Hi {{name}}, a few new listings just came in that match what you're looking for. Want me to share them with photos?" }, { delay_hours: 168, message: "Hi {{name}}, I don't want to spam you — should I keep your search open, or would you like to pause for now? Just reply anytime." }];
  const vSteps = [{ delay_hours: 4, message: "Hi {{name}}, thanks for visiting today! How did you find the property? Happy to answer any questions." }, { delay_hours: 48, message: "Hi {{name}}, would you like me to arrange a second visit or share similar options before you decide?" }];
  seqRows(3, nurture, nSteps, 40, ["completed", "pending", "pending"]);
  seqRows(14, nurture, nSteps, 10, ["pending", "pending", "pending"]);
  seqRows(13, nurture, nSteps, 55, ["cancelled", "cancelled", "cancelled"]);
  seqRows(4, visit, vSteps, 46, ["completed", "completed"]);
  seqRows(7, visit, vSteps, 130, ["completed", "completed"]);
}
must(await sb.from("followups").insert(fu.map((f) => { const r = { organization_id: ORG, lead_id: leadIds[f.n], contact_id: contactIds[f.n], due_at: f.due, status: f.status, reason: f.reason, attempts: f.attempts ?? (f.status === "completed" ? 1 : 0), last_error: f.last_error ?? null, completed_at: f.status === "completed" ? (f.completed ?? f.due) : null, created_at: iso(new Date(NOW - 5 * 86400000)) }; if (hasSeq) { r.sequence_id = f.seq ?? null; r.step_index = f.step ?? null; r.message = f.message ?? null; } return r; })), "followups"); stats.followups = fu.length;

console.log("Demo data ready:", stats, hasTeam ? "(team + assignments included)" : "(run migration 20261120230000 then `node scripts/seed-demo.mjs --reset` to add team, sequences and assignments)");
