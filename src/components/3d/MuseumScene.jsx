import { useEffect, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import FloatingParticles from './FloatingParticles.jsx'
import InfinitySymbol from './InfinitySymbol.jsx'
import Lighting from './Lighting.jsx'
import MuseumArchitecture from './MuseumArchitecture.jsx'
import './MuseumScene.css'

function CameraDrift({ enabled }) {
  const { camera, pointer } = useThree()

  useFrame((_, delta) => {
    if (!enabled) return

    const targetX = pointer.x * 0.42
    const targetY = 4.4 + pointer.y * 0.2
    // Three.js cameras are intentionally updated imperatively inside the render loop.
    // eslint-disable-next-line react/immutability
    camera.position.x += (targetX - camera.position.x) * Math.min(delta * 0.35, 1)
    // eslint-disable-next-line react/immutability
    camera.position.y += (targetY - camera.position.y) * Math.min(delta * 0.35, 1)
    camera.lookAt(0, 4.55, -1.5)
  })

  return null
}

function readMediaPreference(query) {
  return typeof window !== 'undefined' && window.matchMedia(query).matches
}

function MuseumScene({ eventSource }) {
  const [isMobile, setIsMobile] = useState(() =>
    readMediaPreference('(max-width: 700px)'),
  )
  const [reducedMotion, setReducedMotion] = useState(() =>
    readMediaPreference('(prefers-reduced-motion: reduce)'),
  )

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 700px)')
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncPreferences = () => {
      setIsMobile(mobileQuery.matches)
      setReducedMotion(motionQuery.matches)
    }

    mobileQuery.addEventListener('change', syncPreferences)
    motionQuery.addEventListener('change', syncPreferences)

    return () => {
      mobileQuery.removeEventListener('change', syncPreferences)
      motionQuery.removeEventListener('change', syncPreferences)
    }
  }, [])

  return (
    <div className="museum-scene" aria-hidden="true">
      <Canvas
        className="museum-scene__canvas"
        camera={{
          position: [0, 4.4, 22],
          fov: isMobile ? 49 : 42,
          near: 0.1,
          far: 150,
        }}
        dpr={isMobile ? [1, 1.15] : [1, 1.5]}
        frameloop={reducedMotion ? 'demand' : 'always'}
        fallback={<span className="museum-scene__fallback" />}
        eventSource={eventSource}
        gl={{
          alpha: true,
          antialias: !isMobile,
          powerPreference: 'high-performance',
        }}
        onCreated={({ gl }) => gl.setClearColor('#080a16', 0)}
      >
        <Lighting />
        <MuseumArchitecture />
        <InfinitySymbol reducedMotion={reducedMotion} />
        <FloatingParticles count={isMobile ? 130 : 380} />
        <CameraDrift enabled={!reducedMotion} />
      </Canvas>
    </div>
  )
}

export default MuseumScene
