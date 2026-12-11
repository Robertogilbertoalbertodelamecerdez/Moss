import { ImageResponse } from "next/og";

// Logo MOSS: "M" negra sobre cuadro verde fosforescente, fondo negro
export function iconoMoss(tam) {
  const cuadro = Math.round(tam * 0.72);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#000000"
        }}
      >
        <div
          style={{
            width: cuadro,
            height: cuadro,
            borderRadius: Math.round(cuadro * 0.24),
            background: "#66FF00",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#000000",
            fontSize: Math.round(cuadro * 0.62),
            fontWeight: 900,
            boxShadow: "0 0 40px rgba(102,255,0,0.6)"
          }}
        >
          M
        </div>
      </div>
    ),
    { width: tam, height: tam }
  );
}
