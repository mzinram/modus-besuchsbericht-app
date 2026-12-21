import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Notice } from './ui';

interface Props {
  children: ReactNode;
  title?: string;
}

/** Fängt Darstellungsfehler ab, damit nie ein weißer Bildschirm entsteht. */
export class ErrorBoundary extends Component<Props, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Darstellungsfehler', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Notice
        tone="danger"
        title={this.props.title ?? 'Hier ist etwas schiefgelaufen'}
        action={<Button size="sm" variant="secondary" onClick={() => this.setState({ error: undefined })}>Erneut versuchen</Button>}
      >
        {this.state.error.message}
      </Notice>
    );
  }
}
