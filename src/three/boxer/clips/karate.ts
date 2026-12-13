/**
 * Karaté full contact, Kyokushin (Ken) : seiken-zuki (poing avant), gyaku-zuki (poing arrière),
 * ashi-barai (balayage debout), ushiro-mawashi-geri (pied retourné, talon à la tête) et l'« Ichigeki »
 * (un coup : grand pas en fente avant, poing plongeant au plexus, tenu).
 * Signature du karaté : le hikite, l'autre poing qui revient à la hanche pendant que le premier frappe.
 * Règle du full contact : les poings vont au corps, jamais au visage.
 * Ses mae-geri, gedan mawashi, hiza-geri et jodan mawashi-geri réutilisent les clips du taekwondo,
 * du kickboxing et du muay-thaï ; sa garde (styles.ts) en change l'allure.
 */
import type { ArmPose, Key } from '../moves'
import { BACK, END, END_TURN, PUSH_OFF, SET_DOWN, START, STRAIGHT, SUP, SWING, aim, hitAt, k } from './util'

/** Hikite : poing tiré à la hanche, coude en arrière. */
const HIKITE: ArmPose = { sx: 0.35, inw: 0.05, ex: -1.9 }
/** Poing tendu au plexus. */
const BODY_PUNCH: ArmPose = { ...STRAIGHT, sx: -1.45, ...aim(1.15) }

