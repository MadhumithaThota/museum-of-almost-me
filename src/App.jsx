import { useEffect, useState } from 'react'
import LandingScreen from './screens/LandingScreen.jsx'
import StoryScreen from './screens/StoryScreen.jsx'
import GenerationScreen from './screens/GenerationScreen.jsx'
import GalleryScreen from './screens/GalleryScreen.jsx'
import DetailScreen from './screens/DetailScreen.jsx'
import PossibilitiesScreen from './screens/PossibilitiesScreen.jsx'
import { alternateLives } from './data/alternateLives.js'
import './App.css'

function App() {
  const [screen, setScreen] = useState('landing')
  const [story, setStory] = useState('')
  const [storyError, setStoryError] = useState('')
  const [selectedLife, setSelectedLife] = useState(alternateLives[0])
  const [galleryTab, setGalleryTab] = useState('lives')
  const [detailTab, setDetailTab] = useState('letter')
  const [possibilitiesFrom, setPossibilitiesFrom] = useState('detail')

  useEffect(() => {
    if (screen !== 'generation') return undefined

    const timer = window.setTimeout(() => {
      setGalleryTab('lives')
      setScreen('gallery')
    }, 3700)

    return () => window.clearTimeout(timer)
  }, [screen])

  const beginJourney = () => setScreen('story')

  const generateMuseum = () => {
    if (!story.trim()) {
      setStoryError('Add a moment or dream to begin your collection.')
      return
    }

    setStoryError('')
    setScreen('generation')
  }

  const openLife = (life, tab = 'letter') => {
    setSelectedLife(life)
    setDetailTab(tab)
    setScreen('detail')
  }

  const startAgain = () => {
    setStory('')
    setStoryError('')
    setSelectedLife(alternateLives[0])
    setGalleryTab('lives')
    setPossibilitiesFrom('detail')
    setScreen('landing')
  }

  return (
    <main className="museum-app">
      {screen === 'landing' && <LandingScreen onBegin={beginJourney} />}
      {screen === 'story' && (
        <StoryScreen
          story={story}
          error={storyError}
          onStoryChange={(value) => {
            setStory(value)
            if (storyError) setStoryError('')
          }}
          onBack={() => setScreen('landing')}
          onGenerate={generateMuseum}
        />
      )}
      {screen === 'generation' && <GenerationScreen />}
      {screen === 'gallery' && (
        <GalleryScreen
          activeTab={galleryTab}
          onTabChange={setGalleryTab}
          onSelectLife={openLife}
          onBack={() => setScreen('story')}
          onPossibilities={() => {
            setPossibilitiesFrom('gallery')
            setScreen('possibilities')
          }}
        />
      )}
      {screen === 'detail' && (
        <DetailScreen
          life={selectedLife}
          activeTab={detailTab}
          onTabChange={setDetailTab}
          onBack={() => setScreen('gallery')}
          onContinue={() => {
            setPossibilitiesFrom('detail')
            setScreen('possibilities')
          }}
        />
      )}
      {screen === 'possibilities' && (
        <PossibilitiesScreen
          onExploreAgain={startAgain}
          onBack={() => setScreen(possibilitiesFrom)}
        />
      )}
    </main>
  )
}

export default App
