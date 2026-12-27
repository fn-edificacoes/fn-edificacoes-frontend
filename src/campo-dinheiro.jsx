/* ============================================================
   Campo de dinheiro — um só, para o sistema inteiro
   ============================================================
   Pedido da auditoria de 26/12/2026: cada tela lia o que se digitava de um jeito, e o mesmo "1.500"
   virava R$ 1,50 numa e R$ 1.500,00 em outra. Aqui a pessoa digita como quiser (1500, 1.500, 1500,50,
   1500.50), vê embaixo o valor que o sistema entendeu enquanto digita, e o campo se arruma ao sair.

   "valor" é número, ou null para vazio. "aoMudar" devolve número, null (vazio) ou NaN (não deu para
   entender: o campo fica vermelho, e quem salva precisa recusar — Number.isNaN).
   Com "unidade" (km, por exemplo) o campo serve para outra quantidade, com a mesma leitura do ponto. */
import React, { useEffect, useRef, useState } from "react";
import { arred, lerValor, reais, textoDoValor } from "./dinheiro.js";

const AZUL_MARINHO = "#12335B";
const VERMELHO = "#C62828";
/* O que é do lugar onde o campo mora vai para a moldura; o resto, para o campo. */
const DA_MOLDURA = ["width", "minWidth", "maxWidth", "margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "flex", "gridColumn", "justifySelf", "alignSelf"];

export default function CampoDinheiro({ valor, aoMudar, style = {}, unidade = null, placeholder, ...resto }) {
  const opcoes = { centavos: !unidade };
  const [texto, setTexto] = useState(() => textoDoValor(valor, opcoes));
  const [digitando, setDigitando] = useState(false);
  /* O último valor que saiu daqui: quando o de fora é outro, alguém mudou (a sugestão chegou, outra
     pessoa salvou, o formulário foi limpo) e o campo acompanha. */
  const enviado = useRef(valor);
  useEffect(() => {
    if (Object.is(valor, enviado.current) || (valor == null && enviado.current == null)) return;
    enviado.current = valor;
    setTexto(textoDoValor(valor, opcoes));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  const lido = lerValor(texto);
  const invalido = Number.isNaN(lido) || lido < 0;
  const mudar = (t) => {
    setTexto(t);
    const n = lerValor(t);
    const novo = n == null ? null : Number.isNaN(n) || n < 0 ? NaN : arred(n);
    enviado.current = novo;
    aoMudar(novo);
  };
  const entendido = lido == null || invalido ? "" : unidade ? `${textoDoValor(lido, opcoes)} ${unidade}` : reais(lido);
  const mostraEntendido = digitando && entendido && texto.trim() !== textoDoValor(lido, opcoes);

  const moldura = { position: "relative", display: "block", width: "100%", minWidth: 0 };
  const campo = {};
  Object.entries(style).forEach(([k, v]) => { (DA_MOLDURA.includes(k) ? moldura : campo)[k] = v; });
  return (
    <span style={moldura}>
      <input type="text" inputMode="decimal" autoComplete="off" value={texto} placeholder={placeholder ?? (unidade ? "" : "0,00")}
        aria-invalid={invalido || undefined}
        {...resto}
        style={{ ...campo, width: "100%", boxSizing: "border-box", ...(invalido ? { border: `1px solid ${VERMELHO}` } : {}) }}
        onFocus={(e) => { setDigitando(true); resto.onFocus?.(e); }}
        onChange={(e) => mudar(e.target.value)}
        onBlur={(e) => { setDigitando(false); if (!invalido) setTexto(textoDoValor(lido, opcoes)); resto.onBlur?.(e); }} />
      {(invalido || mostraEntendido) && (
        <span role="status" style={{
          position: "absolute", top: "calc(100% + 3px)", left: 0, zIndex: 6, pointerEvents: "none", whiteSpace: "nowrap",
          background: invalido ? VERMELHO : AZUL_MARINHO, color: "#fff", borderRadius: 6, padding: "3px 8px", fontSize: 11.5, fontWeight: 700,
        }}>
          {invalido ? `Não entendi. Digite assim: ${unidade ? "1.500" : "1.500,00"}` : `= ${entendido}`}
        </span>
      )}
    </span>
  );
}