export const KARATE: Record<'tsuki' | 'gyakuZuki' | 'ashiBarai' | 'ushiroMawashi' | 'ichigeki', Key[]> = {
  // Seiken-zuki : le poing avant part droit au corps, l'autre revient à la hanche.
  tsuki: [
    START,
    k(hitAt('tsuki'), { yaw: 0.22, ty: 0.3, tx: 0.12, y: -0.02, bz: 0.05, hx: 0.08, armA: BODY_PUNCH, armB: HIKITE }),
    k(0.64, { yaw: 0.1, ty: 0.12, tx: 0.08, armA: BACK, armB: { sx: -0.4, inw: 0.2, ex: -1.9 } }),
    END,
  ],

  // Gyaku-zuki : la hanche arrière pousse et passe devant, poing arrière au plexus, hikite de l'autre bras.
  gyakuZuki: [
    START,
    k(hitAt('gyakuZuki') * 0.45, { yaw: -0.4, ty: -0.12, y: -0.04, armA: HIKITE, armB: { sx: -1.4, inw: 0.15, ex: -0.6 } }),
    k(hitAt('gyakuZuki'), { yaw: 0.55, ty: 0.55, tx: 0.2, y: -0.07, bz: 0.1, hx: 0.12, armA: BODY_PUNCH, armB: HIKITE }),
    k(0.7, { yaw: 0.3, ty: 0.25, tx: 0.12, y: -0.04, armA: BACK, armB: { sx: -0.5, inw: 0.2, ex: -1.9 } }),
    END,
  ],

  // Ashi-barai : debout, les mains saisissent et tirent pendant que le pied fauche la cheville vers l'intérieur.
  ashiBarai: [
    START,
    k(0.2, { yaw: -0.2, y: -0.03, legA: { hx: 0.2, hz: 0.25, knee: 0.4 }, legB: SUP(), armA: { sx: -1.35, inw: 0.2, ex: -0.9 }, armB: { sx: -1.25, inw: 0.25, ex: -1.0 } }),
    k(hitAt('ashiBarai'), {
      yaw: 0.5,
      roll: -0.1,
      tx: 0.05,
      y: -0.05,
      hx: 0.1,
      legA: { hx: -0.75, hz: -0.25, knee: 0.1, ank: 0.4, ...aim(0.1, 0.85, 0.2) },
      legB: SUP(0, -0.1, 0.2),
      armA: { sx: -0.6, inw: -0.2, ex: -1.6 },
      armB: { sx: -0.9, inw: 0.4, ex: -1.7 },
    }),
    k(0.55, { yaw: 0.58, roll: -0.08, tx: 0.06, y: -0.05, legA: { hx: -0.65, hz: -0.38, knee: 0.15, ank: 0.4, ...aim(0.1, 0.85, 0.2, 0.4) }, legB: SUP(0, -0.1, 0.2), armA: { sx: -0.55, inw: -0.15, ex: -1.65 }, armB: { sx: -0.3, inw: 0.3, ex: -1.8 } }),
    k(0.68, { yaw: 0.6, tx: 0.06, y: -0.04, legA: { hx: -0.5, hz: -0.45, knee: 0.3 }, legB: SUP(), armA: { sx: -0.5, inw: -0.1, ex: -1.7 }, armB: HIKITE }),
    k(0.84, { yaw: 0.25, legA: { hx: -0.2, hz: -0.1, knee: 0.45 }, legB: SUP() }),
    k(0.93, { yaw: 0.08, legA: SET_DOWN(0), legB: SUP() }),
    END,
  ],

  // Ushiro-mawashi-geri : on tourne le dos, regard par-dessus l'épaule, la jambe arrière se déplie
  // en fin de tour et le talon balaie à hauteur de tête.
  ushiroMawashi: [
    START,
    k(0.07, { yaw: -0.35, ty: -0.15, y: -0.05, hy: -0.2, legA: PUSH_OFF(0.12), legB: SUP() }),
    k(0.16, { yaw: -1.1, ty: -0.5, y: -0.04, hy: -0.75, legA: { hx: 0.1, hz: 0.15, knee: 0.4 }, legB: SUP() }),
    k(0.25, { yaw: -1.9, ty: -0.45, tx: 0.08, hy: -1.15, y: -0.03, legA: { hx: -0.1, hz: 0.5, knee: 1.0 }, legB: SUP(0, -0.1, 0.15) }),
    k(0.34, { yaw: -2.7, ty: -0.35, tx: 0.15, hy: -1.2, y: -0.02, legA: { hx: -0.3, hz: 0.9, knee: 1.6 }, legB: SUP(0, -0.1, 0.3) }),
    k(0.45, { yaw: -3.6, roll: -0.25, ty: -0.28, tx: 0.18, hy: -1.1, y: 0.01, legA: { hx: -0.35, hz: 1.35, knee: 0.85, ank: -0.2, ...aim(1.65, 0.8, 0, 0.5) }, legB: SUP(0, -0.1, 0.35), armA: { sx: 0.1, inw: -0.3, ex: -0.8 } }),
    k(hitAt('ushiroMawashi'), {
      yaw: -4.4,
      roll: -0.45,
      ty: -0.2,
      tx: 0.2,
      hy: -0.95,
      y: 0.03,
      legA: { hx: -0.35, hz: 1.6, knee: 0.08, ank: -0.3, ...aim(1.65, 0.8) },
      legB: SUP(0, -0.1, 0.4),
      armA: SWING,
    }),
    // Le talon poursuit son arc pendant que le tour se termine
    k(0.63, { yaw: -4.85, roll: -0.38, ty: -0.15, tx: 0.15, hy: -0.7, y: 0.02, legA: { hx: -0.35, hz: 1.45, knee: 0.45, ank: -0.3, ...aim(1.65, 0.8, 0, 0.35) }, legB: SUP(0, -0.1, 0.35), armA: SWING }),
    k(0.73, { yaw: -5.25, roll: -0.22, hy: -0.4, legA: { hx: -0.3, hz: 1.0, knee: 1.2 }, legB: SUP(), armA: { sx: -0.3, inw: -0.3, ex: -1.1 } }),
    k(0.83, { yaw: -5.7, roll: -0.06, hy: -0.15, legA: { hx: -0.15, hz: 0.5, knee: 0.75 }, legB: SUP() }),
    k(0.93, { yaw: -6.1, legA: SET_DOWN(0.15), legB: SUP() }),
    END_TURN(-1),
  ],

  // Ichigeki : poing armé à la hanche, bras avant tendu qui mesure la distance, grand pas en fente avant
  // (zenkutsu-dachi), poing arrière plongé au plexus avec tout le corps, et tenu (kime).
  ichigeki: [
    START,
    k(0.2, { y: -0.06, yaw: -0.5, ty: -0.35, armA: HIKITE, armB: { sx: -1.5, inw: 0.1, ex: -0.4 } }),
    k(0.38, {
      y: -0.12,
      yaw: -0.3,
      tx: 0.1,
      armA: HIKITE,
      armB: { sx: -1.5, inw: 0.1, ex: -0.45 },
      legA: { hx: 0.45, hz: 0.06, knee: 0.3 },
      legB: { hx: -0.55, hz: 0.06, knee: 0.8 },
    }),
    k(hitAt('ichigeki'), {
      y: -0.2,
      yaw: 0.6,
      ty: 0.6,
      tx: 0.25,
      cx: 0.1,
      bz: 0.15,
      hx: 0.12,
      armA: BODY_PUNCH,
      armB: HIKITE,
      legA: { hx: 0.6, hz: 0.06, knee: 0.1, plant: 1 },
      legB: { hx: -0.75, hz: 0.06, knee: 1.0, plant: 1 },
    }),
    k(0.74, {
      y: -0.2,
      yaw: 0.6,
      ty: 0.6,
      tx: 0.22,
      cx: 0.08,
      bz: 0.15,
      hx: 0.12,
      armA: BODY_PUNCH,
      armB: HIKITE,
      legA: { hx: 0.6, hz: 0.06, knee: 0.1, plant: 1 },
      legB: { hx: -0.75, hz: 0.06, knee: 1.0, plant: 1 },
    }),
    k(0.9, { y: -0.06, yaw: 0.2, ty: 0.15, tx: 0.1, armA: BACK }),
    END,
  ],
}
