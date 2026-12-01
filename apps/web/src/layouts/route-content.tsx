import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';
import { Outlet } from 'react-router';

class RouteErrorBoundary extends Component<{ children: ReactNode; path: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: Readonly<{ path: string }>) {
    if (this.state.failed && previous.path !== this.props.path) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="card catalog-empty" role="alert">
      <h1>Couldn’t load this page</h1>
      <p>Reload to reconnect to the workspace and get the latest version.</p>
      <button className="button-primary" onClick={() => window.location.reload()}>Reload page</button>
    </section>;
  }
}

export function RouteContent({ path, title }: { path: string; title: string }) {
  return <RouteErrorBoundary path={path}>
    <Suspense fallback={<p className="catalog-empty" role="status">Loading {title.toLowerCase()}…</p>}>
      <Outlet />
    </Suspense>
  </RouteErrorBoundary>;
}
