import * as Sentry from "@sentry/browser";

type MonitoringContext = Record<string, string | number | boolean | null>;
type MonitoringLevel = "info" | "warning" | "error";

const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
export const monitoringEnabled = Boolean(dsn);

function withoutQueryString(value: string): string {
  try {
    const url = new URL(value, window.location.origin);
    return `${url.origin}${url.pathname}`;
  } catch {
    return value.split(/[?#]/, 1)[0] ?? "unknown";
  }
}

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: `${__APP_RELEASE__}+${__APP_COMMIT__.slice(0, 8)}`,
    maxBreadcrumbs: 40,
    beforeBreadcrumb(breadcrumb) {
      if (!breadcrumb.data) return breadcrumb;
      const data = { ...breadcrumb.data };
      for (const key of ["url", "from", "to", "requestUrl"]) {
        if (typeof data[key] === "string") data[key] = withoutQueryString(data[key]);
      }
      return { ...breadcrumb, data };
    },
    beforeSend(event) {
      if (event.request?.url) {
        event.request.url = withoutQueryString(event.request.url);
      }
      if (event.request?.headers) {
        const safeHeaders = Object.fromEntries(
          Object.entries(event.request.headers).filter(([name]) =>
            !["authorization", "cookie", "set-cookie", "x-api-key"].includes(name.toLowerCase()),
          ),
        );
        event.request.headers = safeHeaders;
      }
      return event;
    },
  });

  Sentry.setTag("application", "solar-system-explorer");
  Sentry.setTag("application.release", __APP_RELEASE__);
  Sentry.setTag("deployment.commit", __APP_COMMIT__);

  // Resource load failures do not consistently produce Error objects, so they
  // need a capture-phase listener in addition to Sentry's global error hooks.
  window.addEventListener("error", (event: Event) => {
    const target = event.target;
    if (!(target instanceof HTMLScriptElement
      || target instanceof HTMLLinkElement
      || target instanceof HTMLImageElement
      || target instanceof HTMLSourceElement)) return;

    const rawUrl = target instanceof HTMLLinkElement
      ? target.href
      : target instanceof HTMLImageElement
        ? target.currentSrc || target.src
        : target.src;
    if (!rawUrl) return;

    const parsedUrl = new URL(rawUrl, window.location.href);
    const assetPath = parsedUrl.origin === window.location.origin
      ? parsedUrl.pathname
      : `${parsedUrl.origin}${parsedUrl.pathname}`;
    const element = target.tagName.toLowerCase();

    Sentry.withScope((scope) => {
      scope.setLevel("error");
      scope.setTag("failure.type", "asset-load");
      scope.setTag("asset.element", element);
      scope.setFingerprint(["asset-load", element, assetPath]);
      scope.setContext("asset", {
        path: assetPath,
        origin: parsedUrl.origin === window.location.origin ? "same-origin" : parsedUrl.origin,
      });
      Sentry.captureMessage("A page asset failed to load");
    });
  }, true);
}

function asError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new Error(typeof error === "string" ? error : "An unknown operational error occurred.");
}

export function reportOperationalException(
  error: unknown,
  tags: Record<string, string>,
  context?: MonitoringContext,
): void {
  if (!monitoringEnabled) return;
  Sentry.withScope((scope) => {
    for (const [name, value] of Object.entries(tags)) scope.setTag(name, value);
    if (context) scope.setContext("diagnostics", context);
    Sentry.captureException(asError(error));
  });
}

export function reportOperationalMessage(
  message: string,
  level: MonitoringLevel,
  tags: Record<string, string>,
  context?: MonitoringContext,
): void {
  if (!monitoringEnabled) return;
  Sentry.withScope((scope) => {
    for (const [name, value] of Object.entries(tags)) scope.setTag(name, value);
    if (context) scope.setContext("diagnostics", context);
    Sentry.captureMessage(message, level);
  });
}
