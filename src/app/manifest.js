// Permite instalar MOSS como app en el celular o la computadora
export default function manifest() {
  return {
    name: "MOSS CRM",
    short_name: "MOSS",
    description: "Control de suscripciones, stock y ventas",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    lang: "es",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
}
