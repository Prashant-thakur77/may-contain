export function formatAge(minutes: number): string {
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = minutes / 60;
  if (h < 24) return `${Math.floor(h)} h ${Math.round(minutes % 60)} min`;
  const d = Math.floor(h / 24);
  return `${d} d ${Math.floor(h % 24)} h`;
}

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function pct(x: number, digits = 1): string {
  return `${(x * 100).toFixed(digits)}%`;
}

export function titleCase(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Human label for an allergen id ("tree_nut" -> "Tree nut"). */
export function allergenName(id: string): string {
  const special: Record<string, string> = {
    tree_nut: 'Tree nut',
    crustacean: 'Crustacean shellfish',
    shellfish: 'Shellfish',
    mollusc: 'Molluscs',
    sulphite: 'Sulphites',
    gluten: 'Cereals with gluten',
    '?': 'Unknown',
  };
  if (special[id]) return special[id];
  return id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ');
}
