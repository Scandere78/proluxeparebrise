export const GLASS_SERVICES = [
  {
    id: "remplacement",
    time: "1 h 30",
    service: "Remplacement de pare-brise",
    title: "Remplacement de pare-brise",
    photo: "/photos/pose-pare-brise.webp",
    alt: "Deux techniciens déposent un pare-brise à la ventouse",
    text: "Toutes marques. L'ancien vitrage est déposé, le cadre nettoyé, puis le nouveau est collé.",
  },
  {
    id: "impact",
    time: "30 min",
    service: "Réparation d'impact",
    title: "Réparation d'impact",
    photo: "/photos/impact.webp",
    alt: "Impact en étoile sur un pare-brise",
    text: "Une résine injectée dans l'éclat évite qu'il ne file. On garde la vitre d'origine.",
  },
  {
    id: "lunette-arriere",
    time: null,
    service: "Lunette arrière",
    title: "Lunette arrière",
    photo: "/photos/lunette-arriere.webp",
    alt: "Pose d'une lunette arrière à l'atelier avec trois ventouses",
    text: "Le verre trempé ne se répare pas, il se remplace.",
  },
  {
    id: "vitre-laterale",
    time: null,
    service: "Vitre latérale",
    title: "Vitre latérale",
    photo: "/photos/vitre-laterale.webp",
    alt: "Vitre latérale d'une berline tenue à la main",
    text: "Vitre brisée ou mécanisme bloqué : on remplace le verre à l'atelier.",
  },
  {
    id: "calibrage",
    time: null,
    service: "Calibrage des caméras",
    title: "Calibrage des caméras",
    photo: "/photos/calibrage.webp",
    alt: "Technicien au volant devant une mire de calibrage",
    text: "Freinage d'urgence, maintien de voie : après un changement de pare-brise, la caméra se recale.",
  },
  {
    id: "optique",
    time: null,
    service: "Optique de phare",
    title: "Optique de phare",
    photo: "/photos/optique.webp",
    alt: "Polissage d'une optique de phare",
    text: "Phare terni ou fendu : on le polit ou on le remplace pour retrouver un éclairage net.",
  },
] as const;

export const FAQ = [
  {
    q: "Mon assurance m'oriente vers un garage agréé. Suis-je obligé d'y aller\u00a0?",
    a: "Non. Depuis la loi du 17 mars 2014, vous choisissez librement votre réparateur (article L.211-5-1 du Code des assurances). Déclarez le bris de glace, puis appelez-nous.",
  },
  {
    q: "Un bris de glace est-il un sinistre\u00a0?",
    a: "Oui. Impact, vandalisme ou accident, il se déclare à votre assureur. La prise en charge dépend de la garantie bris de glace de votre contrat.",
  },
  {
    q: "Comment êtes-vous payés si je n'avance rien\u00a0?",
    a: "Votre assurance nous règle directement. Avant toute intervention, on regarde avec vous ce que couvre votre contrat.",
  },
  {
    q: "Comment ma franchise est-elle offerte\u00a0?",
    a: "Vous faites remplacer votre pare-brise à l'atelier d'Épône et nous prenons la franchise à notre charge.",
  },
  {
    q: "Prêtez-vous un véhicule\u00a0?",
    a: "Oui, gratuitement pendant l'intervention. Demandez-le en prenant rendez-vous, pour qu'on vous le garde.",
  },
] as const;
