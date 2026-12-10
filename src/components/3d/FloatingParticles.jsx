import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'

function createParticlePositions(count) {
  const positions = new Float32Array(count * 3)

  for (let index = 0; index < count; index += 1) {
    const seed = index + 1
    positions[index * 3] = Math.sin(seed * 127.1) * 13
    positions[index * 3 + 1] = ((seed * 73.7) % 120) / 10 + 0.25
    positions[index * 3 + 2] = Math.cos(seed * 311.7) * 8
  }

  return positions
}

function FloatingParticles({ count }) {
  const points = useRef(null)
  const positions = useMemo(() => createParticlePositions(count), [count])

  useFrame((_, delta) => {
    if (points.current) points.current.rotation.y += delta * 0.006
  })

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        color="#ecd6ff"
        size={0.065}
        sizeAttenuation
        transparent
        opacity={0.63}
        depthWrite={false}
      />
    </points>
  )
}

export default FloatingParticles
