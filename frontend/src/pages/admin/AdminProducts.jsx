import React, { useEffect, useState } from "react";
import api, { CATEGORY_LABELS } from "@/lib/api";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ImageUploader, ColorEditor } from "@/components/AdminFields";

const EMPTY = { name: "", category: "beaute", brand: "Wezon", price: 0, old_price: "", stock: 0, description: "", featured: false, upsells: [], custom_upsells: [], images: [], colors: [], sizes: [], dimLabel: "Taille / Dimensions" };
const EMPTY_UP = { title: "", price: "", discount: "", description: "", stock: "", colors: [], images: [] };

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [newSize, setNewSize] = useState("");

  const load = () => api.get("/admin/products").then(({ data }) => setProducts(data));
  useEffect(() => { load(); }, []);

  const openNew = () => { setForm(EMPTY); setModal("new"); };
  const openEdit = (p) => {
    const colorOpt = (p.variants?.options || []).find((o) => o.type === "color");
    const sizeOpt = (p.variants?.options || []).find((o) => o.type !== "color");
    setForm({
      name: p.name, category: p.category, brand: p.brand, price: p.price,
      old_price: p.old_price || "", stock: p.stock, description: p.description || "",
      featured: !!p.featured, upsells: p.upsells || [], custom_upsells: p.custom_upsells || [],
      images: p.images || [],
      colors: colorOpt ? colorOpt.values.map((v) => ({ label: v.label, hex: v.hex || "#888" })) : [],
      sizes: sizeOpt ? sizeOpt.values.map((v) => v.label) : [],
      dimLabel: sizeOpt?.name || "Taille / Dimensions",
    });
    setModal(p.slug);
  };

  const addSize = () => { const v = newSize.trim(); if (!v || form.sizes.includes(v)) return; setForm((f) => ({ ...f, sizes: [...f.sizes, v] })); setNewSize(""); };
  const removeSize = (s) => setForm((f) => ({ ...f, sizes: f.sizes.filter((x) => x !== s) }));
  const toggleUpsell = (slug) => setForm((f) => ({ ...f, upsells: f.upsells.includes(slug) ? f.upsells.filter((s) => s !== slug) : [...f.upsells, slug] }));

  const addCustomUpsell = () => setForm((f) => ({ ...f, custom_upsells: [...f.custom_upsells, { ...EMPTY_UP }] }));
  const updUpsell = (i, patch) => setForm((f) => ({ ...f, custom_upsells: f.custom_upsells.map((u, idx) => idx === i ? { ...u, ...patch } : u) }));
  const delUpsell = (i) => setForm((f) => ({ ...f, custom_upsells: f.custom_upsells.filter((_, idx) => idx !== i) }));

  const buildVariants = () => {
    const { colors, sizes } = form;
    if (!colors.length && !sizes.length) return { options: [], combinations: [] };
    const options = [];
    if (colors.length) options.push({ name: "Couleur", type: "color", values: colors.map((c) => ({ label: c.label, hex: c.hex })) });
    if (sizes.length) options.push({ name: form.dimLabel || "Taille", type: "size", values: sizes.map((s) => ({ label: s })) });
    const cList = colors.length ? colors : [{ label: null }];
    const sList = sizes.length ? sizes : [null];
    const cells = cList.length * sList.length;
    const per = cells ? Math.floor((Number(form.stock) || 0) / cells) : Number(form.stock) || 0;
    const combos = [];
    cList.forEach((c, ci) => sList.forEach((s, si) => {
      combos.push({ sku: `${(form.name || "P").slice(0, 2).toUpperCase()}-${ci}${si}`, color: c.label, size: s, price: Number(form.price) || 0, stock: per, image: form.images[ci % Math.max(form.images.length, 1)] || form.images[0] });
    }));
    return { options, combinations: combos };
  };

  const save = async (e) => {
    e.preventDefault();
    if (form.images.length === 0) { toast.error("Ajoutez au moins une image produit"); return; }
    const custom_upsells = form.custom_upsells.map((u) => ({
      title: u.title, price: Number(u.price) || 0, discount: Number(u.discount) || 0,
      description: u.description || "", stock: Number(u.stock) || 0, colors: u.colors || [], images: u.images || [],
    }));
    const payload = {
      name: form.name, category: form.category, brand: form.brand,
      price: Number(form.price), old_price: form.old_price ? Number(form.old_price) : null,
      images: form.images, stock: Number(form.stock), description: form.description,
      featured: !!form.featured, variants: buildVariants(), upsells: form.upsells || [],
      custom_upsells, composition: "", size_guide: "", shipping_info: "",
    };
    try {
      if (modal === "new") await api.post("/admin/products", payload);
      else await api.put(`/admin/products/${modal}`, payload);
      toast.success("Produit enregistré"); setModal(null); load();
    } catch { toast.error("Erreur d'enregistrement"); }
  };

  const del = async (slug) => { if (!window.confirm("Supprimer ce produit ?")) return; await api.delete(`/admin/products/${slug}`); toast.success("Produit supprimé"); load(); };

  return (
    <div>
      <div className="section-head"><div><span className="eyebrow">Catalogue</span><h2>Produits ({products.length})</h2></div>
        <button className="btn btn-gold" onClick={openNew} data-testid="new-product"><Plus size={16} /> Nouveau produit</button>
      </div>

      <div className="table-wrap">
        <table className="wtable">
          <thead><tr><th>Produit</th><th>Catégorie</th><th>Prix</th><th>Stock</th><th>Vendus</th><th>Actions</th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.slug} data-testid={`admin-product-${p.slug}`}>
                <td><div style={{ display: "flex", gap: 10, alignItems: "center" }}><img src={p.images[0]} alt="" style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover" }} />{p.name}</div></td>
                <td>{CATEGORY_LABELS[p.category]}</td>
                <td style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>{p.price.toFixed(2)} €</td>
                <td>{p.stock}</td><td>{p.sold}</td>
                <td><div style={{ display: "flex", gap: 8 }}>
                  <button className="pcard-icon" onClick={() => openEdit(p)} data-testid={`edit-${p.slug}`}><Pencil size={14} /></button>
                  <button className="pcard-icon" onClick={() => del(p.slug)} data-testid={`del-${p.slug}`}><Trash2 size={14} /></button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="overlay open" style={{ display: "grid", placeItems: "center", zIndex: 500, padding: 20, overflowY: "auto" }} onClick={() => setModal(null)}>
          <form className="card" style={{ maxWidth: 680, width: "100%", margin: "auto" }} onClick={(e) => e.stopPropagation()} onSubmit={save} data-testid="product-modal">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}><h3>{modal === "new" ? "Nouveau produit" : "Modifier le produit"}</h3><button type="button" className="close-btn" onClick={() => setModal(null)}><X size={16} /></button></div>

            <div className="form-row"><div className="field"><label>Nom</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="pf-name" /></div><div className="field"><label>Marque</label><input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div></div>
            <div className="form-row"><div className="field"><label>Catégorie</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{Object.entries(CATEGORY_LABELS).map(([s, n]) => <option key={s} value={s}>{n}</option>)}</select></div><div className="field"><label>Stock total</label><input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></div></div>
            <div className="form-row"><div className="field"><label>Prix (€)</label><input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required data-testid="pf-price" /></div><div className="field"><label>Ancien prix (€)</label><input type="number" step="0.01" value={form.old_price} onChange={(e) => setForm({ ...form, old_price: e.target.value })} /></div></div>

            <div className="field" style={{ marginBottom: 16 }}>
              <label>Images du produit — importez autant que nécessaire</label>
              <ImageUploader images={form.images} onChange={(imgs) => setForm({ ...form, images: imgs })} max={10} testid="image-upload" hint="Cliquez ou glissez vos images ici (JPG/PNG, plusieurs à la fois)" />
            </div>

            <div className="field" style={{ marginBottom: 16 }}><label>Couleurs disponibles</label><ColorEditor colors={form.colors} onChange={(c) => setForm({ ...form, colors: c })} testid="color" /></div>

            <div className="field" style={{ marginBottom: 16 }}>
              <label>Tailles / Dimensions</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                {form.sizes.map((s) => <span key={s} className="chip" data-testid={`size-chip-${s}`}>{s}<button type="button" onClick={() => removeSize(s)}>×</button></span>)}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input style={{ flex: 1, background: "var(--noir-3)", border: "1px solid var(--line-strong)", borderRadius: 6, padding: "9px 12px", color: "var(--blanc)" }} placeholder="Ex: S, M, L ou 30ml, 50cm…" value={newSize} onChange={(e) => setNewSize(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSize(); } }} data-testid="size-input" />
                <button type="button" className="btn btn-outline" onClick={addSize} data-testid="add-size">Ajouter</button>
              </div>
            </div>

            <div className="field" style={{ marginBottom: 16 }}><label>Description</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <label className="facet-opt" style={{ marginBottom: 16 }}><input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} /> Mettre en avant (page d'accueil)</label>

            {/* CUSTOM UPSELLS */}
            <div className="field" style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <label style={{ margin: 0 }}>Upsells personnalisés — « Fréquemment achetés ensemble »</label>
                <button type="button" className="btn btn-outline" style={{ padding: "8px 12px" }} onClick={addCustomUpsell} data-testid="add-custom-upsell"><Plus size={14} /> Ajouter</button>
              </div>
              {form.custom_upsells.map((u, i) => (
                <div key={i} style={{ border: "1px solid var(--line-strong)", borderRadius: 10, padding: 14, marginBottom: 12 }} data-testid={`custom-upsell-${i}`}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}><strong style={{ fontSize: 12, color: "var(--or-dim)", fontFamily: "var(--font-mono)" }}>UPSELL #{i + 1}</strong><button type="button" className="pcard-icon" onClick={() => delUpsell(i)} data-testid={`del-custom-upsell-${i}`}><Trash2 size={13} /></button></div>
                  <div className="form-row"><div className="field"><label>Titre</label><input value={u.title} onChange={(e) => updUpsell(i, { title: e.target.value })} data-testid={`cu-title-${i}`} /></div><div className="field"><label>Prix (€)</label><input type="number" step="0.01" value={u.price} onChange={(e) => updUpsell(i, { price: e.target.value })} data-testid={`cu-price-${i}`} /></div></div>
                  <div className="form-row"><div className="field"><label>Remise (%)</label><input type="number" value={u.discount} onChange={(e) => updUpsell(i, { discount: e.target.value })} data-testid={`cu-discount-${i}`} /></div><div className="field"><label>Stock</label><input type="number" value={u.stock} onChange={(e) => updUpsell(i, { stock: e.target.value })} data-testid={`cu-stock-${i}`} /></div></div>
                  <div className="field" style={{ marginBottom: 12 }}><label>Courte description</label><textarea rows={2} value={u.description} onChange={(e) => updUpsell(i, { description: e.target.value })} data-testid={`cu-desc-${i}`} /></div>
                  <div className="field" style={{ marginBottom: 12 }}><label>Couleurs composées</label><ColorEditor colors={u.colors} onChange={(c) => updUpsell(i, { colors: c })} testid={`cu-color-${i}`} /></div>
                  <div className="field"><label>Images (4–5)</label><ImageUploader images={u.images} onChange={(imgs) => updUpsell(i, { images: imgs })} max={5} testid={`cu-img-${i}`} hint="Importez 4 à 5 images" /></div>
                </div>
              ))}
            </div>

            {/* LINKED UPSELLS */}
            <div className="field" style={{ marginBottom: 16 }}>
              <label>Lier des produits existants (titre + prix)</label>
              <div style={{ maxHeight: 180, overflowY: "auto", border: "1px solid var(--line-strong)", borderRadius: 8, padding: 10 }} data-testid="upsell-list">
                {products.filter((x) => x.slug !== modal).map((x) => (
                  <label key={x.slug} className="facet-opt" style={{ padding: "5px 0" }}>
                    <input type="checkbox" checked={form.upsells.includes(x.slug)} onChange={() => toggleUpsell(x.slug)} data-testid={`upsell-${x.slug}`} />
                    <img src={x.images[0]} alt="" style={{ width: 30, height: 30, borderRadius: 4, objectFit: "cover" }} />
                    <span style={{ flex: 1 }}>{x.name}</span>
                    <span style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)", fontSize: 12 }}>{x.price.toFixed(2)} €</span>
                  </label>
                ))}
              </div>
            </div>

            <button className="btn btn-gold btn-block" type="submit" data-testid="pf-save">Enregistrer</button>
          </form>
        </div>
      )}
    </div>
  );
}
