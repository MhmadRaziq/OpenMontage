import { Component, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error("[ErrorBoundary] Unhandled error:", error, errorInfo);
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            padding: "24px",
            textAlign: "center",
            fontFamily: "inherit",
          }}
        >
          <h1 style={{ fontSize: "20px", marginBottom: "12px", color: "var(--color-text-primary, #1a1a1a)" }}>
            حدث خطأ غير متوقع في عرض الصفحة.
          </h1>
          <p style={{ fontSize: "14px", marginBottom: "24px", color: "var(--color-text-secondary, #666)" }}>
            يمكنك إعادة تحميل الصفحة للمحاولة مرة أخرى.
          </p>
          <button
            onClick={this.handleReload}
            style={{
              padding: "10px 24px",
              fontSize: "14px",
              borderRadius: "8px",
              border: "none",
              background: "var(--color-primary, #0F714B)",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            إعادة تحميل الصفحة
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
