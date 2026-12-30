import Icon from './Icon.jsx'

function AccountBar({ user, onOpenAuth, onSignOut, className = '' }) {
  if (user?.status === 'loading') {
    return null
  }

  if (user?.status === 'authenticated') {
    const displayLabel = user.username || user.callName || user.email
    const avatarInitial = (user.callName || user.username || user.email || 'M')
      .slice(0, 1)
      .toUpperCase()
    const tooltip = [user.callName, user.username && `@${user.username}`, user.email]
      .filter(Boolean)
      .join(' · ')

    return (
      <div className={`account-pill ${className}`.trim()}>
        <span className="account-pill__avatar" aria-hidden="true">
          {avatarInitial}
        </span>
        <span className="account-pill__email" title={tooltip}>
          {displayLabel}
        </span>
        <button
          className="account-pill__action"
          type="button"
          onClick={onSignOut}
          title="Sign out"
        >
          Sign out
        </button>
      </div>
    )
  }

  return (
    <button className="account-trigger" type="button" onClick={onOpenAuth}>
      <Icon name="sparkle" size={13} />
      <span>Sign In</span>
    </button>
  )
}

export default AccountBar
