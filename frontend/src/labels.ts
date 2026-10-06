export const LISTING_STATUS: Record<string, { label: string; tone: "accent" | "verified" | "muted" | "brand" }> = {
  pending: { label: "En modération", tone: "accent" },
  approved: { label: "En ligne", tone: "verified" },
  rejected: { label: "Refusée", tone: "muted" },
  on_hold: { label: "En attente", tone: "accent" },
  suspended: { label: "Suspendue", tone: "accent" },
  removed: { label: "Retirée", tone: "muted" },
};

export const DOC_STATUS: Record<string, string> = {
  DOCUMENTS_NOT_REQUESTED: "Justificatif non demandé",
  DOCUMENTS_REQUESTED: "Justificatif demandé",
  DOCUMENTS_SUBMITTED: "Justificatif déposé",
  DOCUMENTS_UNDER_REVIEW: "Justificatif en examen",
  DOCUMENTS_APPROVED: "Justificatif accepté",
  DOCUMENTS_REJECTED: "Justificatif refusé",
};

export const MOD_ACTION: Record<string, string> = {
  "listing.create": "Annonce publiée",
  "listing.approve": "Annonce validée",
  "listing.reject": "Annonce refusée",
  approve: "Annonce validée",
  reject: "Annonce refusée",
  hold: "Mise en attente",
  request_docs: "Justificatif demandé",
  review_docs: "Justificatifs en examen",
  approve_docs: "Justificatifs acceptés",
  reject_docs: "Justificatifs refusés",
  request_info: "Informations demandées",
  suspend: "Annonce suspendue",
  reactivate: "Annonce réactivée",
  remove: "Annonce retirée",
  flag_risk: "Risque signalé",
  clear_risk: "Risque levé",
  "docs.submit": "Justificatif déposé",
};

export const REPORT_REASONS: [string, string][] = [
  ["stolen", "Suspicion de vol"],
  ["counterfeit", "Produit contrefait"],
  ["forbidden", "Produit interdit"],
  ["fake_ownership", "Fausse propriété"],
  ["misleading", "Description trompeuse"],
  ["suspect_document", "Document suspect"],
  ["other", "Autre problème"],
];

export const DOC_KINDS: [string, string][] = [
  ["invoice", "Facture d'achat"],
  ["receipt", "Reçu"],
  ["certificate", "Certificat"],
  ["registration", "Immatriculation"],
  ["warranty", "Garantie"],
  ["purchase_proof", "Preuve d'achat"],
  ["other", "Autre"],
];

export const DECLARATIONS: [string, string, string][] = [
  ["ownership", "Déclaration de propriété", "Je déclare être le propriétaire légitime du bien, produit, objet ou marchandise que je mets en vente sur KWABO et disposer du droit légal de le vendre."],
  ["responsibility", "Responsabilité du vendeur", "Je reconnais être responsable de l'exactitude des informations fournies concernant le bien proposé et des conséquences résultant de la mise en vente ou de la vente de celui-ci. Je reconnais que KWABO agit comme plateforme de mise en relation et que Digi Multi Services n'est pas le propriétaire des biens proposés par les vendeurs."],
  ["legality", "Respect de la législation", "Je certifie que le bien proposé n'est pas volé, détourné, contrefait, frauduleux, interdit à la vente ou soumis à une restriction dont je n'aurais pas le droit de disposer."],
];

export function shortDate(iso?: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}
