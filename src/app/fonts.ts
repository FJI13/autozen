import localFont from "next/font/local";

// Polices de l'identité AUTOZEN (assets/IDENTITE.md), auto-hébergées.
export const bebas = localFont({
  src: "./fonts/BebasNeue-Regular.woff2",
  weight: "400",
  variable: "--police-bebas",
  display: "swap",
});

export const caslon = localFont({
  src: "./fonts/LibreCaslonText-Italic.woff2",
  weight: "400",
  style: "italic",
  variable: "--police-caslon",
  display: "swap",
});

export const satoshi = localFont({
  src: [
    { path: "./fonts/Satoshi-Variable.woff2", weight: "300 900", style: "normal" },
    { path: "./fonts/Satoshi-VariableItalic.woff2", weight: "300 900", style: "italic" },
  ],
  variable: "--police-satoshi",
  display: "swap",
});
