import React, { useState } from "react";
import api from "@/lib/api";
import { Mail, MessageSquare, MapPin } from "lucide-react";
import { toast } from "sonner";

export default function Contact() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/contact", form); setSent(true); toast.success("Message envoyé !"); }
    catch { toast.error("Erreur lors de l'envoi"); }
  };

  return (
    <div className="wrap" style={{ padding: "40px 32px 90px" }}>
      <div className="section-head" style={{ display: "block" }}><span className="eyebrow">Nous contacter</span><h2>Une question ? Écrivez-nous</h2></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 30, alignItems: "start" }} className="contact-grid">
        <div className="card">
          <div style={{ display: "flex", gap: 12, marginBottom: 20 }}><span className="seal-ring"><Mail size={16} /></span><div><strong>E-mail</strong><p style={{ color: "var(--pierre)", fontSize: 13 }}>contact@wezon.com</p></div></div>
          <div style={{ display: "flex", gap: 12, marginBottom: 20 }}><span className="seal-ring"><MessageSquare size={16} /></span><div><strong>Chat support</strong><p style={{ color: "var(--pierre)", fontSize: 13 }}>Bulle en bas à droite, 7j/7</p></div></div>
          <div style={{ display: "flex", gap: 12 }}><span className="seal-ring"><MapPin size={16} /></span><div><strong>Adresse</strong><p style={{ color: "var(--pierre)", fontSize: 13 }}>AISSO International Ltd.<br />Paris, France</p></div></div>
        </div>
        {sent ? (
          <div className="card" data-testid="contact-success" style={{ textAlign: "center", padding: "60px 20px" }}>
            <h3>Merci !</h3><p style={{ color: "var(--pierre)", marginTop: 10 }}>Votre message a bien été envoyé. Notre équipe vous répondra sous 24h.</p>
          </div>
        ) : (
          <form className="form-card" onSubmit={submit}>
            <div className="form-row"><div className="field"><label>Nom</label><input value={form.name} onChange={set("name")} required data-testid="contact-name" /></div><div className="field"><label>E-mail</label><input type="email" value={form.email} onChange={set("email")} required data-testid="contact-email" /></div></div>
            <div className="field" style={{ marginBottom: 16 }}><label>Sujet</label><input value={form.subject} onChange={set("subject")} /></div>
            <div className="field" style={{ marginBottom: 18 }}><label>Message</label><textarea rows={5} value={form.message} onChange={set("message")} required data-testid="contact-message" /></div>
            <button className="btn btn-gold" data-testid="contact-submit">Envoyer le message</button>
          </form>
        )}
      </div>
    </div>
  );
}
