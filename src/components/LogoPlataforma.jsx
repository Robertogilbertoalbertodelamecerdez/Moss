const ARTE = [[/netflix/i, "netflix"], [/disney/i, "disney"], [/max|hbo/i, "max"], [/prime/i, "prime"], [/crunchy/i, "crunchy"], [/flujo/i, "flujo"], [/iptv/i, "iptv"], [/spotify/i, "spotify"], [/youtube/i, "youtube"], [/gpt/i, "chatgpt"], [/claude/i, "claude"], [/gemini/i, "gemini"], [/canva/i, "canva"], [/capcut/i, "capcut"]];
export default function LogoPlataforma({ nombre = "" }) {
  const arte = ARTE.find(([r]) => r.test(nombre));
  // eslint-disable-next-line @next/next/no-img-element -- miniatura estática
  return arte ? <img className="v-logo" alt="" src={`/platforms/${arte[1]}.webp`} /> : <span className="v-logo">{nombre.slice(0, 1)}</span>;
}
