/** Stade néon : le stade d'origine de Dodgeball Royale (pelouse sombre, lignes et murets lumineux, public dans l'ombre). */
import { Environment, Lightformer } from '@react-three/drei'
import { KeyLight } from '../../commun/scenery'
import { Court, DodgeCrowd } from '../Court'

export function NeonEnv() {
  return (
    <>
      <color attach="background" args={['#0b0614']} />
      {/* Le brouillard fait reculer la foule ; le terrain reste net */}
      <fog attach="fog" args={['#0b0614', 44, 68]} />
      <ambientLight intensity={0.4} color="#7a5ab8" />
      <hemisphereLight args={['#9a7bff', '#160b29', 0.75]} />
      <KeyLight from={[-4, 15, 6]} color="#fff1e6" intensity={2} range={16} />
      <pointLight position={[-14, 3.5, -5]} intensity={110} distance={28} color="#3fd0ff" />
      <pointLight position={[14, 3.5, -5]} intensity={110} distance={28} color="#ff4fd8" />
      <pointLight position={[0, 4, 6]} intensity={60} distance={24} color="#b48cff" />
      <Environment resolution={256} environmentIntensity={0.45}>
        <Lightformer form="rect" intensity={3} color="#3fd0ff" position={[-10, 4, -5]} scale={[12, 1.5, 1]} />
        <Lightformer form="rect" intensity={3} color="#ff4fd8" position={[10, 4, -5]} scale={[12, 1.5, 1]} />
        <Lightformer form="circle" intensity={4} color="#ffffff" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={5} />
      </Environment>
      <Court />
      <DodgeCrowd />
    </>
  )
}
