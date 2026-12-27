/* ============================================================
   COBRANÇA PELO MERCADO PAGO — Pix (QR Code e "copia e cola") e link (que também aceita cartão)
   ============================================================
   Backend em src/cobrancas.js. O App.jsx só encaixa as telas e entrega o apiFetch.

   - Equipe: useCobrancaMp (gerar, cancelar e a janela do QR Code) e BlocoCobrancaMp, dentro da linha de
     cobrança de cada cliente.
   - Cliente: PagamentosDoCliente, no portal.

   Quem diz que foi pago é sempre o servidor, pelo aviso do Mercado Pago. Aqui ninguém dá baixa: a tela só
   pergunta de novo enquanto alguém está olhando para ela. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, DollarSign, Download, Link2, Loader2, QrCode, X } from "lucide-react";
import { numeroWhatsapp, primeiroNome } from "./laudo-whatsapp.jsx";
import { buscarBinario, salvarArquivo } from "./contratos.jsx";
import { reais } from "./dinheiro.js";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_BORDA = "#D8DEE7";
const VERDE = "#1B7F4B";
const VERMELHO = "#C62828";
const AMBAR = "#B26A00";

const campo = { padding: "9px 11px", border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, fontSize: 12, outline: "none", background: "#fff", fontFamily: "inherit", minWidth: 0, width: "100%" };
const linha = { display: "inline-flex", alignItems: "center", gap: 5 }; // .btn-mini não alinha ícone e texto sozinho
const leve = { background: "#fff", color: AZUL_MEDIO, border: `1px solid ${AZUL_MEDIO}`, textDecoration: "none" };
const perigo = { ...linha, background: "#fff", color: VERMELHO, border: "1px solid #f3b9b9" };
const whats = { background: VERDE, textDecoration: "none" };

/* Data sem hora ("2026-12-27") é meia-noite de Londres: no Brasil ainda era o dia anterior. */
const dia = (instante) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(instante) ? `${instante}T12:00:00` : instante).toLocaleDateString("pt-BR");
const hora = (instante) => new Date(instante).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const linkWhats = (telefone, texto) => { const n = numeroWhatsapp(telefone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : ""; };

/* "Vistoria de entrega de chaves — Residencial X" → "da vistoria de entrega de chaves". Só a primeira letra
   muda: "Documentação ART/TRT" inteira em minúscula virava "art/trt". */
function doServico(cobranca, restante) {
  const servico = String(cobranca.descricao || "vistoria").split(" — ")[0];
  return `${restante ? "do restante " : ""}da ${servico.charAt(0).toLowerCase()}${servico.slice(1)}`;
}

/* O que vai no WhatsApp. No Pix, o endereço é a página do Mercado Pago com o QR Code e o botão de copiar;
   o código sozinho vai em outra mensagem, porque no celular se copia a mensagem inteira. */
export function mensagemDeCobranca(cobranca, { nome, restante = false } = {}) {
  const quem = primeiroNome(nome);
  const ola = `Olá${quem ? `, ${quem}` : ""}! Aqui é da FN Edificações.`;
  const fim = "Assim que o pagamento cair, ele aparece como pago no seu portal. Obrigado!";
  if (cobranca.tipo !== "pix") {
    return `${ola} Segue o link para pagamento ${doServico(cobranca, restante)} (${reais(cobranca.valor)}), por Pix ou cartão:\n${cobranca.link}\n\n${fim}`;
  }
  const prazo = cobranca.expiraEm ? `, para pagar até ${dia(cobranca.expiraEm)}` : "";
  const comoPagar = cobranca.link
    ? `:\n${cobranca.link}\n\nNesse endereço você vê o QR Code e copia o código do Pix.`
    : ". O código vai na próxima mensagem: copie e cole no aplicativo do seu banco, em Pix › Copia e Cola.";
  return `${ola} Segue o Pix ${doServico(cobranca, restante)} (${reais(cobranca.valor)})${prazo}${comoPagar} ${fim}`;
}

async function copiarTexto(texto, notify, oQue) {
  try { await navigator.clipboard.writeText(texto); notify(`${oQue} copiado ✓`); return true; }
  catch { notify("Não foi possível copiar — selecione o texto e copie à mão."); return false; }
}

/* O comprovante em PDF do que entrou pelo Mercado Pago (src/comprovante-mp.js no backend), achado pelo número do
   pagamento. Para a equipe são dois: o da FN, com a tarifa e o que caiu na conta, e o que vai para o cliente. Baixa
   em vez de abrir: é um arquivo para guardar ou mandar, e só assim ele sai com o nome do cliente e a data. */
export const buscarComprovante = ({ apiUrl, token, numero, doCliente }) =>
  buscarBinario({ apiUrl, token, caminho: `/api/comprovantes-mp/${numero}${doCliente ? "?para=cliente" : ""}` });
export const nomeDoComprovante = ({ nome, pagoEm, valor, doCliente }) =>
  `Comprovante${doCliente ? "" : " da FN"} - ${String(nome || "cliente").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim()} - ${pagoEm ? dia(pagoEm).replace(/\//g, "-") : "sem data"} - ${reais(valor)}.pdf`;
export function BotaoComprovante({ apiUrl, token, notify, numero, nome, pagoEm, valor, doCliente = false, rotulo = "Comprovante", dica, className = "btn-mini", style }) {
  const [baixando, setBaixando] = useState(false);
  const baixar = async () => {
    setBaixando(true);
    try { await salvarArquivo(() => buscarComprovante({ apiUrl, token, numero, doCliente }), nomeDoComprovante({ nome, pagoEm, valor, doCliente })); }
    catch (e) { notify(e.message); }
    finally { setBaixando(false); }
  };
  return (
    <button className={className} title={dica} style={{ ...linha, ...leve, ...style }} onClick={baixar} disabled={baixando}>
      {baixando ? <Loader2 size={12} className="spin" /> : <Download size={12} />} {rotulo}
    </button>
  );
}

/* ================= Equipe ================= */

/* As cobranças de todos os cadastros e o que se faz com elas. A janela do QR Code mora aqui, e não na linha
   do cliente: quando o Pix cai a linha muda de lista, e a janela sumiria antes de alguém ler "Pago". */
export function useCobrancaMp({ apiFetch, apiUrl, token, notify, ativo, gatilho, aoMudarCliente }) {
  const [cobrancas, setCobrancas] = useState([]);
  const [aberta, setAberta] = useState(null); // { cobranca, cliente, restante }

  const carregar = async () => {
    if (!ativo || !token) return;
    try { setCobrancas((await apiFetch("/api/cobrancas", { token })).cobrancas || []); } catch { /* sem cobrança não é erro */ }
  };
  useEffect(() => { carregar(); }, [gatilho, ativo]);

  const porCliente = useMemo(() => {
    const mapa = {};
    cobrancas.forEach((b) => { (mapa[b.clienteId] = mapa[b.clienteId] || []).push(b); });
    return mapa;
  }, [cobrancas]);

  /* Gerar uma tira do ar a outra que estava aberta (o servidor faz o mesmo). */
  const trocar = (nova) => setCobrancas((atual) => [nova, ...atual.filter((b) => b.id !== nova.id && !(b.clienteId === nova.clienteId && b.status === "aberta"))]);
  const atualizar = (nova) => setCobrancas((atual) => atual.map((b) => (b.id === nova.id ? { ...b, ...nova } : b)));

  const gerar = async (cliente, tipo, restante) => {
    try {
      const { cobranca } = await apiFetch("/api/cobrancas", { method: "POST", token, body: { clienteId: cliente.id, tipo } });
      trocar(cobranca);
      if (cobranca.tipo === "pix") setAberta({ cobranca, cliente, restante });
      return true;
    } catch (e) { notify(e.message); return false; }
  };
  const cancelar = async (cobranca) => {
    try {
      await apiFetch(`/api/cobrancas/${cobranca.id}/cancelar`, { method: "POST", token });
      atualizar({ id: cobranca.id, status: "cancelada" });
      notify(cobranca.tipo === "pix" ? "Pix cancelado ✓" : "Link cancelado ✓");
    } catch (e) { notify(e.message); }
  };
  const ver = async (id) => {
    const r = await apiFetch(`/api/cobrancas/${id}/detalhe`, { token });
    if (r.cliente) aoMudarCliente(r.cobranca.clienteId, r.cliente);
    return r.cobranca;
  };

  const janela = aberta && (
    <JanelaPix key={aberta.cobranca.id} {...aberta} ver={ver} aoMudar={atualizar} comprovante={{ apiUrl, token }} notify={notify} onFechar={() => setAberta(null)} />
  );
  return { porCliente, gerar, cancelar, notify, janela, mostrar: (cobranca, cliente, restante) => setAberta({ cobranca, cliente, restante }) };
}

/* O que ainda falta receber de um cliente, cobrado pelo Mercado Pago. Pix primeiro: é a menor tarifa, e o
   cliente paga sem sair do aplicativo do banco. O que já foi pago está na lista de pagamentos, e não aqui. */
export function BlocoCobrancaMp({ cliente, saldo, cobranca, mp, perguntar }) {
  const [fazendo, setFazendo] = useState("");
  const restante = saldo.recebido > 0;
  const rodar = async (qual, trabalho) => { setFazendo(qual); try { await trabalho(); } finally { setFazendo(""); } };
  const gerar = (tipo) => rodar(tipo, () => mp.gerar(cliente, tipo, restante));
  const ehPix = cobranca?.tipo === "pix";
  const cancelar = async () => {
    if (!(await perguntar({
      titulo: ehPix ? "Cancelar este Pix?" : "Cancelar este link?", cor: VERMELHO,
      mensagem: `${cliente.nome} não consegue mais pagar por ele. Você pode gerar outro quando quiser.`,
      confirmar: ehPix ? "Cancelar o Pix" : "Cancelar o link",
    }))) return;
    await rodar("cancelar", () => mp.cancelar(cobranca));
  };
  const icone = (qual, Icone) => (fazendo === qual ? <Loader2 size={14} className="spin" /> : <Icone size={14} />);
  const hrefWhats = cobranca ? linkWhats(cliente.telefone, mensagemDeCobranca(cobranca, { nome: cliente.nome, restante })) : "";

  if (!cobranca || cobranca.vencida) {
    return (
      <div style={{ background: "#F6F9FD", border: `1px dashed ${AZUL_MEDIO}`, borderRadius: 8, padding: "10px 12px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, color: "#4a5a70", flex: 1, minWidth: 220 }}>
          {cobranca?.vencida && <strong style={{ color: AMBAR, display: "block" }}>O Pix de {reais(cobranca.valor)} venceu em {dia(cobranca.expiraEm)} sem pagamento.</strong>}
          Cobre <strong>{reais(saldo.falta)}</strong> pelo Mercado Pago. Quando o cliente pagar, o serviço fica <strong>Pago</strong> sozinho,
          com a data certa. O Pix tem a menor tarifa; o link também aceita cartão.
        </span>
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn-solid" onClick={() => gerar("pix")} disabled={!!fazendo}>{icone("pix", QrCode)} {cobranca?.vencida ? "Gerar outro Pix" : "Gerar Pix"}</button>
          <button className="btn-solid" style={leve} onClick={() => gerar("link")} disabled={!!fazendo}>{icone("link", Link2)} Gerar link</button>
        </span>
      </div>
    );
  }

  return (
    <div style={{ background: "#F6F9FD", border: `1px dashed ${AZUL_MEDIO}`, borderRadius: 8, padding: "10px 12px", display: "grid", gap: 8 }}>
      <div style={{ fontSize: 12.5, color: AZUL_MARINHO }}>
        <strong>{ehPix ? "Pix" : "Link de pagamento"} — {reais(cobranca.valor)}</strong> · aguardando o cliente pagar
        {ehPix && cobranca.expiraEm && ` · vale até ${dia(cobranca.expiraEm)}`}
      </div>
      {!ehPix && <input readOnly aria-label="Link de pagamento" value={cobranca.link} onFocus={(e) => e.target.select()} style={campo} />}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {ehPix
          ? <button className="btn-mini" style={linha} onClick={() => mp.mostrar(cobranca, cliente, restante)}><QrCode size={12} /> Ver QR Code e código</button>
          : <button className="btn-mini" style={linha} onClick={() => copiarTexto(cobranca.link, mp.notify, "Link")}><Copy size={12} /> Copiar link</button>}
        {hrefWhats && <a className="btn-mini" style={{ ...linha, ...whats }} target="_blank" rel="noreferrer" href={hrefWhats}>Enviar no WhatsApp</a>}
        {!ehPix && <a className="btn-mini" style={{ ...linha, ...leve }} target="_blank" rel="noreferrer" href={cobranca.link}>Abrir</a>}
        <button className="btn-mini" style={perigo} onClick={cancelar} disabled={!!fazendo}>{icone("cancelar", X)} Cancelar {ehPix ? "Pix" : "link"}</button>
      </div>
      <div style={{ fontSize: 11.5, color: "#8593a8" }}>
        {ehPix ? "O mesmo Pix aparece no portal do cliente. Para ele pagar com cartão, cancele e gere o link." : "O link também aparece no portal do cliente, no botão \"Pagar agora\"."}
      </div>
    </div>
  );
}

const fundo = { position: "fixed", inset: 0, background: "rgba(18,51,91,.45)", display: "grid", placeItems: "center", zIndex: 50, padding: "clamp(10px, 3vw, 20px)", overflowY: "auto", overscrollBehavior: "contain" };

/* O QR Code, o código e a situação, atualizada sozinha enquanto a janela está aberta: dá para mostrar a tela
   ao cliente no balcão e ver o "Pago" aparecer. */
function JanelaPix({ cobranca, cliente, restante, ver, aoMudar, comprovante, notify, onFechar }) {
  const [b, setB] = useState(cobranca);
  const [falha, setFalha] = useState("");
  const situacao = useRef(cobranca.status);
  useEffect(() => {
    if (b.status !== "aberta") return;
    let fechada = false;
    const conferir = async () => {
      try {
        const nova = await ver(cobranca.id);
        if (fechada) return;
        setB(nova); setFalha("");
        if (nova.status !== situacao.current) { situacao.current = nova.status; aoMudar(nova); }
      } catch (e) { if (!fechada) setFalha(e.message); }
    };
    if (!b.pixCodigo) conferir();
    const relogio = setInterval(() => { if (document.visibilityState === "visible") conferir(); }, 12000);
    return () => { fechada = true; clearInterval(relogio); };
  }, [b.status]);
  useEffect(() => {
    const sair = (e) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", sair);
    return () => window.removeEventListener("keydown", sair);
  }, []);

  const paga = b.status === "paga";
  const semValor = !paga && (b.status !== "aberta" || b.vencida);
  const hrefWhats = linkWhats(cliente.telefone, mensagemDeCobranca(b, { nome: cliente.nome, restante }));
  return (
    <div className="no-print" role="dialog" aria-modal="true" aria-label={`Pix de ${reais(b.valor)}`} style={fundo} onClick={onFechar}>
      <div style={{ background: "#fff", borderRadius: 14, padding: "clamp(16px, 4.5vw, 22px)", width: "100%", maxWidth: 400, minWidth: 0, display: "grid", gap: 12 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ fontSize: 18, color: AZUL_MARINHO }}>Pix de {reais(b.valor)}</strong>
            <div style={{ fontSize: 12.5, color: "#65758b" }}>{cliente.nome}</div>
            <div style={{ fontSize: 12, color: "#8593a8" }}>{b.descricao}</div>
          </div>
          <button className="icon-btn" aria-label="Fechar" onClick={onFechar}><X size={18} /></button>
        </div>

        {paga && (
          <div role="status" style={{ background: "#E6F4EC", color: VERDE, borderRadius: 10, padding: "18px 14px", textAlign: "center" }}>
            <Check size={30} />
            <div style={{ fontSize: 17, fontWeight: 700 }}>Pago</div>
            <div style={{ fontSize: 13 }}>{reais(b.valorPago ?? b.valor)}{b.pagoEm ? ` em ${dia(b.pagoEm)}, às ${hora(b.pagoEm)}` : ""}. O cadastro já foi atualizado.</div>
          </div>
        )}
        {paga && b.mpPaymentId && (
          <BotaoComprovante {...comprovante} notify={notify} numero={b.mpPaymentId} nome={cliente.nome} pagoEm={b.pagoEm} valor={b.valorPago ?? b.valor}
            doCliente rotulo="Baixar o comprovante para o cliente" className="btn-solid" style={{ justifyContent: "center" }} />
        )}
        {semValor && (
          <p style={{ background: "#FFF4E0", color: AMBAR, borderRadius: 10, padding: 12, margin: 0, fontSize: 13 }}>
            {b.vencida ? `Este Pix venceu em ${dia(b.expiraEm)}.` : "Este Pix não vale mais."} Feche e gere outro.
          </p>
        )}

        {!paga && !semValor && (
          <>
            <div style={{ display: "grid", placeItems: "center", minHeight: 220 }}>
              {b.pixQr
                ? <img src={`data:image/png;base64,${b.pixQr}`} alt="QR Code do Pix" width={220} height={220} style={{ imageRendering: "pixelated" }} />
                : falha ? <span style={{ fontSize: 13, color: VERMELHO, textAlign: "center" }}>{falha}</span> : <Loader2 size={22} className="spin" color={AZUL_MEDIO} />}
            </div>
            {b.pixCodigo && (
              <>
                <input readOnly aria-label="Código do Pix (copia e cola)" value={b.pixCodigo} onFocus={(e) => e.target.select()} style={campo} />
                <div style={{ display: "grid", gap: 8 }}>
                  <button className="btn-solid" onClick={() => copiarTexto(b.pixCodigo, notify, "Código do Pix")}><Copy size={14} /> Copiar código</button>
                  {hrefWhats ? (
                    <>
                      <a className="btn-solid" style={whats} target="_blank" rel="noreferrer" href={hrefWhats}>1. Enviar a mensagem no WhatsApp</a>
                      <a className="btn-solid" style={{ ...leve, color: VERDE, borderColor: VERDE }} target="_blank" rel="noreferrer" href={linkWhats(cliente.telefone, b.pixCodigo)}>2. Enviar só o código (para copiar e colar)</a>
                    </>
                  ) : <span style={{ fontSize: 12, color: AMBAR }}>Este cliente está sem WhatsApp válido no cadastro.</span>}
                </div>
              </>
            )}
            <p style={{ fontSize: 12, color: "#65758b", margin: 0, textAlign: "center" }}>
              <Loader2 size={11} className="spin" style={{ verticalAlign: "-1px" }} /> Esperando o pagamento{b.expiraEm ? ` · vale até ${dia(b.expiraEm)}` : ""}. Esta tela avisa sozinha quando cair.
            </p>
          </>
        )}
        <button className="btn-ghost" style={{ color: AZUL_MARINHO, background: "#F1F4F8" }} onClick={onFechar}>Fechar</button>
      </div>
    </div>
  );
}

/* ================= Cliente (portal) ================= */

/* recarregar(true) pede ao servidor que confira no Mercado Pago. O cliente copia o código, paga no
   aplicativo do banco e volta: é na volta que a tela pergunta, sem ele precisar atualizar a página. */
const VEZES_QUE_PERGUNTA = 40; // de 20 em 20 s, uns 13 minutos; voltar à página recomeça
export function PagamentosDoCliente({ cobrancas, recarregar, notify, apiUrl, token, nome }) {
  const esperando = cobrancas.some((b) => b.tipo === "pix" && b.status === "aberta" && !b.vencida);
  const vezes = useRef(0);
  useEffect(() => {
    if (!esperando) return;
    const conferir = () => { if (document.visibilityState === "visible" && vezes.current++ < VEZES_QUE_PERGUNTA) recarregar(true); };
    const voltou = () => { vezes.current = 0; conferir(); };
    const relogio = setInterval(conferir, 20000);
    document.addEventListener("visibilitychange", voltou);
    return () => { clearInterval(relogio); document.removeEventListener("visibilitychange", voltou); };
  }, [esperando]);

  return (
    <>
      <div style={{ display: "grid", gap: 10 }}>
        {cobrancas.map((b) => (
          <div key={b.id} style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 10, padding: 12, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{reais(b.valor)}</div>
              <div style={{ fontSize: 12.5, color: "#65758b" }}>{b.descricao}</div>
            </div>
            {b.status === "paga" ? (
              <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ background: "#E6F4EC", color: VERDE, borderRadius: 20, padding: "4px 12px", fontSize: 12.5, fontWeight: 700 }}>
                  ✓ Pago{b.pagoEm ? ` em ${dia(b.pagoEm)}` : ""}{b.valorEstornado > 0 ? ` · ${reais(b.valorEstornado)} devolvidos` : ""}
                </span>
                {b.mpPaymentId && (
                  <BotaoComprovante apiUrl={apiUrl} token={token} notify={notify} numero={b.mpPaymentId} nome={nome} pagoEm={b.pagoEm} valor={b.valorPago ?? b.valor} doCliente rotulo="Baixar comprovante" />
                )}
              </span>
            ) : b.tipo === "pix" ? (
              b.vencida
                ? <span style={{ fontSize: 12.5, color: AMBAR, fontWeight: 600 }}>Este Pix venceu em {dia(b.expiraEm)}. Peça outro à FN.</span>
                : <PixDoCliente cobranca={b} notify={notify} />
            ) : (
              <a className="btn-solid" href={b.link} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                <DollarSign size={15} /> Pagar agora (Pix ou cartão)
              </a>
            )}
          </div>
        ))}
      </div>
      <p style={{ fontSize: 12, color: "#8593a8", margin: "10px 0 0" }}>O pagamento é processado pelo Mercado Pago, em nome da FN Edificações.</p>
    </>
  );
}

/* No celular o cliente não tem como apontar a câmera para a própria tela: o botão de copiar vem primeiro, e o
   QR Code fica para quem abriu no computador. */
function PixDoCliente({ cobranca: b, notify }) {
  return (
    <div style={{ flexBasis: "100%", display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", background: "#F6F9FD", borderRadius: 10, padding: 12 }}>
      <div style={{ flex: 1, minWidth: 220, display: "grid", gap: 8 }}>
        <button className="btn-solid" style={{ padding: "11px 14px" }} onClick={() => copiarTexto(b.pixCodigo, notify, "Código do Pix")}><Copy size={15} /> Copiar código do Pix</button>
        <input readOnly aria-label="Código do Pix (copia e cola)" value={b.pixCodigo} onFocus={(e) => e.target.select()} style={campo} />
        <p style={{ fontSize: 12.5, color: "#4a5a70", margin: 0, lineHeight: 1.5 }}>
          Copie o código, abra o aplicativo do seu banco e cole em <strong>Pix › Copia e Cola</strong>. Ou aponte a câmera do banco para o QR Code.
          Vale até {dia(b.expiraEm)}. Depois de pagar, volte aqui: a confirmação aparece sozinha.
        </p>
      </div>
      {b.pixQr && <img src={`data:image/png;base64,${b.pixQr}`} alt="QR Code do Pix" width={168} height={168} style={{ imageRendering: "pixelated", margin: "0 auto" }} />}
    </div>
  );
}
