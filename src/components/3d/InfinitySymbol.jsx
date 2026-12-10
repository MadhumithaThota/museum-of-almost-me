import { useMemo } from 'react'
import { Float } from '@react-three/drei'
import * as THREE from 'three'

function createInfinityCurve() {
  const points = []
  const segments = 180

  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    const scale = 1 / (1 + sin * sin)

    points.push(new THREE.Vector3(1.7 * cos * scale, 0.95 * sin * cos * scale, 0))
  }

  return new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.05)
}

function InfinitySymbol({ reducedMotion }) {
  const curve = useMemo(() => createInfinityCurve(), [])
  const glowGeometry = useMemo(
    () => new THREE.TubeGeometry(curve, 220, 0.12, 8, false),
    [curve],
  )
  const lineGeometry = useMemo(
    () => new THREE.TubeGeometry(curve, 220, 0.035, 8, false),
    [curve],
  )

  return (
    <Float
      enabled={!reducedMotion}
      speed={0.65}
      rotationIntensity={0.04}
      floatIntensity={0.16}
    >
      <group position={[0, 10.7, -4.1]} rotation={[0.08, 0, 0]}>
        <mesh geometry={glowGeometry}>
          <meshBasicMaterial
            color="#a968ff"
            transparent
            opacity={0.26}
            depthWrite={false}
          />
        </mesh>
        <mesh geometry={lineGeometry}>
          <meshStandardMaterial
            color="#f8e6bf"
            emissive="#d58cff"
            emissiveIntensity={2.2}
            metalness={0.38}
            roughness={0.24}
            toneMapped={false}
          />
        </mesh>
        <pointLight color="#be78ff" intensity={3} distance={7} />
      </group>
    </Float>
  )
}

export default InfinitySymbol
