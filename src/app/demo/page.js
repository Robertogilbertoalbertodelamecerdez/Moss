import DemoCargador from "@/components/demo/DemoCargador";
import "./demo.css";

export const metadata = {
  title: "Demo CRM · Prueba el sistema con tu marca",
  description: "Prueba un CRM para vender cuentas y suscripciones: ventas, stock, renovaciones, directorio y estadísticas, con tu nombre y tu logo."
};

export default function PaginaDemo() {
  return <DemoCargador />;
}
