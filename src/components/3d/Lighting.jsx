function Lighting() {
  return (
    <>
      <ambientLight intensity={0.75} color="#c7b9ff" />
      <hemisphereLight args={['#9b8bd0', '#171323', 1.15]} position={[0, 12, 0]} />
      <directionalLight
        color="#b4a3ff"
        intensity={1.4}
        position={[-8, 10, 7]}
      />
      <pointLight
        color="#f0be78"
        intensity={42}
        distance={24}
        position={[0, 4.5, 1]}
      />
      <pointLight
        color="#9869ed"
        intensity={34}
        distance={30}
        position={[0, 8, -5]}
      />
      <pointLight
        color="#768eff"
        intensity={19}
        distance={22}
        position={[-9, 4, -3]}
      />
      <pointLight
        color="#d89774"
        intensity={19}
        distance={22}
        position={[9, 4, -3]}
      />
    </>
  )
}

export default Lighting
