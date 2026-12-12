import React from 'react';
import { electronService } from '../../services/electron.service';
import ErrorBoundaryFallback from '../error-boundary-fallback/ErrorBoundaryFallback';

type Props = { children?: React.ReactNode };

type State = {
  failure: { error: unknown; componentStack: string | null } | null;
};

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { failure: null };

  static getDerivedStateFromError(error: unknown): State {
    return { failure: { error, componentStack: null } };
  }

  componentDidCatch(error: unknown, { componentStack }: React.ErrorInfo) {
    electronService.log.error('React render failed.', componentStack);
    this.setState({ failure: { error, componentStack: componentStack ?? null } });
  }

  render() {
    const { failure } = this.state;
    return failure ? <ErrorBoundaryFallback {...failure} /> : this.props.children;
  }
}
