import React, { useRef, useState } from "react";
import { Upload } from "lucide-react";

const PRESET_COLORS = [
  { label: "Or", hex: "#c9a24b" }, { label: "Bordeaux", hex: "#6e1423" },
  { label: "Noir", hex: "#1c191e" }, { label: "Ivoire", hex: "#e8e0d0" },
  { label: "Blanc", hex: "#f4efe4" }, { label: "Bleu", hex: "#3f6a7a" },
];

export function compressImage(file, maxDim = 1000) {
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

export function ImageUploader({ images, onChange, max = 10, testid = "uploader", hint }) {
  const ref = useRef(null);
  const onFiles = async (files) => {
    const arr = Array.from(files).slice(0, max - images.length);
    const compressed = await Promise.all(arr.map((f) => compressImage(f)));
    onChange([...images, ...compressed]);
  };
  const remove = (i) => onChange(images.filter((_, idx) => idx !== i));
  return (
    <div>
      <div className="upload-zone" onClick={() => ref.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }} data-testid={`${testid}-zone`}>
        <Upload size={20} /><span>{hint || `Cliquez ou glissez vos images (jusqu'à ${max})`}</span>
        <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} data-testid={`${testid}-input`} />
      </div>
      {images.length > 0 && (
        <div className="img-thumbs" data-testid={`${testid}-thumbs`}>
          {images.map((src, i) => (
            <div className="img-thumb" key={i}>
              <img src={src} alt="" />
              <button type="button" onClick={() => remove(i)}>×</button>
              {i === 0 && <span className="cover-tag">Principale</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ColorEditor({ colors, onChange, testid = "colors" }) {
  const [nc, setNc] = useState({ label: "", hex: "#c9a24b" });
  const add = () => { if (!nc.label.trim()) return; onChange([...colors, { ...nc }]); setNc({ label: "", hex: "#c9a24b" }); };
  const remove = (i) => onChange(colors.filter((_, idx) => idx !== i));
  const addPreset = (c) => { if (!colors.find((x) => x.label === c.label)) onChange([...colors, c]); };
  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        {colors.map((c, i) => (
          <span key={i} className="chip" data-testid={`${testid}-chip-${c.label}`}><span className="chip-dot" style={{ background: c.hex }} />{c.label}<button type="button" onClick={() => remove(i)}>×</button></span>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        {PRESET_COLORS.map((c) => <button type="button" key={c.label} className="preset-color" style={{ background: c.hex }} title={c.label} onClick={() => addPreset(c)} />)}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input style={{ flex: 1, background: "var(--noir-3)", border: "1px solid var(--line-strong)", borderRadius: 6, padding: "9px 12px", color: "var(--blanc)" }} placeholder="Nom couleur" value={nc.label} onChange={(e) => setNc({ ...nc, label: e.target.value })} data-testid={`${testid}-label`} />
        <input type="color" value={nc.hex} onChange={(e) => setNc({ ...nc, hex: e.target.value })} style={{ width: 44, height: 40, border: "none", background: "none" }} data-testid={`${testid}-hex`} />
        <button type="button" className="btn btn-outline" onClick={add} data-testid={`${testid}-add`}>Ajouter</button>
      </div>
    </div>
  );
}
