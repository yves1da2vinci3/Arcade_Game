import type { CartesSettings, JeuCartes } from '../../../game/cartes/types'

interface Regle {
  nom: string
  on: (s: CartesSettings) => boolean
  mettre: (on: boolean) => Partial<CartesSettings>
}

/** Interrupteurs de la feuille « Options », ceux du jeu choisi seulement. */
export const REGLES: Record<JeuCartes, Regle[]> = {
  rush: [
    { nom: 'Renvoyer les +2 et les +4', on: (s) => s.rushCumul, mettre: (rushCumul) => ({ rushCumul }) },
    { nom: 'Annoncer sa dernière carte', on: (s) => s.rushOubli, mettre: (rushOubli) => ({ rushOubli }) },
  ],
  huit: [
    { nom: 'Renvoyer les As', on: (s) => s.huitCumul, mettre: (huitCumul) => ({ huitCumul }) },
    { nom: 'Le 10 fait rejouer', on: (s) => s.huitDix, mettre: (huitDix) => ({ huitDix }) },
    { nom: 'Le 2 fait piocher, comme l’As', on: (s) => s.huitDeux, mettre: (huitDeux) => ({ huitDeux }) },
    { nom: 'Le 7 inverse, le Valet saute', on: (s) => s.huitSept === 'inverse', mettre: (on) => ({ huitSept: on ? 'inverse' : 'saute' }) },
  ],
  kems: [{ nom: 'Double Kem’s à 3 points au lieu de 2', on: (s) => s.kemsDouble === 3, mettre: (on) => ({ kemsDouble: on ? 3 : 2 }) }],
}
