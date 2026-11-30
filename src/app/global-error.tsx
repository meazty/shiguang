"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          background: "#f7f5f0",
          color: "#1f1f1f",
          fontFamily:
            "Inter, 'Noto Sans SC', system-ui, -apple-system, Segoe UI, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            textAlign: "center",
            border: "1px solid #e3ded4",
            borderRadius: 10,
            background: "#ffffff",
            padding: 28,
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: 11.5,
              letterSpacing: "0.18em",
              color: "#9a948a",
            }}
          >
            严重错误
          </p>
          <h1 style={{ margin: "12px 0 0", fontSize: 19, fontWeight: 600 }}>
            应用遇到了无法恢复的错误
          </h1>
          <p
            style={{
              margin: "8px 0 0",
              fontSize: 13,
              lineHeight: 1.6,
              color: "#6b665e",
            }}
          >
            请刷新页面重试。如果反复出现，请检查服务是否正常运行。
          </p>
          {error.digest && (
            <p
              style={{
                margin: "8px 0 0",
                fontSize: 11,
                color: "#9a948a",
                fontFamily: "ui-monospace, SFMono-Regular, monospace",
              }}
            >
              错误码 {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 24,
              height: 36,
              padding: "0 18px",
              border: "none",
              borderRadius: 6,
              background: "#2f6f63",
              color: "#ffffff",
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            重试
          </button>
        </div>
      </body>
    </html>
  );
}
