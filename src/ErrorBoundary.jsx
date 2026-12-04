import React from 'react';

// Catches any error thrown while rendering, so a bug in one screen shows a
// "reload" message instead of a blank white page.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('App crashed:', error, info?.componentStack);
  }

  reload = () => {
    // Drop the #tab so the app reopens on its home screen.
    window.location.hash = '';
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#f8fafc' }}>
        <div style={{ maxWidth: 360, width: '100%', background: '#fff', border: '2px solid #e2e8f0', borderRadius: 24, padding: 24, textAlign: 'center' }}>
          <div dir="rtl" lang="ur" style={{ fontFamily: "'Noto Nastaliq Urdu', serif", fontSize: 22, lineHeight: 2, fontWeight: 700, color: '#0f172a' }}>
            کچھ غلط ہو گیا
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#334155', marginTop: 4 }}>Something went wrong</div>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 8 }}>Your saved data is safe. Tap reload to continue.</div>
          <button onClick={this.reload}
            style={{ marginTop: 20, width: '100%', padding: '14px 16px', borderRadius: 16, border: 0, background: '#1d4ed8', color: '#fff', fontSize: 16, fontWeight: 800 }}>
            دوبارہ لوڈ کریں · Reload
          </button>
          <div dir="ltr" style={{ marginTop: 16, fontSize: 11, color: '#94a3b8', wordBreak: 'break-word' }}>
            {String(this.state.error?.message || this.state.error)}
          </div>
        </div>
      </div>
    );
  }
}
