import BrandMark from './BrandMark.jsx'
import Icon from './Icon.jsx'

function ScreenHeader({ onBack, backLabel = 'Back to the beginning', eyebrow = 'A PERSONAL EXHIBITION' }) {
  return (
    <header className="screen-header">
      <button className="back-link" type="button" onClick={onBack}>
        <Icon name="arrow-left" size={17} />
        <span>{backLabel}</span>
      </button>
      <BrandMark compact />
      <span className="screen-header__eyebrow">{eyebrow}</span>
    </header>
  )
}

export default ScreenHeader
