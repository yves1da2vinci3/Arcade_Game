/** Pièces modelées avec Sculta (public/models/relais/decor). Écrit par scripts/build-relais-decor.mjs, ne pas modifier à la main. */
// prettier-ignore
export const PIECES = ['dalle','dalle_plaque','falaise','gong','gong_cadre','lanterne','lanterne_pierre','levier','levier_bras','maillet','manivelle','manivelle_roue','marche','monte_charge','orbe','pagode','panneau','panneau_cadre','passerelle','pic','pilier','planche','ponceau','pont','porte','porte_panneau','portique','poteau','poulie','rambarde'] as const
export type PieceId = (typeof PIECES)[number]
