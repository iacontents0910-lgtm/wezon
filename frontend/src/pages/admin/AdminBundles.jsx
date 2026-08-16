import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { Plus, Pencil, Trash2, X, Package } from "lucide-react";
import { toast } from "sonner";
import { ImageUploader, ColorEditor } from "@/components/AdminFields";

const EMPTY = { name: "", description: "", product_slugs: [], discount_pct: 15, active: true, images: [], colors: [], custom_price: "", stock: 0 };

export default function AdminBundles() {
  const [bundles, setBundles] = useState([]);
  const [products, setProducts] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = () => {
    api.get("/admin/bundles").then(({ data }) => setBundles(data));
    api.get("/admin/products").then(({ data }) => setProducts(data));
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setForm(EMPTY); setModal("new"); };
  const openEdit = (b) => { setForm({ name: b.name, description: b.description, product_slugs: b.product_slugs, discount_pct: b.discount_pct, active: b.active, images: b.images || [], colors: b.colors || [], custom_price: b.custom_price || "", stock: b.stock || 0 }); setModal(b.slug); };
  const toggle = (slug) => setForm((f) => ({ ...f, product_slugs: f.product_slugs.includes(slug) ? f.product_slugs.filter((s) => s !== slug) : [...f.product_slugs, slug] }));

  const save = async (e) => {
    e.preventDefault();
    if (form.product_slugs.length < 2) { toast.error("Sélectionnez au moins 2 produits"); return; }
    const payload = { ...form, discount_pct: Number(form.discount_pct), stock: Number(form.stock) || 0, custom_price: form.custom_price ? Number(form.custom_price) : null };
    try {
      if (modal === "new") await api.post("/admin/bundles", payload);
      else await api.put(`/admin/bundles/${modal}`, payload);
      toast.success("Pack enregistré"); setModal(null); load();
    } catch { toast.error("Erreur d'enregistrement"); }
  };
  const del = async (slug) => { if (!window.confirm("Supprimer ce pack ?")) return; await api.delete(`/admin/bundles/${slug}`); toast.success("Pack supprimé"); load(); };

  return (
    <div>
      <div className="section-head"><div><span className="eyebrow">Sourcing</span><h2>Packs & Bundles ({bundles.length})</h2></div>
        <button className="btn btn-gold" onClick={openNew} data-testid="new-bundle"><Plus size={16} /> Nouveau pack</button>
      </div>

      <div className="bundle-grid">
        {bundles.map((b) => (
          <div className="bundle-card" key={b.slug} data-testid={`admin-bundle-${b.slug}`}>
            <div className="bundle-imgs">
              {b.products.slice(0, 3).map((p, i) => <img key={i} src={p.images[0]} alt="" style={{ zIndex: 3 - i }} />)}
              <span className="bundle-count">{b.products.length} produits</span>
            </div>
            <div className="bundle-body">
              <h3>{b.name}</h3><p>{b.description}</p>
              <div className="bundle-prices"><span className="now">{b.price.toFixed(2)} €</span><span className="old">{b.full_price.toFixed(2)} €</span><span className="save">-{b.discount_pct}%</span></div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-outline" style={{ flex: 1, padding: 10 }} onClick={() => openEdit(b)} data-testid={`edit-bundle-${b.slug}`}><Pencil size={14} /> Modifier</button>
                <button className="pcard-icon" onClick={() => del(b.slug)} data-testid={`del-bundle-${b.slug}`}><Trash2 size={14} /></button>
              </div>
            </div>
          </div>
        ))}
        {bundles.length === 0 && <p style={{ color: "var(--pierre)" }}>Aucun pack. Créez votre premier bundle.</p>}
      </div>

      {modal && (
        <div className="overlay open" style={{ display: "grid", placeItems: "center", zIndex: 500, padding: 20, overflowY: "auto" }} onClick={() => setModal(null)}>
          <form className="card" style={{ maxWidth: 560, width: "100%", margin: "auto" }} onClick={(e) => e.stopPropagation()} onSubmit={save} data-testid="bundle-modal">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}><h3><Package size={18} style={{ display: "inline", marginRight: 8 }} />{modal === "new" ? "Nouveau pack" : "Modifier le pack"}</h3><button type="button" className="close-btn" onClick={() => setModal(null)}><X size={16} /></button></div>
            <div className="field" style={{ marginBottom: 16 }}><label>Nom du pack</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="bf-name" /></div>
            <div className="field" style={{ marginBottom: 16 }}><label>Description</label><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="form-row"><div className="field"><label>Remise (%)</label><input type="number" value={form.discount_pct} onChange={(e) => setForm({ ...form, discount_pct: e.target.value })} data-testid="bf-discount" /></div><div className="field"><label>Statut</label><select value={form.active ? "1" : "0"} onChange={(e) => setForm({ ...form, active: e.target.value === "1" })}><option value="1">Actif</option><option value="0">Masqué</option></select></div></div>
            <div className="form-row"><div className="field"><label>Prix personnalisé (€) — laisser vide pour calcul auto</label><input type="number" step="0.01" value={form.custom_price} onChange={(e) => setForm({ ...form, custom_price: e.target.value })} data-testid="bf-price" /></div><div className="field"><label>Stock du pack</label><input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} data-testid="bf-stock" /></div></div>
            <div className="field" style={{ marginBottom: 16 }}><label>Couleurs composées</label><ColorEditor colors={form.colors} onChange={(c) => setForm({ ...form, colors: c })} testid="bf-color" /></div>
            <div className="field" style={{ marginBottom: 16 }}><label>Images du pack (4–5)</label><ImageUploader images={form.images} onChange={(imgs) => setForm({ ...form, images: imgs })} max={5} testid="bf-img" hint="Importez 4 à 5 images du pack" /></div>
            <div className="field" style={{ marginBottom: 16 }}>
              <label>Produits du pack ({form.product_slugs.length} sélectionné(s))</label>
              <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--line-strong)", borderRadius: 8, padding: 10 }} data-testid="bundle-products">
                {products.map((x) => (
                  <label key={x.slug} className="facet-opt" style={{ padding: "4px 0" }}>
                    <input type="checkbox" checked={form.product_slugs.includes(x.slug)} onChange={() => toggle(x.slug)} data-testid={`bp-${x.slug}`} />
                    <img src={x.images[0]} alt="" style={{ width: 26, height: 26, borderRadius: 4, objectFit: "cover" }} /> {x.name} <span style={{ marginLeft: "auto", color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>{x.price.toFixed(2)} €</span>
                  </label>
                ))}
              </div>
            </div>
            <button className="btn btn-gold btn-block" type="submit" data-testid="bf-save">Enregistrer le pack</button>
          </form>
        </div>
      )}
    </div>
  );
}
