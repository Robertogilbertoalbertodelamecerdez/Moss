import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
import "./estilo-moss.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });

export const metadata = {
  title: "MOSS CRM",
  description: "Sistema de Control de Suscripciones y Stock",
  appleWebApp: { capable: true, title: "MOSS", statusBarStyle: "default" },
};

export const viewport = {
  themeColor: "#e3f4f0",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${figtree.variable} ${bricolage.variable}`} suppressHydrationWarning>
      <head>
        {/* Aplica el modo oscuro guardado antes de pintar la página */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("moss_tema")==="noche")document.documentElement.classList.add("noche")}catch(e){}`,
          }}
        />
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