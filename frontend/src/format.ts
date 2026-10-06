export function fcfa(amount?: number | null): string {
  if (amount == null) return "—";
  const s = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${s}\u00a0FCFA`;
}

export function timeAgo(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso).getTime();
  const diff = Date.now() - d;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.floor(h / 24);
  if (j < 7) return `il y a ${j} j`;
  return new Date(iso).toLocaleDateString("fr-FR");
}

// category slug -> MaterialDesignIcons name
export const CATEGORY_ICON: Record<string, string> = {
  telephones: "cellphone",
  ordinateurs: "laptop",
  electronique: "television",
  electromenager: "fridge-outline",
  mode: "tshirt-crew",
};

export const CONDITION_LABEL: Record<string, string> = {
  new: "Neuf",
  used: "Occasion",
};

export const PAYMENT_LABEL: Record<string, string> = {
  mtn: "MTN MoMo",
  moov: "Moov Money",
};
