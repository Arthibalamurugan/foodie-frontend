import { Component } from "react";
import { Skeleton } from "./ui/UIComponents.jsx";

export class LazyChunkBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <section role="alert" className="lazy-chunk-error">
        <p>This section could not be loaded.</p>
        <button type="button" onClick={() => window.location.reload()}>Retry loading</button>
      </section>;
    }
    return this.props.children;
  }
}

export function LazyChunkSkeleton({ label = "Loading section" }) {
  return <section className="lazy-chunk-skeleton" role="status" aria-label={label}>
    <Skeleton variant="text" />
    <Skeleton variant="card" />
  </section>;
}
