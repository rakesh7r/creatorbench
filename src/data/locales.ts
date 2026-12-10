import type { LocaleCode } from "@/types/workbench";

export interface LocaleStrings {
  code: LocaleCode;
  label: string;
  navOverview: string;
  navRecent: string;
  navShortcuts: string;
  searchPlaceholder: string;
  statusPill: string;
  heroPillOne: string;
  heroPillTwo: string;
  heroTitleStart: string;
  heroTitleHighlight: string;
  heroTitleEnd: string;
  heroSubtitle: string;
  ctaPrimary: string;
  ctaSecondary: string;
  dropzoneTitle: string;
  dropzoneHint: string;
  bentoTitle: string;
  bentoSubtitle: string;
  sidebarCta: string;
}

export const LOCALES: Record<LocaleCode, LocaleStrings> = {
  en: {
    code: "en",
    label: "EN",
    navOverview: "Workbench",
    navRecent: "Recent",
    navShortcuts: "Shortcuts",
    searchPlaceholder: "Search tools...",
    statusPill: "Local · Zero Upload",
    heroPillOne: "100% Browser-Only",
    heroPillTwo: "No Backend · No Tracking",
    heroTitleStart: "Everyday utilities that run ",
    heroTitleHighlight: "strictly local",
    heroTitleEnd: " in your browser.",
    heroSubtitle:
      "Compress images, scrub EXIF metadata, inspect JWTs, format JSON, and diff text with zero server round-trips. Your files never leave this tab.",
    ctaPrimary: "Open Image Optimizer",
    ctaSecondary: "Browse All Tools",
    dropzoneTitle: "Drop an image or paste JSON / JWT anywhere",
    dropzoneHint: "Auto-routes to the matching local tool in milliseconds.",
    bentoTitle: "Quick Tools",
    bentoSubtitle: "6 offline-ready utilities",
    sidebarCta: "New Quick Drop",
  },
  es: {
    code: "es",
    label: "ES",
    navOverview: "Inicio",
    navRecent: "Recientes",
    navShortcuts: "Atajos",
    searchPlaceholder: "Buscar herramientas...",
    statusPill: "Local · Sin Subidas",
    heroPillOne: "100% en Navegador",
    heroPillTwo: "Sin Servidor",
    heroTitleStart: "Utilidades diarias que corren ",
    heroTitleHighlight: "100% local",
    heroTitleEnd: " en tu navegador.",
    heroSubtitle:
      "Comprime imágenes, limpia EXIF, inspecciona JWT y formatea JSON sin enviar nada a un servidor. Tus archivos nunca salen de esta pestaña.",
    ctaPrimary: "Abrir Optimizador",
    ctaSecondary: "Ver Herramientas",
    dropzoneTitle: "Suelta una imagen o pega JSON / JWT aquí",
    dropzoneHint: "Detecta y abre automáticamente la herramienta correcta.",
    bentoTitle: "Herramientas",
    bentoSubtitle: "6 utilidades sin conexión",
    sidebarCta: "Nueva Entrada",
  },
  de: {
    code: "de",
    label: "DE",
    navOverview: "Werkbank",
    navRecent: "Verlauf",
    navShortcuts: "Kürzel",
    searchPlaceholder: "Tools suchen...",
    statusPill: "Lokal · Kein Upload",
    heroPillOne: "100% Browser-Lokal",
    heroPillTwo: "Kein Backend",
    heroTitleStart: "Tägliche Tools, die ",
    heroTitleHighlight: "rein lokal",
    heroTitleEnd: " im Browser laufen.",
    heroSubtitle:
      "Bilder komprimieren, EXIF entfernen, JWTs prüfen und JSON formatieren — ganz ohne Server. Deine Dateien verlassen diesen Tab nie.",
    ctaPrimary: "Bild-Optimierer öffnen",
    ctaSecondary: "Alle Tools",
    dropzoneTitle: "Bild ablegen oder JSON / JWT einfügen",
    dropzoneHint: "Leitet automatisch an das passende lokale Tool weiter.",
    bentoTitle: "Schnellzugriff",
    bentoSubtitle: "6 Offline-Utilities",
    sidebarCta: "Neuer Schnellstart",
  },
  ja: {
    code: "ja",
    label: "JA",
    navOverview: "ワークベンチ",
    navRecent: "履歴",
    navShortcuts: "ショートカット",
    searchPlaceholder: "ツールを検索...",
    statusPill: "ローカル · 送信なし",
    heroPillOne: "ブラウザ完結",
    heroPillTwo: "サーバー不要",
    heroTitleStart: "ブラウザ内で",
    heroTitleHighlight: "完全ローカル",
    heroTitleEnd: "に動くユーティリティ。",
    heroSubtitle:
      "画像圧縮、EXIF削除、JWT検証、JSON整形をサーバー通信なしで実行。ファイルはこのタブの外へ一切送信されません。",
    ctaPrimary: "画像圧縮を開く",
    ctaSecondary: "ツール一覧",
    dropzoneTitle: "画像をドロップ、または JSON / JWT を貼り付け",
    dropzoneHint: "形式を自動判定して最適なツールを開きます。",
    bentoTitle: "クイックツール",
    bentoSubtitle: "6つのオフラインツール",
    sidebarCta: "クイックドロップ",
  },
};
