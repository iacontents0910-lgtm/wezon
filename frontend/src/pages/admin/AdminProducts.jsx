import React, { useEffect, useState, useRef } from "react";
import api, { CATEGORY_LABELS } from "@/lib/api";
import { Plus, Pencil, Trash2, X, Upload, ImagePlus } from "lucide-react";
import { toast } from "sonner";

const EMPTY = { name: "", category: "beaute", brand: "Wezon", price: 0, old_price: "", stock: 0, description: "", featured: false, upsells: [], images: [], colors: [], sizes: [], dimLabel: "Taille / Dimensions" };
const PRESET_COLORS = [{ label: "Or", hex: "#c9a24b" }, { label: "Bordeaux", hex: "#6e1423" }, { label: "Noir", hex: "#1c191e" }, { label: "Ivoire", hex: "#e8e0d0" }, { label: "Blanc", hex: "#f4efe4" }, { label: "Bleu", hex: "#3f6a7a" }];

function compressImage(file, maxDim = 1000) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxDim) { height = Math.round(height * maxDim / width); width = maxDim; }
        else if (height > maxDim) { width = Math.round(width * maxDim / height); height = maxDim; }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [newColor, setNewColor] = useState({ label: "", hex: "#c9a24b" });
  const [newSize, setNewSize] = useState("");
  const fileRef = useRef(null);

  const load = () => api.get("/admin/products").then(({ data }) => setProducts(data));
  useEffect(() => { load(); }, []);

  const openNew = () => { setForm(EMPTY); setModal("new"); };
  const openEdit = (p) => {
    const colorOpt = (p.variants?.options || []).find((o) => o.type === "color");
    const sizeOpt = (p.variants?.options || []).find((o) => o.type !== "color");
    setForm({
      name: p.name, category: p.category, brand: p.brand, price: p.price,
      old_price: p.old_price || "", stock: p.stock, description: p.description || "",
      featured: !!p.featured, upsells: p.upsells || [], images: p.images || [],
      colors: colorOpt ? colorOpt.values.map((v) => ({ label: v.label, hex: v.hex || "#888" })) : [],
      sizes: sizeOpt ? sizeOpt.values.map((v) => v.label) : [],
      dimLabel: sizeOpt?.name || "Taille / Dimensions",
    });
    setModal(p.slug);
  };

  const onFiles = async (files) => {
    const arr = Array.from(files).slice(0, 10);
    const compressed = await Promise.all(arr.map((f) => compressImage(f)));
    setForm((f) => ({ ...f, images: [...f.images, ...compressed] }));
  };
  const removeImage = (i) => setForm((f) => ({ ...f, images: f.images.filter((_, idx) => idx !== i) }));

  const addColor = () => {
    if (!newColor.label.trim()) return;
    setForm((f) => ({ ...f, colors: [...f.colors, { ...newColor }] }));
    setNewColor({ label: "", hex: "#c9a24b" });
  };
  const removeColor = (i) => setForm((f) => ({ ...f, colors: f.colors.filter((_, idx) => idx !== i) }));
  const addSize = () => {
    const v = newSize.trim();
    if (!v || form.sizes.includes(v)) return;
    setForm((f) => ({ ...f, sizes: [...f.sizes, v] })); setNewSize("");
  };
  const removeSize = (s) => setForm((f) => ({ ...f, sizes: f.sizes.filter((x) => x !== s) }));
  const toggleUpsell = (slug) =>
    setForm((f) => ({ ...f, upsells: f.upsells.includes(slug) ? f.upsells.filter((s) => s !== slug) : [...f.upsells, slug] }));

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
    const payload = {
      name: form.name, category: form.category, brand: form.brand,
      price: Number(form.price), old_price: form.old_price ? Number(form.old_price) : null,
      images: form.images, stock: Number(form.stock), description: form.description,
      featured: !!form.featured, variants: buildVariants(), upsells: form.upsells || [],
      composition: "", size_guide: "", shipping_info: "",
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
          <form className="card" style={{ maxWidth: 660, width: "100%", margin: "auto" }} onClick={(e) => e.stopPropagation()} onSubmit={save} data-testid="product-modal">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}><h3>{modal === "new" ? "Nouveau produit" : "Modifier le produit"}</h3><button type="button" className="close-btn" onClick={() => setModal(null)}><X size={16} /></button></div>

            <div className="form-row"><div className="field"><label>Nom</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="pf-name" /></div><div className="field"><label>Marque</label><input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div></div>
            <div className="form-row"><div className="field"><label>Catégorie</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{Object.entries(CATEGORY_LABELS).map(([s, n]) => <option key={s} value={s}>{n}</option>)}</select></div><div className="field"><label>Stock total</label><input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></div></div>
            <div className="form-row"><div className="field"><label>Prix (€)</label><input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required data-testid="pf-price" /></div><div className="field"><label>Ancien prix (€)</label><input type="number" step="0.01" value={form.old_price} onChange={(e) => setForm({ ...form, old_price: e.target.value })} /></div></div>

            {/* IMAGES UPLOAD */}
            <div className="field" style={{ marginBottom: 16 }}>
              <label>Images du produit — importez autant que nécessaire</label>
              <div className="upload-zone" onClick={() => fileRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }} data-testid="image-upload-zone">
                <Upload size={22} /><span>Cliquez ou glissez vos images ici (JPG/PNG, plusieurs à la fois)</span>
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} data-testid="image-file-input" />
              </div>
              {form.images.length > 0 && (
                <div className="img-thumbs" data-testid="image-thumbs">
                  {form.images.map((src, i) => (
                    <div className="img-thumb" key={i}>
                      <img src={src} alt="" />
                      <button type="button" onClick={() => removeImage(i)} data-testid={`remove-image-${i}`}>×</button>
                      {i === 0 && <span className="cover-tag">Principale</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* COLORS */}
            <div className="field" style={{ marginBottom: 16 }}>
              <label>Couleurs disponibles</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                {form.colors.map((c, i) => (
                  <span key={i} className="chip" data-testid={`color-chip-${c.label}`}><span className="chip-dot" style={{ background: c.hex }} />{c.label}<button type="button" onClick={() => removeColor(i)}>×</button></span>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                {PRESET_COLORS.map((c) => <button type="button" key={c.label} className="preset-color" style={{ background: c.hex }} title={c.label} onClick={() => setForm((f) => f.colors.find((x) => x.label === c.label) ? f : { ...f, colors: [...f.colors, c] })} />)}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input style={{ flex: 1, background: "var(--noir-3)", border: "1px solid var(--line-strong)", borderRadius: 6, padding: "9px 12px", color: "var(--blanc)" }} placeholder="Nom couleur (ex: Rouge)" value={newColor.label} onChange={(e) => setNewColor({ ...newColor, label: e.target.value })} data-testid="color-label-input" />
                <input type="color" value={newColor.hex} onChange={(e) => setNewColor({ ...newColor, hex: e.target.value })} style={{ width: 44, height: 40, border: "none", background: "none" }} data-testid="color-hex-input" />
                <button type="button" className="btn btn-outline" onClick={addColor} data-testid="add-color">Ajouter</button>
              </div>
            </div>

            {/* SIZES / DIMENSIONS */}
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

            {/* UPSELLS with title + price + image */}
            <div className="field" style={{ marginBottom: 16 }}>
              <label>Produits upsell — « Fréquemment achetés ensemble » (titre + prix)</label>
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
