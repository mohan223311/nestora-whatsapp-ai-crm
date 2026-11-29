"use client";

import { BedDouble, Building2, MapPin, Maximize2, Pencil, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Async, ConfirmDialog, Empty, ExportButton, Field, Json, Modal, PageHeader, Run, Skeleton, label, money, useView } from "./ui";

const TYPES = ["apartment", "villa", "plot", "commercial", "office", "other"];

function PropertyForm({ initial, onSubmit, submitLabel, onCancel, onDelete }: { initial?: Json; onSubmit: (v: Json) => void; submitLabel: string; onCancel: () => void; onDelete?: () => void }) {
  const [form, setForm] = useState<Json>(initial ?? { property_type: "apartment", listing_type: "sale" });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit({ title: form.title, propertyType: form.property_type, listingType: form.listing_type, price: Number(form.price), city: form.city, locality: form.locality ?? "", bedrooms: form.bedrooms !== "" && form.bedrooms != null ? Number(form.bedrooms) : null, imageUrl: form.image_url ?? "" }); }}>
      <div className="sm:col-span-2"><Field label="Title"><input required className="input" value={form.title ?? ""} onChange={(e) => set("title", e.target.value)} placeholder="3BHK Apartment, Kondapur" /></Field></div>
      <Field label="Type"><select className="input" value={form.property_type} onChange={(e) => set("property_type", e.target.value)}>{TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></Field>
      <Field label="Listing"><select className="input" value={form.listing_type ?? "sale"} onChange={(e) => set("listing_type", e.target.value)}><option value="sale">For sale</option><option value="rent">For rent (monthly)</option></select></Field>
      <Field label="Price (₹)"><input required type="number" min="0" className="input" value={form.price ?? ""} onChange={(e) => set("price", e.target.value)} /></Field>
      <Field label="Bedrooms"><input type="number" min="0" max="20" className="input" value={form.bedrooms ?? ""} onChange={(e) => set("bedrooms", e.target.value)} /></Field>
      <Field label="City"><input required className="input" value={form.city ?? ""} onChange={(e) => set("city", e.target.value)} /></Field>
      <Field label="Locality"><input className="input" value={form.locality ?? ""} onChange={(e) => set("locality", e.target.value)} /></Field>
      <div className="sm:col-span-2"><Field label="Image URL (https)"><input type="url" className="input" value={form.image_url ?? ""} onChange={(e) => set("image_url", e.target.value)} placeholder="https://…" /></Field></div>
      {form.image_url && /^https:\/\//.test(form.image_url) && <img src={form.image_url} alt="Preview" className="h-40 w-full rounded-xl object-cover sm:col-span-2" />}
      <div className="flex justify-end gap-2 sm:col-span-2">{onDelete && <button type="button" className="btn btn-danger mr-auto" onClick={onDelete}>Delete property</button>}<button type="button" className="btn" onClick={onCancel}>Cancel</button><button className="btn btn-primary" type="submit">{submitLabel}</button></div>
    </form>
  );
}

