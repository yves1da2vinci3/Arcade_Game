/** Secondes affichées « 01:05 », arrondies au-dessus. */
export const mmss = (s: number) => {
  const v = Math.ceil(s)
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`
}
