import type { LocaleCode } from "@/types/workbench";

export interface LocaleStrings {
  code: LocaleCode;
  label: string;
  navOverview: string;
  navRecent: string;
  navFavorites: string;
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
    navOverview: "Home",
    navRecent: "Recent",
    navFavorites: "Favorites",
    navShortcuts: "Shortcuts",
    searchPlaceholder: "Search creator tools...",
    statusPill: "Local · Zero Watermark",
    heroPillOne: "100% Browser-Only",
    heroPillTwo: "No Login · No Uploads",
    heroTitleStart: "Fast studio tools built for ",
    heroTitleHighlight: "indie creators",
    heroTitleEnd: " — strictly local.",
    heroSubtitle:
      "38 local-first tools for screenshots, background cutouts, YouTube thumbnails, video & audio editing, and PDFs — with zero server round-trips. Your unreleased work never leaves this tab.",
    ctaPrimary: "Open Beautifier",
    ctaSecondary: "All Studio Tools",
    dropzoneTitle: "Drop a screenshot, thumbnail, or paste a draft",
    dropzoneHint: "Auto-routes images to Screenshot Beautifier and text to Thread Splitter.",
    bentoTitle: "Creator Toolkit",
    bentoSubtitle: "6 flagship picks · 38 tools total",
    sidebarCta: "New Quick Drop",
  },
  es: {
    code: "es",
    label: "ES",
    navOverview: "Inicio",
    navRecent: "Recientes",
    navFavorites: "Favoritos",
    navShortcuts: "Atajos",
    searchPlaceholder: "Buscar herramientas...",
    statusPill: "Local · Sin Marcas",
    heroPillOne: "100% en Navegador",
    heroPillTwo: "Sin Registro",
    heroTitleStart: "Herramientas rápidas para ",
    heroTitleHighlight: "creadores",
    heroTitleEnd: " — 100% local.",
    heroSubtitle:
      "38 herramientas locales para capturas, recorte de fondos, miniaturas de YouTube, edición de video y audio, y PDFs — sin subir tus archivos a ningún servidor.",
    ctaPrimary: "Abrir Embellecedor",
    ctaSecondary: "Ver Herramientas",
    dropzoneTitle: "Suelta una captura o pega un borrador aquí",
    dropzoneHint: "Enruta imágenes al Embellecedor y texto al Divisor de Hilos.",
    bentoTitle: "Kit de Creador",
    bentoSubtitle: "6 destacados · 38 herramientas en total",
    sidebarCta: "Nueva Entrada",
  },
  de: {
    code: "de",
    label: "DE",
    navOverview: "Start",
    navRecent: "Verlauf",
    navFavorites: "Favoriten",
    navShortcuts: "Kürzel",
    searchPlaceholder: "Creator-Tools suchen...",
    statusPill: "Lokal · Kein Upload",
    heroPillOne: "100% Browser-Lokal",
    heroPillTwo: "Kein Login",
    heroTitleStart: "Schnelle Studio-Tools für ",
    heroTitleHighlight: "Creator",
    heroTitleEnd: " — rein lokal.",
    heroSubtitle:
      "38 lokale Tools für Screenshots, Hintergrund-Freisteller, YouTube-Thumbnails, Video- & Audiobearbeitung sowie PDFs — ganz ohne Server-Upload.",
    ctaPrimary: "Beautifier öffnen",
    ctaSecondary: "Alle Studio-Tools",
    dropzoneTitle: "Screenshot ablegen oder Entwurf einfügen",
    dropzoneHint: "Leitet Bilder und Texte automatisch an das passende Tool weiter.",
    bentoTitle: "Creator-Toolkit",
    bentoSubtitle: "6 Highlights · 38 Tools insgesamt",
    sidebarCta: "Neuer Schnellstart",
  },
  ja: {
    code: "ja",
    label: "JA",
    navOverview: "ホーム",
    navRecent: "履歴",
    navFavorites: "お気に入り",
    navShortcuts: "ショートカット",
    searchPlaceholder: "ツールを検索...",
    statusPill: "ローカル · 透かしなし",
    heroPillOne: "ブラウザ完結",
    heroPillTwo: "ログイン不要",
    heroTitleStart: "クリエイターのための",
    heroTitleHighlight: "完全ローカル",
    heroTitleEnd: "スタジオ。",
    heroSubtitle:
      "スクショ装飾、背景切り抜き、YouTubeサムネイル、動画・音声編集、PDF整理まで38のツールがブラウザ内で完結。未公開素材も外部送信ゼロで安心です。",
    ctaPrimary: "装飾ツールを開く",
    ctaSecondary: "ツール一覧",
    dropzoneTitle: "スクショ・画像をドロップ、または文章を貼り付け",
    dropzoneHint: "画像とテキストを自動判定して最適なツールを開きます。",
    bentoTitle: "クリエイターツール",
    bentoSubtitle: "厳選6ツール · 全38ツール",
    sidebarCta: "クイックドロップ",
  },
};
