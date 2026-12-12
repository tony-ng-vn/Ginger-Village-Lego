import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class CanvasErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Unable to initialize 3D WebGL scene.',
    };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error captured cleanly by boundary fallback UI
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) return this.props.fallback;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'linear-gradient(180deg, #121c38, #27345b)',
            color: '#fffaf0',
            padding: 24,
            textAlign: 'center',
          }}
        >
          <div style={{ maxWidth: 420 }}>
            <h2 style={{ marginTop: 0 }}>
              {this.props.fallbackTitle ?? '3D View Unavailable'}
            </h2>
            <p style={{ opacity: 0.88 }}>{this.state.message}</p>
            <p style={{ opacity: 0.72, fontSize: '0.88rem' }}>
              You can still use the HUD controls or try refreshing with WebGL enabled.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
