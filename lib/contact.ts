type Given = { contactName: string; contactEmail: string; customer: { name: string; email: string } };

/** Ce que le client a écrit cette fois et qui diffère de sa fiche : l'atelier tranche, la fiche ne change pas seule. */
export function newContact({ contactName, contactEmail, customer }: Given) {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  return [
    contactName && !same(contactName, customer.name) ? contactName : "",
    contactEmail && !same(contactEmail, customer.email) ? contactEmail : "",
  ].filter(Boolean);
}
