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
    navOverview: "Studio",
    navRecent: "Recent",
    navShortcuts: "Shortcuts",
    searchPlaceholder: "Search creator tools...",
    statusPill: "Local · Zero Watermark",
    heroPillOne: "100% Browser-Only",
    heroPillTwo: "No Login · No Uploads",
    heroTitleStart: "Fast studio tools built for ",
    heroTitleHighlight: "indie creators",
    heroTitleEnd: " — strictly local.",
    heroSubtitle:
      "Frame screenshots, resize for YouTube & Reels, extract thumbnail palettes, split threads, and scrub EXIF metadata with zero server round-trips. Your unreleased work never leaves this tab.",
    ctaPrimary: "Open Beautifier",
    ctaSecondary: "All Studio Tools",
    dropzoneTitle: "Drop a screenshot, thumbnail, or paste a draft",
    dropzoneHint: "Auto-routes images to Screenshot Beautifier and text to Thread Splitter.",
    bentoTitle: "Creator Toolkit",
    bentoSubtitle: "6 zero-upload utilities",
    sidebarCta: "New Quick Drop",
  },
  es: {
    code: "es",
    label: "ES",
    navOverview: "Estudio",
    navRecent: "Recientes",
    navShortcuts: "Atajos",
    searchPlaceholder: "Buscar herramientas...",
    statusPill: "Local · Sin Marcas",
    heroPillOne: "100% en Navegador",
    heroPillTwo: "Sin Registro",
    heroTitleStart: "Herramientas rápidas para ",
    heroTitleHighlight: "creadores",
    heroTitleEnd: " — 100% local.",
    heroSubtitle:
      "Enmarca capturas, redimensiona para YouTube y Reels, extrae paletas y divide hilos sin subir tus archivos a ningún servidor.",
    ctaPrimary: "Abrir Embellecedor",
    ctaSecondary: "Ver Herramientas",
    dropzoneTitle: "Suelta una captura o pega un borrador aquí",
    dropzoneHint: "Enruta imágenes al Embellecedor y texto al Divisor de Hilos.",
    bentoTitle: "Kit de Creador",
    bentoSubtitle: "6 utilidades sin conexión",
    sidebarCta: "Nueva Entrada",
  },
  de: {
    code: "de",
    label: "DE",
    navOverview: "Studio",
    navRecent: "Verlauf",
    navShortcuts: "Kürzel",
    searchPlaceholder: "Creator-Tools suchen...",
    statusPill: "Lokal · Kein Upload",
    heroPillOne: "100% Browser-Lokal",
    heroPillTwo: "Kein Login",
    heroTitleStart: "Schnelle Studio-Tools für ",
    heroTitleHighlight: "Creator",
    heroTitleEnd: " — rein lokal.",
    heroSubtitle:
      "Screenshots rahmen, für YouTube & Reels zuschneiden, Farbpaletten extrahieren und Threads formatieren — ganz ohne Server.",
    ctaPrimary: "Beautifier öffnen",
    ctaSecondary: "Alle Studio-Tools",
    dropzoneTitle: "Screenshot ablegen oder Entwurf einfügen",
    dropzoneHint: "Leitet Bilder und Texte automatisch an das passende Tool weiter.",
    bentoTitle: "Creator-Toolkit",
    bentoSubtitle: "6 Offline-Utilities",
    sidebarCta: "Neuer Schnellstart",
  },
  ja: {
    code: "ja",
    label: "JA",
    navOverview: "スタジオ",
    navRecent: "履歴",
    navShortcuts: "ショートカット",
    searchPlaceholder: "ツールを検索...",
    statusPill: "ローカル · 透かしなし",
    heroPillOne: "ブラウザ完結",
    heroPillTwo: "ログイン不要",
    heroTitleStart: "クリエイターのための",
    heroTitleHighlight: "完全ローカル",
    heroTitleEnd: "スタジオ。",
    heroSubtitle:
      "スクショ装飾、YouTube/Reelsリサイズ、配色抽出、スレッド分割、EXIF削除をすべてブラウザ内で完結。未公開素材も安心です。",
    ctaPrimary: "装飾ツールを開く",
    ctaSecondary: "ツール一覧",
    dropzoneTitle: "スクショ・画像をドロップ、または文章を貼り付け",
    dropzoneHint: "画像とテキストを自動判定して最適なツールを開きます。",
    bentoTitle: "クリエイターツール",
    bentoSubtitle: "6つのオフラインツール",
    sidebarCta: "クイックドロップ",
  },
};
