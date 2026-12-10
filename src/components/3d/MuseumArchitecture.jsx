import { useMemo } from 'react'
import * as THREE from 'three'

function createArchGeometry() {
  const arch = new THREE.Shape()
  arch.moveTo(-6, 0)
  arch.lineTo(-6, 5.2)
  arch.quadraticCurveTo(-6, 10.1, 0, 10.1)
  arch.quadraticCurveTo(6, 10.1, 6, 5.2)
  arch.lineTo(6, 0)
  arch.closePath()

  const opening = new THREE.Path()
  opening.moveTo(-4.65, 0)
  opening.lineTo(-4.65, 5.15)
  opening.quadraticCurveTo(-4.65, 8.55, 0, 8.55)
  opening.quadraticCurveTo(4.65, 8.55, 4.65, 5.15)
  opening.lineTo(4.65, 0)
  opening.closePath()
  arch.holes.push(opening)

  return new THREE.ExtrudeGeometry(arch, {
    depth: 0.62,
    bevelEnabled: false,
    curveSegments: 24,
  })
}

function createArchTrim() {
  const points = [
    new THREE.Vector3(-6, 0.08, 0),
    new THREE.Vector3(-6, 5.2, 0),
    ...new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-6, 5.2, 0),
      new THREE.Vector3(-6, 10.1, 0),
      new THREE.Vector3(0, 10.1, 0),
    ).getPoints(28),
    ...new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 10.1, 0),
      new THREE.Vector3(6, 10.1, 0),
      new THREE.Vector3(6, 5.2, 0),
    ).getPoints(28).slice(1),
    new THREE.Vector3(6, 0.08, 0),
  ]

  return new THREE.CatmullRomCurve3(points, false, 'centripetal')
}

function Column({ position, height = 6.7 }) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.17, 0.24, height, 12]} />
        <meshStandardMaterial
          color="#403650"
          metalness={0.48}
          roughness={0.35}
          emissive="#231932"
          emissiveIntensity={0.48}
        />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.35, 0.38, 0.24, 12]} />
        <meshStandardMaterial color="#b28b60" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, height - 0.08, 0]}>
        <cylinderGeometry args={[0.31, 0.2, 0.22, 12]} />
        <meshStandardMaterial color="#c5a06f" metalness={0.68} roughness={0.29} />
      </mesh>
    </group>
  )
}

function MuseumArchitecture() {
  const archGeometry = useMemo(() => createArchGeometry(), [])
  const archTrimCurve = useMemo(() => createArchTrim(), [])

  return (
    <group>
      <mesh
        geometry={archGeometry}
        position={[0, 0, -3.2]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#352c47"
          metalness={0.38}
          roughness={0.42}
          emissive="#241b35"
          emissiveIntensity={0.8}
        />
      </mesh>

      <mesh position={[0, 4.05, -2.72]}>
        <planeGeometry args={[9.15, 8.1]} />
        <meshBasicMaterial
          color="#59417c"
          transparent
          opacity={0.2}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      <mesh position={[0, 0, -2.49]}>
        <tubeGeometry args={[archTrimCurve, 120, 0.055, 8, false]} />
        <meshStandardMaterial
          color="#f0d7a8"
          emissive="#e8aa66"
          emissiveIntensity={1.5}
          metalness={0.6}
          roughness={0.27}
          toneMapped={false}
        />
      </mesh>

      <mesh position={[0, -0.28, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[240, 160]} />
        <meshStandardMaterial color="#171624" metalness={0.35} roughness={0.43} />
      </mesh>

      <mesh position={[0, -0.12, 6]}>
        <boxGeometry args={[9.2, 0.22, 25]} />
        <meshStandardMaterial
          color="#262236"
          metalness={0.42}
          roughness={0.31}
          emissive="#39304c"
          emissiveIntensity={0.2}
        />
      </mesh>

      {[-1, 1, -2, 2, -3, 3].map((step) => (
        <mesh key={step} position={[0, 0.002, step * 3.6]}>
          <boxGeometry args={[8.4, 0.018, 0.028]} />
          <meshBasicMaterial
            color="#f0c98e"
            transparent
            opacity={0.58}
            toneMapped={false}
          />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 9.4, 0, -2.4]}>
          <mesh position={[0, 4.4, -0.35]}>
            <boxGeometry args={[6.9, 8.8, 0.5]} />
            <meshStandardMaterial
              color="#20263b"
              metalness={0.42}
              roughness={0.3}
              emissive="#25213b"
              emissiveIntensity={0.38}
            />
          </mesh>
          <mesh position={[0, 4.4, -0.06]}>
            <boxGeometry args={[5.8, 7.3, 0.06]} />
            <meshStandardMaterial
              color={side === -1 ? '#576b9d' : '#78618e'}
              metalness={0.65}
              roughness={0.2}
              emissive={side === -1 ? '#293d78' : '#502b63'}
              emissiveIntensity={0.42}
              transparent
              opacity={0.45}
            />
          </mesh>
          <mesh position={[0, 8.88, 0]}>
            <boxGeometry args={[7.6, 0.3, 1.1]} />
            <meshStandardMaterial color="#b59468" metalness={0.7} roughness={0.31} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[7.5, 0.18, 1.15]} />
            <meshStandardMaterial color="#ad895f" metalness={0.63} roughness={0.34} />
          </mesh>
        </group>
      ))}

      {[-1, 1].flatMap((side) =>
        [-1, 0, 1].map((row) =>
          [0, 1, 2].map((column) => (
            <Column
              key={`${side}-${row}-${column}`}
              position={[side * (6.2 + column * 1.45), 0, -5.7 + row * 2.25]}
              height={6.8 + (column === 2 ? 0.35 : 0)}
            />
          )),
        ),
      )}

      <mesh position={[0, 0.2, -5.7]}>
        <boxGeometry args={[13, 0.24, 0.32]} />
        <meshStandardMaterial color="#c6a271" metalness={0.72} roughness={0.28} />
      </mesh>
      <mesh position={[0, 6.95, -5.7]}>
        <boxGeometry args={[13, 0.22, 0.35]} />
        <meshStandardMaterial color="#c6a271" metalness={0.72} roughness={0.28} />
      </mesh>
    </group>
  )
}

export default MuseumArchitecture