export function Properties({ run }: { run: Run }) {
  const { data, error, loading, reload } = useView<Json[]>("properties");
  const [modal, setModal] = useState<Json | "new" | null>(null);
  const [q, setQ] = useState("");
  const [delP, setDelP] = useState<Json | null>(null);
  const [type, setType] = useState("all");
  const [listing, setListing] = useState("all");
  const [status, setStatus] = useState("all");
  const shown = (data ?? []).filter((p) => (type === "all" || p.property_type === type) && (listing === "all" || (p.listing_type ?? "sale") === listing) && (status === "all" || p.status === status) && (!q || `${p.title} ${p.city} ${p.locality ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const available = (data ?? []).filter((p) => p.status === "available").length;
  return (
    <>
      <PageHeader title="Properties" subtitle={data ? `${data.length} listings · ${available} available — the AI only recommends available ones` : "Your inventory"} actions={<><ExportButton type="properties" /><button className="btn btn-primary" onClick={() => setModal("new")}><Plus size={16} />Add property</button></>} />
      {modal && <Modal title={modal === "new" ? "Add property" : "Edit property"} onClose={() => setModal(null)} wide>
        <PropertyForm onDelete={modal === "new" ? undefined : () => setDelP(modal as Json)} initial={modal === "new" ? undefined : modal} submitLabel={modal === "new" ? "Save property" : "Save changes"} onCancel={() => setModal(null)}
          onSubmit={(v) => run(modal === "new" ? { action: "create_property", ...v } : { action: "update_property", propertyId: (modal as Json).id, ...v }, () => { setModal(null); reload(); })} />
      </Modal>}
      {delP && <ConfirmDialog title="Delete this property?" message={`“${delP.title}” is removed permanently. Past visits keep their history but lose the link to this listing.`} onClose={() => setDelP(null)} onConfirm={() => run({ action: "delete_property", propertyId: delP.id }, () => { setDelP(null); setModal(null); reload(); })} />}
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" /><input className="input !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, city, locality…" /></div>
        <select className="input !w-auto" value={type} onChange={(e) => setType(e.target.value)}><option value="all">All types</option>{TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>
        <select className="input !w-auto" value={listing} onChange={(e) => setListing(e.target.value)}><option value="all">Sale &amp; rent</option><option value="sale">For sale</option><option value="rent">For rent</option></select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">Any status</option>{["available", "reserved", "sold", "rented", "inactive"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
      </div>
      <Async loading={loading && !data} error={error} retry={reload} skeleton={<div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 340 }} />)}</div>}>
        {data && data.length === 0 ? <Empty icon={<Building2 size={24} />} title="No properties yet" hint="Add your first listing — the AI assistant will start recommending it with photos." action={<button className="btn btn-primary" onClick={() => setModal("new")}><Plus size={16} />Add property</button>} /> :
          shown.length === 0 ? <Empty icon={<Search size={24} />} title="No properties match" hint="Try clearing a filter or search term." /> : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((p) => (
                <article key={p.id} className="card hover-lift group overflow-hidden" style={{ opacity: p.status === "inactive" ? 0.65 : 1 }}>
                  <div className="relative h-48 overflow-hidden bg-surface3">
                    {p.image_url ? <img src={p.image_url} alt={p.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <div className="grid h-full place-items-center text-faint"><Building2 size={40} /></div>}
                    <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3"><span className="pill pill-glass"><i className="dot" style={{ color: p.listing_type === "rent" ? "var(--info)" : "#a99bff" }} />{p.listing_type === "rent" ? "For rent" : "For sale"}</span><span className="pill pill-glass"><i className="dot" style={{ color: p.status === "available" ? "#34d399" : p.status === "reserved" ? "#fbbf24" : p.status === "inactive" ? "#9aa1bb" : "#fb7185" }} />{label(p.status)}</span></div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10"><span className="text-xl font-bold text-white">{money(p.price)}</span>{p.listing_type === "rent" && <span className="ml-1 text-sm text-white/80">/ month</span>}</div>
                  </div>
                  <div className="p-4">
                    <strong className="block truncate text-[15px]">{p.title}</strong>
                    <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted"><MapPin size={13} />{[p.locality, p.city].filter(Boolean).join(", ")}</p>
                    <div className="mt-3 flex flex-wrap gap-3 text-[13px] text-fg2">
                      <span className="flex items-center gap-1.5"><Building2 size={14} className="text-muted" />{label(p.property_type)}</span>
                      {p.bedrooms ? <span className="flex items-center gap-1.5"><BedDouble size={14} className="text-muted" />{p.bedrooms} BHK</span> : null}
                      {p.area_value ? <span className="flex items-center gap-1.5"><Maximize2 size={13} className="text-muted" />{p.area_value} {p.area_unit}</span> : null}
                    </div>
                    <div className="mt-4 flex gap-2">
                      <select className="input input-sm flex-1" value={p.status} onChange={(e) => run({ action: "set_property_status", propertyId: p.id, status: e.target.value }, reload)} aria-label="Status">{["available", "reserved", "sold", "rented", "inactive"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
                      <button className="btn btn-sm" onClick={() => setModal(p)}><Pencil size={13} />Edit</button>
                    </div>
                  </div>
                </article>))}
            </div>)}
      </Async>
    </>
  );
}
