import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata = {
  title: "MOSS CRM",
  description: "Sistema de Control de Suscripciones y Stock",
  appleWebApp: { capable: true, title: "MOSS", statusBarStyle: "black-translucent" },
};

export const viewport = {
  themeColor: "#000000",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={inter.variable} suppressHydrationWarning>
      <head>
        {/* Limpiador automático contra extensiones (Bitdefender / Adblock) que rompen Next.js */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                const limpiarAtributosBasura = () => {
                  document.querySelectorAll('[bis_skin_checked], [bis_register]').forEach(el => {
                    el.removeAttribute('bis_skin_checked');
                    el.removeAttribute('bis_register');
                  });
                };
                limpiarAtributosBasura();
                const obs = new MutationObserver(limpiarAtributosBasura);
                obs.observe(document.documentElement, { attributes: true, childList: true, subtree: true, attributeFilter: ['bis_skin_checked', 'bis_register'] });
                // Solo hace falta mientras React hidrata la página: luego se apaga para no gastar recursos
                window.addEventListener('load', function () {
                  setTimeout(function () { limpiarAtributosBasura(); obs.disconnect(); }, 8000);
                });
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}