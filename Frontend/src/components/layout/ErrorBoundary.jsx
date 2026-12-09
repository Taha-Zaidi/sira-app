import { Component } from 'react'
import { ErrorState } from '../ui'

// Ek page crash ho to poori app safed nahi hoti: sirf woh hissa error dikhata hai
export class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }

  componentDidCatch(error, info) {
    console.error('[ui] page crashed', error, info?.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="panel">
          <ErrorState
            error={{ message: 'Something on this page broke. Reload to try again; if it keeps happening, share the browser console output with the developer.' }}
            onRetry={() => window.location.reload()}
          />
        </div>
      )
    }
    return this.props.children
  }
}
