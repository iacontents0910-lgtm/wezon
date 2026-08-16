import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { MessageSquare, X, Send, Scale } from "lucide-react";
import { useStore } from "@/context/StoreContext";

/* ---------------- Chatbot (simple predefined) ---------------- */
export function Chatbot() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([{ from: "bot", text: "Bonjour 👋 je suis la conciergerie Wezon. Comment puis-je vous aider ?" }]);
  const [input, setInput] = useState("");
  const bodyRef = useRef(null);
  const navigate = useNavigate();

  const ANSWERS = {
    track: "Pour suivre votre commande, rendez-vous sur la page « Suivre ma commande » et entrez votre numéro (format WZ-XXXXXX).",
    returns: "Vous disposez de 30 jours pour retourner un article. Les retours sont gratuits. Consultez notre politique de retour pour lancer une demande.",
    shipping: "La livraison standard est offerte dès 49€ et arrive en 7 à 10 jours ouvrés. L'express arrive en 3 à 5 jours (9,90€).",
    human: "Un conseiller vous répondra par e-mail sous 24h. Vous pouvez aussi nous écrire via la page Contact.",
  };

  const reply = (text) => {
    setMsgs((m) => [...m, { from: "user", text }]);
    setTimeout(() => {
      let ans = "Merci ! Un conseiller reviendra vers vous. En attendant, consultez notre FAQ ou la page Contact.";
      const t = text.toLowerCase();
      if (t.includes("suiv") || t.includes("command")) ans = ANSWERS.track;
      else if (t.includes("retour") || t.includes("rembours")) ans = ANSWERS.returns;
      else if (t.includes("livr") || t.includes("délai") || t.includes("expédi")) ans = ANSWERS.shipping;
      else if (t.includes("humain") || t.includes("conseiller")) ans = ANSWERS.human;
      setMsgs((m) => [...m, { from: "bot", text: ans }]);
    }, 500);
  };

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, open]);

  return (
    <>
      {!open && (
        <button className="chat-launcher" onClick={() => setOpen(true)} aria-label="Ouvrir le chat" data-testid="chat-launcher">
          <span className="ping" /><MessageSquare size={24} />
        </button>
      )}
      {open && (
        <div className="chat-panel" data-testid="chat-panel">
          <div className="chat-head">
            <div className="who">
              <span className="seal-ring"><MessageSquare size={14} /></span>
              <div><strong>Conciergerie Wezon</strong><span>● En ligne</span></div>
            </div>
            <button className="close-btn" onClick={() => setOpen(false)}><X size={16} /></button>
          </div>
          <div className="chat-body" ref={bodyRef}>
            {msgs.map((m, i) => (<div key={i} className={`msg ${m.from}`}>{m.text}</div>))}
          </div>
          <div className="chat-quick">
            <button onClick={() => reply("Suivre ma commande")}>Suivre ma commande</button>
            <button onClick={() => reply("Retours & remboursements")}>Retours</button>
            <button onClick={() => reply("Parler à un humain")}>Un humain</button>
          </div>
          <form className="chat-input" onSubmit={(e) => { e.preventDefault(); if (input.trim()) { reply(input); setInput(""); } }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Écrivez votre message…" data-testid="chat-input" />
            <button type="submit"><Send size={16} /></button>
          </form>
        </div>
      )}
    </>
  );
}

/* ---------------- Exit intent popup ---------------- */
export function ExitIntent() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem("wezon_exit")) return;
    const handler = (e) => {
      if (e.clientY <= 0) {
        setShow(true);
        sessionStorage.setItem("wezon_exit", "1");
        document.removeEventListener("mouseout", handler);
      }
    };
    const t = setTimeout(() => document.addEventListener("mouseout", handler), 4000);
    return () => { clearTimeout(t); document.removeEventListener("mouseout", handler); };
  }, []);
  if (!show) return null;
  return (
    <div className="overlay open" style={{ display: "grid", placeItems: "center", zIndex: 500 }} onClick={() => setShow(false)}>
      <div className="exit-modal" onClick={(e) => e.stopPropagation()} data-testid="exit-intent">
        <div className="banner">
          <div className="eyebrow" style={{ justifyContent: "center", color: "var(--or-clair)" }}>Offre de dernière chance</div>
          <h2 style={{ marginTop: 12 }}>−10% sur votre première commande</h2>
        </div>
        <div className="body">
          <p style={{ color: "var(--pierre)" }}>Ne partez pas les mains vides. Utilisez ce code au checkout&nbsp;:</p>
          <div className="exit-code">WEZON10</div>
          <button className="btn btn-gold btn-block" onClick={() => { navigator.clipboard?.writeText("WEZON10"); setShow(false); }} data-testid="exit-claim">Copier le code & continuer</button>
          <button className="nav-link" style={{ margin: "14px auto 0", color: "var(--pierre)" }} onClick={() => setShow(false)}>Non merci</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Compare bar ---------------- */
export function CompareBar() {
  const { compare, toggleCompare, clearCompare } = useStore();
  const [openTable, setOpenTable] = useState(false);
  if (compare.length === 0) return null;
  return (
    <>
      <div className="compare-bar open" data-testid="compare-bar">
        <div className="wrap compare-inner">
          <strong style={{ fontFamily: "var(--font-mono)", fontSize: 12, textTransform: "uppercase", color: "var(--or-clair)" }}>Comparer ({compare.length})</strong>
          {compare.map((c) => (
            <div key={c.slug} className="compare-thumb" title={c.name}>
              <img src={c.image} alt={c.name} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 5 }} />
              <button onClick={() => toggleCompare(c)} style={{ position: "absolute", top: -8, right: -8, background: "var(--bordeaux)", border: "none", borderRadius: "50%", width: 20, height: 20, color: "#fff", fontSize: 11 }}>×</button>
            </div>
          ))}
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <button className="btn btn-gold" onClick={() => setOpenTable(true)} disabled={compare.length < 2}>Comparer</button>
            <button className="btn btn-outline" onClick={clearCompare}>Vider</button>
          </div>
        </div>
      </div>
      {openTable && (
        <div className="overlay open" style={{ display: "grid", placeItems: "center", zIndex: 500, padding: 20 }} onClick={() => setOpenTable(false)}>
          <div className="card" style={{ maxWidth: 800, width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <h3 style={{ display: "flex", gap: 10, alignItems: "center" }}><Scale size={18} /> Comparaison</h3>
              <button className="close-btn" onClick={() => setOpenTable(false)}><X size={16} /></button>
            </div>
            <div className="table-wrap">
              <table className="wtable">
                <thead><tr><th>Produit</th>{compare.map((c) => <th key={c.slug}>{c.name}</th>)}</tr></thead>
                <tbody>
                  <tr><td>Aperçu</td>{compare.map((c) => <td key={c.slug}><img src={c.image} alt="" style={{ width: 60, height: 60, borderRadius: 6, objectFit: "cover" }} /></td>)}</tr>
                  <tr><td>Marque</td>{compare.map((c) => <td key={c.slug}>{c.brand}</td>)}</tr>
                  <tr><td>Prix</td>{compare.map((c) => <td key={c.slug} style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>{c.price?.toFixed(2)} €</td>)}</tr>
                  <tr><td>Note</td>{compare.map((c) => <td key={c.slug}>{c.rating} / 5</td>)}</tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
