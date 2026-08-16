import React, { useEffect, useState } from "react";
import api, { CATEGORY_LABELS } from "@/lib/api";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";

const EMPTY = { name: "", category: "beaute", brand: "Wezon", price: 0, old_price: "", images: "", stock: 0, description: "", featured: false, upsells: [] };

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = () => api.get("/admin/products").then(({ data }) => setProducts(data));
  useEffect(() => { load(); }, []);

  const openNew = () => { setForm(EMPTY); setModal("new"); };
  const openEdit = (p) => {
    setForm({ ...p, old_price: p.old_price || "", images: (p.images || []).join(", "), upsells: p.upsells || [] });
    setModal(p.slug);
  };

  const toggleUpsell = (slug) =>
    setForm((f) => ({ ...f, upsells: f.upsells.includes(slug) ? f.upsells.filter((s) => s !== slug) : [...f.upsells, slug] }));

  const save = async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name, category: form.category, brand: form.brand,
      price: Number(form.price), old_price: form.old_price ? Number(form.old_price) : null,
      images: form.images.split(",").map((s) => s.trim()).filter(Boolean),
      stock: Number(form.stock), description: form.description,
      featured: !!form.featured, variants: form.variants || null, upsells: form.upsells || [],
      composition: form.composition || "", size_guide: form.size_guide || "", shipping_info: form.shipping_info || "",
    };
    try {
      if (modal === "new") await api.post("/admin/products", payload);
      else await api.put(`/admin/products/${modal}`, payload);
      toast.success("Produit enregistré");
      setModal(null); load();
    } catch { toast.error("Erreur d'enregistrement"); }
  };

  const del = async (slug) => {
    if (!window.confirm("Supprimer ce produit ?")) return;
    await api.delete(`/admin/products/${slug}`);
    toast.success("Produit supprimé"); load();
  };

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
          <form className="card" style={{ maxWidth: 620, width: "100%", margin: "auto" }} onClick={(e) => e.stopPropagation()} onSubmit={save} data-testid="product-modal">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}><h3>{modal === "new" ? "Nouveau produit" : "Modifier le produit"}</h3><button type="button" className="close-btn" onClick={() => setModal(null)}><X size={16} /></button></div>
            <div className="form-row"><div className="field"><label>Nom</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="pf-name" /></div><div className="field"><label>Marque</label><input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div></div>
            <div className="form-row"><div className="field"><label>Catégorie</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{Object.entries(CATEGORY_LABELS).map(([s, n]) => <option key={s} value={s}>{n}</option>)}</select></div><div className="field"><label>Stock</label><input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></div></div>
            <div className="form-row"><div className="field"><label>Prix (€)</label><input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required data-testid="pf-price" /></div><div className="field"><label>Ancien prix (€)</label><input type="number" step="0.01" value={form.old_price} onChange={(e) => setForm({ ...form, old_price: e.target.value })} /></div></div>
            <div className="field" style={{ marginBottom: 16 }}><label>Images (URLs séparées par des virgules)</label><textarea rows={2} value={form.images} onChange={(e) => setForm({ ...form, images: e.target.value })} /></div>
            <div className="field" style={{ marginBottom: 16 }}><label>Description</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <label className="facet-opt" style={{ marginBottom: 16 }}><input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} /> Mettre en avant (page d'accueil)</label>
            <div className="field" style={{ marginBottom: 16 }}>
              <label>Produits upsell — « Fréquemment achetés ensemble »</label>
              <div style={{ maxHeight: 160, overflowY: "auto", border: "1px solid var(--line-strong)", borderRadius: 8, padding: 10 }} data-testid="upsell-list">
                {products.filter((x) => x.slug !== modal).map((x) => (
                  <label key={x.slug} className="facet-opt" style={{ padding: "4px 0" }}>
                    <input type="checkbox" checked={form.upsells.includes(x.slug)} onChange={() => toggleUpsell(x.slug)} data-testid={`upsell-${x.slug}`} />
                    <img src={x.images[0]} alt="" style={{ width: 26, height: 26, borderRadius: 4, objectFit: "cover" }} /> {x.name}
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
