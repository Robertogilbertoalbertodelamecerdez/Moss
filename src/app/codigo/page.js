import CodigoCliente from "@/components/CodigoCliente";

export const metadata = {
  title: "Tu código de acceso",
  description: "Código para iniciar sesión en tu cuenta",
  robots: { index: false, follow: false },
  referrer: "no-referrer"
};

export default function PaginaCodigo() {
  return <CodigoCliente />;
}
