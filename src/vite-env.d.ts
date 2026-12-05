/// <reference types="vite/client" />

interface Window {
  createAnalyticsVisitor: typeof import('universal-analytics');
}
